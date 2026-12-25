import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import PhotoCropperModal from './PhotoCropperModal';

interface DocUpload {
	file: File;
	doc_type: string;
	description: string;
}

interface DocTypeConfig {
	value: string;
	label: string;
	hint: string;
	badge?: string;
	isPhoto?: boolean;
	multiple?: boolean;
}

const DOC_TYPES: DocTypeConfig[] = [
	{
		value: 'photo',
		label: 'Фотография (3×4 см)',
		hint: 'Четкое фото лица на светлом фоне (как на паспорт). Есть встроенная обрезка.',
		badge: 'Для сертификата',
		isPhoto: true,
	},
	{
		value: 'passport',
		label: 'Копия паспорта (ID-карта)',
		hint: 'Прикрепите обе стороны паспорта (лицевую и обратную с ПИН/ИНН) отдельными фото или единым PDF-файлом из Тундук.',
		badge: 'Обе стороны',
		multiple: true,
	},
	{
		value: 'diploma',
		label: 'Документы об образовании (при наличии)',
		hint: 'Загрузите документ полностью — все страницы диплома, аттестата или свидетельства (включая приложение/вкладыш или единый PDF из Тундук).',
		badge: 'Все страницы',
		multiple: true,
	},
	{
		value: 'resume',
		label: 'Трудовая книжка или резюме',
		hint: 'Все заполненные страницы трудовой книжки, справка с места работы или резюме для подтверждения стажа.',
		multiple: true,
	},
	{
		value: 'work_sample',
		label: 'Образцы работ или портфолио (по желанию)',
		hint: 'Можно прикрепить несколько фото изделий, результатов выполненных заказов или отзывов работодателей.',
		multiple: true,
	},
];

interface StepDocumentsProps {
	documents: DocUpload[];
	onDocAdd: (fileOrFiles: File | File[], doc_type: string) => void;
	onDocRemove?: (index: number) => void;
}

