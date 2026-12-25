import re
from difflib import SequenceMatcher
from typing import Iterable, List, Tuple

_TRANSLATION_TABLE = str.maketrans({
    'ё': 'е',
    'ө': 'о',
    'ү': 'у',
    'ң': 'н',
})

_NON_ALNUM_RE = re.compile(r'[^0-9a-zа-я]+')


def normalize_text(text: str) -> str:
    """Lowercase, fold ё/ө/ү/ң, replace punctuation/hyphens with spaces."""
    if not text:
        return ''
    lowered = text.lower().translate(_TRANSLATION_TABLE)
    cleaned = _NON_ALNUM_RE.sub(' ', lowered)
    return ' '.join(cleaned.split())


def _token_match_score(q_tok: str, field_tokens: List[str]) -> float:
    """
    Returns match quality in [0.0, 1.0] for a single query token against field tokens.
    Supports exact match, prefix match, substring match (for compound words like
    'электросварщик'), and typo-tolerant fuzzy match for tokens of length >= 4.
    """
    best = 0.0
    q_len = len(q_tok)

    for ft in field_tokens:
        if q_tok == ft:
            return 1.0
        if ft.startswith(q_tok):
            if 0.92 > best:
                best = 0.92
            continue
        if q_len >= 3 and q_tok in ft:
            if 0.82 > best:
                best = 0.82
            continue

        # Fuzzy typo tolerance for words of length >= 4
        if q_len >= 4 and len(ft) >= 4:
            # Direct similarity if lengths are reasonably close
            if abs(len(ft) - q_len) <= 2:
                ratio = SequenceMatcher(None, q_tok, ft).ratio()
                if ratio >= 0.78:
                    score = 0.70 * ratio
                    if score > best:
                        best = score
            # Compound-word suffix/prefix fuzzy match (e.g. 'сваршик' in 'электрогазосварщик')
            elif len(ft) > q_len + 2:
                candidates = (ft[:q_len + 1], ft[-(q_len + 1):], ft[-q_len:])
                for sub in candidates:
                    ratio = SequenceMatcher(None, q_tok, sub).ratio()
                    if ratio >= 0.82:
                        score = 0.65 * ratio
                        if score > best:
                            best = score

    return best


def score_profession(profession, query: str, lang: str = 'ru') -> float:
    """
    Scores a Profession instance against a user search query.
    Returns 0.0 if the profession does not match.
    """
    norm_q = normalize_text(query)
    if not norm_q:
        return 1.0

    q_tokens = norm_q.split()
    q_nospace = norm_q.replace(' ', '')

    primary_raw = profession.name_ky if (lang == 'ky' and profession.name_ky) else profession.name_ru
    secondary_raw = profession.name_ru if (lang == 'ky' and profession.name_ky) else (profession.name_ky or '')

    primary_norm = normalize_text(primary_raw)
    secondary_norm = normalize_text(secondary_raw)
    okz_norm = normalize_text(profession.okz_code or '')
    section_norm = normalize_text(profession.section or '')

    spec_parts = []
    for spec in profession.specializations.all():
        if spec.title_ru:
            spec_parts.append(spec.title_ru)
        if spec.title_ky:
            spec_parts.append(spec.title_ky)
    specs_norm = normalize_text(' '.join(spec_parts))

    primary_tokens = primary_norm.split()
    secondary_tokens = secondary_norm.split()
    okz_tokens = okz_norm.split()
    specs_tokens = specs_norm.split()
    section_tokens = section_norm.split()

    # Fast exact/substring check on OKZ code
    if okz_norm and q_nospace.isdigit() and q_nospace in okz_norm:
        return 300.0 if okz_norm == q_nospace else 220.0

    # Check space-collapsed match (handles "электро сварщик" <-> "электросварщик" and "слесарьсантехник")
    primary_nospace = primary_norm.replace(' ', '')
    secondary_nospace = secondary_norm.replace(' ', '')
    nospace_match = len(q_nospace) >= 4 and (
        q_nospace in primary_nospace or (secondary_nospace and q_nospace in secondary_nospace)
    )

    # Every token in query must match at least one searchable field (unless collapsed match succeeded)
    token_scores = []
    for q_tok in q_tokens:
        s_primary = _token_match_score(q_tok, primary_tokens)
        s_secondary = _token_match_score(q_tok, secondary_tokens) * 0.95 if secondary_tokens else 0.0
        s_specs = _token_match_score(q_tok, specs_tokens) * 0.80 if specs_tokens else 0.0
        s_okz = _token_match_score(q_tok, okz_tokens) * 0.90 if okz_tokens else 0.0
        s_section = _token_match_score(q_tok, section_tokens) * 0.55 if section_tokens else 0.0

        best_tok = max(s_primary, s_secondary, s_specs, s_okz, s_section)
        token_scores.append(best_tok)

    if not nospace_match and any(s == 0.0 for s in token_scores):
        return 0.0

    avg_token_score = sum(token_scores) / len(token_scores)
    total_score = avg_token_score * 100.0

    # Phrase-level bonuses for natural ranking
    if norm_q == primary_norm or (secondary_norm and norm_q == secondary_norm):
        total_score += 500.0
    elif primary_norm.startswith(norm_q) or (secondary_norm and secondary_norm.startswith(norm_q)):
        total_score += 220.0
    elif norm_q in primary_norm or (secondary_norm and norm_q in secondary_norm):
        total_score += 140.0
    elif nospace_match:
        if primary_nospace.startswith(q_nospace) or secondary_nospace.startswith(q_nospace):
            total_score += 180.0
        else:
            total_score += 110.0

    # Slightly prefer shorter, more direct profession titles on ties
    total_score -= min(len(primary_norm), 120) * 0.05
    return max(total_score, 1.0)


def filter_and_rank_professions(professions: Iterable, query: str, lang: str = 'ru') -> List:
    """Filters and ranks Profession objects by relevance to query."""
    prof_list = list(professions)
    if not query or not query.strip():
        return prof_list

    scored: List[Tuple[float, str, object]] = []
    for prof in prof_list:
        sc = score_profession(prof, query, lang=lang)
        if sc > 0.0:
            sort_name = (prof.name_ky if (lang == 'ky' and prof.name_ky) else prof.name_ru) or ''
            scored.append((sc, sort_name.lower(), prof))

    # Soft OR fallback if multi-word query had zero strict matches (e.g. "повар кондитер" -> Повар, Кондитер)
    if not scored:
        q_tokens = [t for t in normalize_text(query).split() if len(t) >= 3]
        if len(q_tokens) >= 2:
            for prof in prof_list:
                best_part = 0.0
                matched_count = 0
                for tok in q_tokens:
                    tok_score = score_profession(prof, tok, lang=lang)
                    if tok_score >= 80.0:
                        matched_count += 1
                        best_part += tok_score
                if matched_count > 0:
                    sort_name = (prof.name_ky if (lang == 'ky' and prof.name_ky) else prof.name_ru) or ''
                    scored.append((matched_count * 1000.0 + best_part, sort_name.lower(), prof))

    scored.sort(key=lambda item: (-item[0], item[1]))
    return [item[2] for item in scored]
