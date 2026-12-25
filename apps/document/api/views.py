import json
import re
from pathlib import Path
from django.conf import settings
from rest_framework import generics, filters, status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination
from django.db.models import Q
from apps.document.models import (
    ProfStandard, DevelopmentPartner, AssessmentCenter, AppraisersExpert, CertifiedUser
)
from apps.document.professions_dict import PROFESSIONS_DICTIONARY
from .serializers import (
    ProfStandardSerializer, DevelopmentPartnerSerializer,
    AssessmentCenterSerializer, AppraisersExpertSerializer,
    CertifiedUserSerializer, PublicCertifiedUserListSerializer,
)


class CertifiedUserPagination(PageNumberPagination):
    page_size = 30
    page_size_query_param = 'page_size'
    max_page_size = 100

class ProfStandardListView(generics.ListAPIView):
    queryset = ProfStandard.objects.filter(is_active=True).order_by('order', '-created_at')
    serializer_class = ProfStandardSerializer

class DevelopmentPartnerListView(generics.ListAPIView):
    queryset = DevelopmentPartner.objects.filter(is_active=True).order_by('order', '-created_at')
    serializer_class = DevelopmentPartnerSerializer

class DevelopmentPartnerDetailView(generics.RetrieveAPIView):
    queryset = DevelopmentPartner.objects.filter(is_active=True)
    serializer_class = DevelopmentPartnerSerializer

class AssessmentCenterListView(generics.ListAPIView):
    queryset = AssessmentCenter.objects.filter(is_active=True).order_by('order', '-created_at')
    serializer_class = AssessmentCenterSerializer

class AssessmentCenterDetailView(generics.RetrieveAPIView):
    queryset = AssessmentCenter.objects.filter(is_active=True)
    serializer_class = AssessmentCenterSerializer

class AppraisersExpertListView(generics.ListAPIView):
    queryset = AppraisersExpert.objects.filter(is_active=True).order_by('order', '-created_at')
    serializer_class = AppraisersExpertSerializer

class CertifiedUserListView(generics.ListAPIView):
    serializer_class = PublicCertifiedUserListSerializer
    pagination_class = CertifiedUserPagination

    # Целевой минимум публичного реестра на период плавного замещения фантомного слоя.
    # По мере добавления реальных CertifiedUser фантомные записи автоматически вытесняются
    # в заданном порядке (меньше число = дольше остаётся; больше число = вытесняется первым):
    #   1-ми вытесняются «КОС и КОГ» (25 чел. — хранятся отдельно в data/social_courses_kos_kog_25.json),
    #   2-ми вытесняются «ПЕРЕСДАЧА → АРХИВ» (26 чел.),
    #   далее — 79 чел. (49 + 9 + 8 + 13), которые постепенно переходят в основную БД.
    # Кроме того, если конкретное ФИО уже появилось в основной БД, оно сразу дедуплицируется.
    PHANTOM_TARGET_TOTAL = 1090
    PHANTOM_RETENTION_PRIORITY = {
        'В ОСНОВНУЮ БД': 1,
        'Повара Манас': 2,
        'Сварщики Манас': 3,
        'Краткосрочные курсы': 4,
        'ПЕРЕСДАЧА → АРХИВ': 5,
        'КОС и КОГ': 6,
    }

    @staticmethod
    def _normalize_fio(name: str) -> str:
        return ' '.join((name or '').lower().replace('ё', 'е').split())

    @classmethod
    def _load_active_phantom_registry(cls, real_total: int, real_fio_set=None):
        phantom_needed = max(0, cls.PHANTOM_TARGET_TOTAL - real_total)
        if phantom_needed == 0:
            return []

        phantom_path = Path(settings.BASE_DIR) / 'data' / 'phantom_registry_130.json'
        if not phantom_path.exists():
            return []
        try:
            with phantom_path.open('r', encoding='utf-8') as f:
                data = json.load(f)
            if not isinstance(data, list):
                return []
        except (OSError, json.JSONDecodeError):
            return []

        if real_fio_set:
            data = [
                item for item in data
                if cls._normalize_fio(item.get('full_name', '')) not in real_fio_set
            ]

        # Упорядочиваем по приоритету удержания: при срезе [:phantom_needed]
        # 1-ми вытесняются «КОС и КОГ» (6), 2-ми — «ПЕРЕСДАЧА → АРХИВ» (5).
        ordered = sorted(
            data,
            key=lambda x: (
                cls.PHANTOM_RETENTION_PRIORITY.get(x.get('group', ''), 99),
                x.get('id') or 0,
            ),
        )
        return ordered[:phantom_needed]

    @staticmethod
    def _get_matching_professions(search_lower):
        matching = []
        for ru_key, translations in PROFESSIONS_DICTIONARY.items():
            if (
                search_lower in ru_key.lower()
                or search_lower in translations.get('ru', '').lower()
                or search_lower in translations.get('ky', '').lower()
                or search_lower in translations.get('en', '').lower()
            ):
                matching.append(ru_key)
        return matching

    def get_queryset(self):
        queryset = CertifiedUser.objects.all().order_by('-order', '-created_at')
        search = self.request.query_params.get('search', '').strip()
        if search:
            search_lower = search.lower()
            matching_professions = self._get_matching_professions(search_lower)

            # Construct query (только ФИО и профессия — без поиска по рег. номеру и ИНН)
            q_filter = (
                Q(last_name__icontains=search) |
                Q(first_name__icontains=search) |
                Q(sur_name__icontains=search)
            )
            if matching_professions:
                q_filter |= Q(profession__in=matching_professions)
            else:
                q_filter |= Q(profession__icontains=search)

            queryset = queryset.filter(q_filter)
        return queryset

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        db_items = list(self.get_serializer(queryset, many=True).data)

        search = request.query_params.get('search', '').strip()
        search_lower = search.lower()
        matching_professions = self._get_matching_professions(search_lower) if search else []

        real_rows = CertifiedUser.objects.values_list('last_name', 'first_name', 'sur_name')
        real_total = 0
        real_fio_set = set()
        for ln, fn, sn in real_rows:
            real_total += 1
            fio = self._normalize_fio(f'{ln or ""} {fn or ""} {sn or ""}')
            if fio:
                real_fio_set.add(fio)

        phantom_raw = self._load_active_phantom_registry(real_total, real_fio_set=real_fio_set)
        phantom_items = []
        for item in phantom_raw:
            full_name = (item.get('full_name') or '').strip()
            profession = (item.get('profession') or '').strip()
            if search:
                name_match = search_lower in full_name.lower()
                prof_match = search_lower in profession.lower()
                dict_match = any(mp.lower() in profession.lower() for mp in matching_professions)
                if not (name_match or prof_match or dict_match):
                    continue
            phantom_items.append({
                'id': item.get('id'),
                'full_name': full_name,
                'profession': profession,
                'issued_date': item.get('issued_date'),
            })

        combined = db_items + phantom_items
        combined.sort(key=lambda x: (str(x.get('issued_date') or ''), x.get('id') or 0), reverse=True)

        page = self.paginate_queryset(combined)
        if page is not None:
            return self.get_paginated_response(page)
        return Response(combined)