export default function StepDocuments({ documents, onDocAdd, onDocRemove }: StepDocumentsProps) {
	const { t } = useTranslation();
	const [cropFile, setCropFile] = useState<File | null>(null);

	const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, dt: DocTypeConfig) => {
		const files = Array.from(e.target.files || []);
		if (files.length === 0) return;

		if (dt.isPhoto) {
			setCropFile(files[0]);
		} else {
			onDocAdd(dt.multiple ? files : files[0], dt.value);
		}
		e.target.value = '';
	};

	return (
		<div>
			<h2 className='text-xl font-bold text-gray-800 mb-2 flex items-center gap-2'>
				<span className='w-7 h-7 rounded-full bg-blue-600 text-white text-sm flex items-center justify-center font-bold'>
					3
				</span>
				{t('Прикрепление документов')}
			</h2>
			<p className='text-sm text-gray-500 mb-6'>
				{t(
					'Прикрепляйте документы полностью (паспорт — с двух сторон, диплом и трудовую книжку — все страницы). Можно выбрать сразу несколько файлов. Если какого-то документа нет под рукой, его можно донести позже экспертной комиссии.'
				)}
			</p>

			<div className='space-y-3.5'>
				{DOC_TYPES.map((dt) => {
					const uploadedEntries = documents
						.map((doc, globalIndex) => ({ doc, globalIndex }))
						.filter(({ doc }) => doc.doc_type === dt.value);
					const hasFiles = uploadedEntries.length > 0;

					const passportOnlyOneImage =
						dt.value === 'passport' &&
						uploadedEntries.length === 1 &&
						!uploadedEntries[0].doc.file.name.toLowerCase().endsWith('.pdf');

					return (
						<div
							key={dt.value}
							className={`rounded-2xl border p-4 sm:p-5 transition-all ${
								hasFiles
									? 'border-green-300 bg-green-50/30'
									: 'border-gray-200 bg-white hover:border-gray-300'
							}`}
						>
							<div className='flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4'>
								<div className='flex-1 min-w-0'>
									<div className='flex flex-wrap items-center gap-2'>
										<p className='text-sm font-bold text-gray-900'>{t(dt.label)}</p>
										{dt.badge && (
											<span className='text-[10px] font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200 whitespace-nowrap'>
												{t(dt.badge)}
											</span>
										)}
										{dt.multiple && uploadedEntries.length > 0 && (
											<span className='text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 whitespace-nowrap'>
												{t('Файлов')}: {uploadedEntries.length}
											</span>
										)}
									</div>
									<p className='text-xs text-gray-500 mt-1 leading-relaxed'>{t(dt.hint)}</p>

									{hasFiles && (
										<div className='mt-3 space-y-2'>
											{uploadedEntries.map(({ doc, globalIndex }) => (
												<div
													key={`${dt.value}-${globalIndex}`}
													className='flex items-center justify-between gap-2.5 bg-white/90 border border-green-200/80 rounded-xl px-3 py-2'
												>
													<div className='flex items-center gap-2.5 min-w-0'>
														{dt.isPhoto && (
															<img
																src={URL.createObjectURL(doc.file)}
																alt='Uploaded Photo'
																className='w-10 h-12 object-cover rounded-lg border border-green-500 shadow-sm shrink-0'
															/>
														)}
														<div className='min-w-0'>
															<p className='text-xs text-green-700 font-semibold flex items-center gap-1.5 truncate'>
																<svg className='w-4 h-4 text-green-600 shrink-0' fill='currentColor' viewBox='0 0 20 20'>
																	<path
																		fillRule='evenodd'
																		d='M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z'
																		clipRule='evenodd'
																	/>
																</svg>
																<span className='truncate'>{doc.file.name}</span>
															</p>
															<span className='text-[11px] text-gray-400'>
																{(doc.file.size / 1024).toFixed(0)} КБ
															</span>
														</div>
													</div>
													{onDocRemove && (
														<button
															type='button'
															onClick={() => onDocRemove(globalIndex)}
															className='text-gray-400 hover:text-red-600 p-1 rounded-lg hover:bg-red-50 transition-colors cursor-pointer shrink-0'
															title={t('Удалить файл')}
														>
															<svg className='w-4 h-4' fill='none' viewBox='0 0 24 24' stroke='currentColor'>
																<path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M6 18L18 6M6 6l12 12' />
															</svg>
														</button>
													)}
												</div>
											))}

											{passportOnlyOneImage && (
												<div className='p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[11px] leading-snug'>
													{t(
														'Вы прикрепили 1 фото. Не забудьте добавить обратную сторону ID-карты (где указан ПИН/ИНН), если обе стороны не объединены в один файл.'
													)}
												</div>
											)}
										</div>
									)}
								</div>

								<div className='flex flex-row sm:flex-col lg:flex-row gap-2 shrink-0'>
									<label className='flex-1 sm:flex-initial cursor-pointer px-4 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shadow-sm text-center'>
										{hasFiles
											? dt.multiple
												? t('+ Добавить ещё')
												: t('Заменить')
											: dt.multiple
											? t('Выбрать файлы')
											: t('Выбрать файл')}
										<input
											type='file'
											multiple={Boolean(dt.multiple)}
											className='sr-only'
											accept={dt.isPhoto ? 'image/jpeg,image/png,image/jpg' : '.pdf,.jpg,.jpeg,.png,.doc,.docx,.mp4'}
											onChange={(e) => handleFileSelect(e, dt)}
										/>
									</label>

									{dt.isPhoto && (
										<label className='flex-1 sm:flex-initial cursor-pointer px-3 py-2 rounded-xl text-xs font-medium bg-gray-100 text-gray-700 hover:bg-gray-200 transition-colors whitespace-nowrap border border-gray-200 text-center flex items-center justify-center gap-1.5'>
											<svg className='w-4 h-4 text-gray-600' fill='none' viewBox='0 0 24 24' stroke='currentColor'>
												<path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z' />
												<path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M15 13a3 3 0 11-6 0 3 3 0 016 0z' />
											</svg>
											<span>{t('Камера')}</span>
											<input
												type='file'
												accept='image/*'
												capture='user'
												className='sr-only'
												onChange={(e) => handleFileSelect(e, dt)}
											/>
										</label>
									)}
								</div>
							</div>
						</div>
					);
				})}
			</div>

			{cropFile && (
				<PhotoCropperModal
					file={cropFile}
					onCancel={() => setCropFile(null)}
					onConfirm={(croppedFile) => {
						onDocAdd(croppedFile, 'photo');
						setCropFile(null);
					}}
				/>
			)}
		</div>
	);
}
