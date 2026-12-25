import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import apiClient from '../../../api/client';
import type { ProfessionCatalogItem } from '../../../types';

interface ProfessionSearchSelectProps {
	value: string;
	isSelectedFromCatalog?: boolean;
	onChange: (value: string) => void;
	onSelectProfession: (item: ProfessionCatalogItem) => void;
	selectedProf: ProfessionCatalogItem | null;
	setSelectedProf: (item: ProfessionCatalogItem | null) => void;
}

export function ProfessionSearchSelect({
	value,
	isSelectedFromCatalog = false,
	onChange,
	onSelectProfession,
	selectedProf,
	setSelectedProf,
}: ProfessionSearchSelectProps) {
	const { t, i18n } = useTranslation();
	const lang = i18n.language || 'ru';

	const [searchQuery, setSearchQuery] = useState(value || '');
	const [professionsList, setProfessionsList] = useState<ProfessionCatalogItem[]>([]);
	const [isLoading, setIsLoading] = useState(false);
	const [isOpenDropdown, setIsOpenDropdown] = useState(false);
	const containerRef = useRef<HTMLDivElement>(null);
	const skipNextFetchRef = useRef(false);

	useEffect(() => {
		setSearchQuery(value || '');
	}, [value]);

	useEffect(() => {
		const handleClickOutside = (event: MouseEvent) => {
			if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
				setIsOpenDropdown(false);
			}
		};
		const handleKeyDown = (event: KeyboardEvent) => {
			if (event.key === 'Escape') {
				setIsOpenDropdown(false);
			}
		};
		document.addEventListener('mousedown', handleClickOutside);
		document.addEventListener('keydown', handleKeyDown);
		return () => {
			document.removeEventListener('mousedown', handleClickOutside);
			document.removeEventListener('keydown', handleKeyDown);
		};
	}, []);

	useEffect(() => {
		if (skipNextFetchRef.current) {
			skipNextFetchRef.current = false;
			return;
		}
		if (!searchQuery || searchQuery.trim().length < 2) {
			setProfessionsList([]);
			setIsLoading(false);
			return;
		}

		const controller = new AbortController();
		const timer = setTimeout(async () => {
			setIsLoading(true);
			try {
				const { data } = await apiClient.get<ProfessionCatalogItem[]>(
					`/certification/professions/?q=${encodeURIComponent(searchQuery.trim())}&lang=${lang}&active=true`,
					{ signal: controller.signal }
				);
				setProfessionsList(data);
				setIsOpenDropdown(true);
			} catch (err: unknown) {
				if ((err as { name?: string; code?: string })?.name === 'CanceledError' || (err as { code?: string })?.code === 'ERR_CANCELED') {
					return;
				}
				console.error('Error fetching professions catalog:', err);
			} finally {
				if (!controller.signal.aborted) {
					setIsLoading(false);
				}
			}
		}, 200);

		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	}, [searchQuery, lang]);

	const handleChooseProfession = (item: ProfessionCatalogItem) => {
		skipNextFetchRef.current = true;
		setSelectedProf(item);
		const profTitle = lang === 'ky' && item.name_ky ? item.name_ky : item.name_ru;
		setSearchQuery(profTitle);
		setIsOpenDropdown(false);
		onSelectProfession(item);
	};

	const isCatalogConfirmed = Boolean(selectedProf || isSelectedFromCatalog);
	const hasUnselectedText = searchQuery.trim().length >= 2 && !isCatalogConfirmed && !isLoading;

	return (
		<div className='relative' ref={containerRef}>
			<label className='block text-sm font-semibold text-gray-800 mb-1.5 flex items-center justify-between gap-2 flex-wrap'>
				<span>{t('Профессия по классификатору (ПКМ КР № 252)')} *</span>
				{selectedProf?.okz_code ? (
					<span className='text-xs font-mono font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200'>
						✓ ОКЗ: {selectedProf.okz_code}
					</span>
				) : isCatalogConfirmed ? (
					<span className='text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200'>
						✓ {t('Выбрана из классификатора')}
					</span>
				) : null}
			</label>

			<div className='relative'>
				<input
					type='text'
					value={searchQuery}
					onChange={(e) => {
						const val = e.target.value;
						setSearchQuery(val);
						if (selectedProf) {
							setSelectedProf(null);
						}
						setIsOpenDropdown(true);
						onChange(val);
					}}
					onFocus={() => {
						if (professionsList.length > 0 || searchQuery.trim().length >= 2) {
							setIsOpenDropdown(true);
						}
					}}
					placeholder={t('Начните вводить профессию (напр. Повар, Электрогазосварщик, Швея)...')}
					className='w-full px-4 py-3 bg-white border border-gray-300 rounded-xl focus:ring-2 focus:ring-[#283375] focus:border-[#283375] outline-none text-sm transition-all pr-16'
				/>
				{searchQuery && !isLoading && (
					<button
						type='button'
						aria-label={t('Очистить')}
						onClick={() => {
							setSearchQuery('');
							setSelectedProf(null);
							setProfessionsList([]);
							setIsOpenDropdown(false);
							onChange('');
						}}
						className='absolute right-10 top-3.5 text-gray-400 hover:text-gray-600 transition-colors cursor-pointer'
					>
						<svg className='w-5 h-5' fill='none' viewBox='0 0 24 24' stroke='currentColor'>
							<path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M6 18L18 6M6 6l12 12' />
						</svg>
					</button>
				)}
				{isLoading ? (
					<div className='absolute right-3.5 top-3.5'>
						<svg className='animate-spin h-5 w-5 text-blue-600' viewBox='0 0 24 24' fill='none'>
							<circle className='opacity-25' cx='12' cy='12' r='10' stroke='currentColor' strokeWidth='4' />
							<path className='opacity-75' fill='currentColor' d='M4 12a8 8 0 018-8v8H4z' />
						</svg>
					</div>
				) : (
					<div className='absolute right-3.5 top-3.5 text-gray-400 pointer-events-none'>
						<svg className='w-5 h-5 text-gray-400' fill='none' viewBox='0 0 24 24' stroke='currentColor'>
							<path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z' />
						</svg>
					</div>
				)}
			</div>

			{/* Выпадающий список профессий */}
			{isOpenDropdown && professionsList.length > 0 && (
				<div className='absolute left-0 right-0 z-30 mt-1.5 max-h-64 overflow-y-auto bg-white border border-gray-200 rounded-2xl shadow-xl divide-y divide-gray-100'>
					{professionsList.map((item) => {
						const title = lang === 'ky' && item.name_ky ? item.name_ky : item.name_ru;
						return (
							<button
								key={item.id}
								type='button'
								onClick={() => handleChooseProfession(item)}
								className='w-full text-left px-4 py-3 hover:bg-blue-50/70 transition-colors flex items-center justify-between gap-3 group'
							>
								<div>
									<p className='text-sm font-bold text-gray-900 group-hover:text-blue-700'>
										{title}
									</p>
								</div>
								<span className='text-xs font-mono font-medium text-gray-400 group-hover:text-blue-600 bg-gray-50 px-2 py-1 rounded-md border border-gray-100 shrink-0'>
									{item.okz_code}
								</span>
							</button>
						);
					})}
				</div>
			)}

			{/* Если ничего не найдено в справочнике */}
			{isOpenDropdown && searchQuery.trim().length >= 2 && professionsList.length === 0 && !isLoading && (
				<div className='absolute left-0 right-0 z-30 mt-1.5 p-4 bg-red-50 border border-red-200 rounded-2xl shadow-xl space-y-2 text-left'>
					<p className='text-xs font-bold text-red-800'>
						Профессия «{searchQuery.trim()}» отсутствует в официальном классификаторе (ПКМ КР № 252).
					</p>
					<p className='text-xs text-red-700 leading-relaxed'>
						Центр оказывает услуги валидации и сертификации <b>только по профессиям, включённым в утверждённый Перечень</b>. Попробуйте ввести более общее название (например: <i>Портной</i>, <i>Повар</i>, <i>Слесарь</i>, <i>Сварщик</i>) или свяжитесь с нами для консультации.
					</p>
				</div>
			)}

			{hasUnselectedText && !isOpenDropdown && (
				<div className='mt-2 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed'>
					<b>Требуется выбор из списка:</b> нажмите на подходящую профессию из выпадающего списка классификатора. По профессиям, отсутствующим в классификаторе, услуги валидации и сертификации не оказываются.
				</div>
			)}

			<div className='mt-2 flex items-center justify-between gap-2 flex-wrap text-xs text-gray-500'>
				<span>{t('Начните вводить и обязательно выберите профессию из выпадающего списка')}</span>
				<a
					href='/contacts'
					target='_blank'
					rel='noopener noreferrer'
					className='text-blue-600 hover:underline font-medium'
				>
					{t('Не нашли профессию? Свяжитесь с нами')}
				</a>
			</div>
		</div>
	);
}
