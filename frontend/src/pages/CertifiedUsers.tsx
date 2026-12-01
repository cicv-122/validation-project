import { useState, useEffect, useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PageHero, SEO } from '../components/ui';
import { useCertifiedUsers } from '../hooks/useApi';
import { useDebounce, formatLocalizedDate, safeSessionStorage } from '../shared/lib';
import { SearchInput, Pagination } from '../shared/ui';
import { transliterate } from '../utils/transliterate';
import { translateProfession } from '../utils/translateProfession';

const PAGE_SIZE = 30;

function totalPages(count: number, pageSize = PAGE_SIZE) {
	return Math.max(1, Math.ceil(count / pageSize));
}

export default function CertifiedUsers() {
	const { t, i18n } = useTranslation();

	const [inputValue, setInputValue] = useState(() => {
		return safeSessionStorage.getItem('certified_users_search') || '';
	});
	const [page, setPage] = useState(() => {
		const saved = safeSessionStorage.getItem('certified_users_page');
		return saved ? parseInt(saved, 10) || 1 : 1;
	});

	const listRef = useRef<HTMLDivElement>(null);

	const search = useDebounce(inputValue, 400);

	useEffect(() => {
		safeSessionStorage.setItem('certified_users_search', search);
	}, [search]);

	useEffect(() => {
		safeSessionStorage.setItem('certified_users_page', page.toString());
	}, [page]);

	const { data, isLoading, isFetching, error } = useCertifiedUsers(search, page);

	const users = data?.results ?? [];
	const count = data?.count ?? 0;
	const pages = totalPages(count);

	const handleSearchChange = useCallback((val: string) => {
		setInputValue(val);
		setPage(1);
	}, []);

	const clearSearch = useCallback(() => {
		setInputValue('');
		safeSessionStorage.removeItem('certified_users_search');
		setPage(1);
	}, []);

	const handlePageChange = useCallback((newPage: number) => {
		setPage(newPage);
		listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}, []);

	return (
		<div className='bg-gray-50 min-h-screen'>
			<SEO
				title={`${t('Реестр сертифицированных специалистов')} — ЦНСВ`}
				description={t(
					'Официальный список специалистов, прошедших независимую сертификацию или валидацию профессиональной квалификации в Центре независимой сертификации и валидации при Министерстве просвещения Кыргызской Республики.'
				)}
				noIndex
			/>
			<PageHero title={t('Реестр сертифицированных специалистов')} />

			<div ref={listRef} className='max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 scroll-mt-28'>
				{/* Информационная плашка: конфиденциальность и переход к проверке сертификата */}
				<div className='mb-6 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4'>
					<div className='space-y-1'>
						<div className='flex items-center gap-2'>
							<span className='inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#283375]/10 text-[#283375]'>
								{isLoading ? '...' : `${t('Всего в реестре')}: ${count}`}
							</span>
						</div>
						<p className='text-xs sm:text-sm text-slate-600 leading-relaxed'>
							{t('В целях защиты персональных данных публикуются только ФИО, специальность и дата выдачи документа.')}
						</p>
					</div>

					<Link
						to='/verify'
						className='inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#283375] text-white text-xs sm:text-sm font-bold hover:bg-[#1e265c] transition-colors shrink-0 shadow-xs'
					>
						<svg className='w-4 h-4' fill='none' viewBox='0 0 24 24' stroke='currentColor'>
							<path
								strokeLinecap='round'
								strokeLinejoin='round'
								strokeWidth={2}
								d='M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z'
							/>
						</svg>
						<span>{t('Проверить сертификат')}</span>
					</Link>
				</div>

				{/* Поиск по ФИО или специальности */}
				<div className='mb-6'>
					<SearchInput
						id='certified-users-search'
						value={inputValue}
						onChange={handleSearchChange}
						onClear={clearSearch}
						placeholder={t('Поиск по ФИО или специальности...')}
						size='lg'
					/>
					{!isLoading && search && (
						<p className='mt-2.5 text-xs text-slate-500 pl-1'>
							{t('Найдено специалистов:')}{' '}
							<span className='font-bold text-[#283375]'>{count}</span>
						</p>
					)}
				</div>

				{/* Таблица реестра */}
				<div className='bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden'>
					{isLoading ? (
						<div className='py-16 text-center text-slate-400 text-sm'>
							<div className='w-8 h-8 border-3 border-slate-200 border-t-[#283375] rounded-full animate-spin mx-auto mb-3' />
							{t('Загрузка реестра...')}
						</div>
					) : error ? (
						<div className='py-16 text-center text-red-500 text-sm px-4'>
							{t('Не удалось загрузить список. Пожалуйста, попробуйте позже.')}
						</div>
					) : users.length === 0 ? (
						<div className='py-16 text-center px-4 space-y-2'>
							<p className='text-sm font-semibold text-slate-700'>
								{t('По вашему запросу ничего не найдено')}
							</p>
							{search && (
								<button
									type='button'
									onClick={clearSearch}
									className='text-xs font-bold text-[#283375] hover:underline cursor-pointer'
								>
									{t('Сбросить поиск')}
								</button>
							)}
						</div>
					) : (
						<div className={`overflow-x-auto transition-opacity duration-200 ${isFetching ? 'opacity-60' : 'opacity-100'}`}>
							<table className='w-full text-left border-collapse'>
								<thead>
									<tr className='bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider'>
										<th className='py-3.5 px-4 w-16 text-center'>№</th>
										<th className='py-3.5 px-4'>{t('ФИО специалиста')}</th>
										<th className='py-3.5 px-4'>{t('Специальность / Квалификация')}</th>
										<th className='py-3.5 px-4 w-40 text-right sm:text-left whitespace-nowrap'>
											{t('Дата выдачи')}
										</th>
									</tr>
								</thead>
								<tbody className='divide-y divide-slate-100 text-sm'>
									{users.map((user, idx) => {
										const rowNumber = (page - 1) * PAGE_SIZE + idx + 1;
										const displayName =
											i18n.language === 'en' ? transliterate(user.full_name) : user.full_name;
										const displayProfession = user.profession
											? translateProfession(user.profession, i18n.language)
											: '—';
										const displayDate = user.issued_date
											? formatLocalizedDate(user.issued_date, i18n.language)
											: '—';

										return (
											<tr
												key={user.id}
												className='hover:bg-slate-50/70 transition-colors'
											>
												<td className='py-3.5 px-4 text-center text-xs font-semibold text-slate-400 tabular-nums'>
													{rowNumber}
												</td>
												<td className='py-3.5 px-4 font-semibold text-slate-900'>
													{displayName}
												</td>
												<td className='py-3.5 px-4 text-slate-600'>
													{displayProfession}
												</td>
												<td className='py-3.5 px-4 text-slate-500 text-xs sm:text-sm whitespace-nowrap text-right sm:text-left tabular-nums'>
													{displayDate}
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
						</div>
					)}
				</div>

				{/* Пагинация */}
				{!isLoading && pages > 1 && (
					<Pagination
						page={page}
						totalPages={pages}
						isFetching={isFetching}
						onPageChange={handlePageChange}
						className='mt-8'
					/>
				)}
			</div>
		</div>
	);
}