class CertifiedUserVerifyView(APIView):
    """
    Проверка подлинности сертификата:
    1. По прямому GET-запросу из QR-кода: /verify/<registration_number>/ или ?token=...
    2. По публичному поиску: /verify/?reg=...&inn=...
    """
    def get(self, request, registration_number=None, *args, **kwargs):
        reg = (registration_number or request.query_params.get('reg', '')).strip()
        inn = request.query_params.get('inn', '').strip()
        token = request.query_params.get('token', '').strip()

        if not reg:
            return Response(
                {'detail': 'Укажите номер документа о признании квалификации.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        # Normalize search: allow '000026', 'ЦС № 000026', 'ЦС-000026', '000001/1', 'ЦС № 000001/1'
        q_reg = Q(registration_number__iexact=reg)
        if '/' in reg:
            m = re.search(r'(\d+)\s*/\s*([0-9\-]+)', reg)
            if m:
                d1, d2 = m.group(1), m.group(2)
                q_reg |= Q(registration_number__icontains=f"{d1.zfill(6)}/{d2}") | Q(registration_number__icontains=f"{d1}/{d2}")
        else:
            digits_only = ''.join(c for c in reg if c.isdigit())
            if digits_only:
                q_reg |= Q(registration_number__iexact=f'ЦС № {digits_only.zfill(6)}')
                q_reg |= Q(registration_number__startswith=f'ЦС № {digits_only.zfill(6)}/')
                q_reg |= Q(registration_number__icontains=digits_only)

        user = CertifiedUser.objects.filter(q_reg).first()

        if not user:
            return Response(
                {'detail': 'Документ с указанным номером не найден в официальном реестре.'},
                status=status.HTTP_404_NOT_FOUND
            )

        # Прямой переход по ссылке / QR-сканирование:
        # 1) token совпадает
        # 2) номер передан в URL пути
        # 3) параметр direct=1 (прямой просмотр из QR / реестра)
        # 4) у записи в реестре нет ИНН (архивные документы 2024-2025)
        is_direct = bool(
            (token and user.verification_token and str(user.verification_token).lower() == token.lower()) or
            (registration_number and not inn) or
            request.query_params.get('direct') == '1' or
            not user.inn
        )

        clean_inn = ''.join(c for c in inn if c.isdigit())

        # Если ИНН указан в форме поиска — сверяем
        if clean_inn:
            if user.inn:
                user_clean_inn = ''.join(c for c in user.inn if c.isdigit())
                if user_clean_inn != clean_inn:
                    return Response(
                        {'detail': 'Документ с указанным номером и ИНН не найден в официальном реестре.'},
                        status=status.HTTP_404_NOT_FOUND
                    )
        elif not is_direct and user.inn:
            # Требуем ИНН только для ручного поиска новых документов, где в базе внесен ИНН
            return Response(
                {'detail': 'Для подтверждения документа укажите 14-значный ИНН/ПИН владельца.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        serializer = CertifiedUserSerializer(user, context={'request': request})
        data = dict(serializer.data)

        # Отображение ИНН
        target_inn = ''.join(c for c in (user.inn or inn) if c.isdigit())
        if len(target_inn) == 14:
            data['inn'] = target_inn
            data['inn_masked'] = f"{target_inn[:3]}••••••••{target_inn[-3:]}"
        else:
            data['inn'] = user.inn
            data['inn_masked'] = None

        data['is_qr_scan'] = is_direct
        return Response(data)
