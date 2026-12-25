import { useEffect, useState, useCallback } from 'react';
import { staffApi, StaffCallbackItem, StaffCallbackStatus } from '../../../api/staff';

interface StaffConsultationsPanelProps {
	onStatsChanged?: () => void;
}

const STATUS_BADGE: Record<StaffCallbackStatus, { label: string; cls: string }> = {
	new: { label: 'Новая', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
	in_progress: { label: 'В работе', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
	completed: { label: 'Завершена', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
	rejected: { label: 'Отказ', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

function normalizeWhatsappUrl(phone: string): string {
	let digits = (phone || '').replace(/\D/g, '');
	if (digits.length === 10 && digits.startsWith('0')) {
		digits = '996' + digits.slice(1);
	} else if (digits.length === 9) {
		digits = '996' + digits;
	}
	return digits ? `https://wa.me/${digits}` : '';
}

function formatDateTime(iso: string | null): string {
	if (!iso) return '—';
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '—';
	return d.toLocaleString('ru-RU', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
	});
}

export default function StaffConsultationsPanel({ onStatsChanged }: StaffConsultationsPanelProps) {
	const [statusFilter, setStatusFilter] = useState<'all' | StaffCallbackStatus>('new');
	const [searchQuery, setSearchQuery] = useState('');
	const [items, setItems] = useState<StaffCallbackItem[]>([]);
	const [counts, setCounts] = useState({ total: 0, new: 0, in_progress: 0, completed: 0, rejected: 0 });
	const [loading, setLoading] = useState(true);
	const [updatingId, setUpdatingId] = useState<number | null>(null);
	const [noteDrafts, setNoteDrafts] = useState<Record<number, string>>({});
	const [editingNoteId, setEditingNoteId] = useState<number | null>(null);

	const loadCallbacks = useCallback(async (st: 'all' | StaffCallbackStatus, q: string) => {
		setLoading(true);
		try {
			const res = await staffApi.getCallbacks({
				status: st === 'all' ? undefined : st,
				q: q.trim() || undefined,
			});
			setItems(res.results);
			setCounts(res.counts);
		} catch (err) {
			console.error('Ошибка загрузки консультаций:', err);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		loadCallbacks(statusFilter, searchQuery);
	}, [statusFilter, loadCallbacks]);

	const handleStatusChange = async (item: StaffCallbackItem, nextStatus: StaffCallbackStatus) => {
		setUpdatingId(item.id);
		try {
			await staffApi.updateCallback(item.id, { status: nextStatus });
			await loadCallbacks(statusFilter, searchQuery);
			onStatsChanged?.();
		} catch (err) {
			console.error('Ошибка обновления статуса консультации:', err);
		} finally {
			setUpdatingId(null);
		}
	};

	const handleSaveNote = async (item: StaffCallbackItem) => {
		setUpdatingId(item.id);
		try {
			const updated = await staffApi.updateCallback(item.id, {
				manager_note: noteDrafts[item.id] ?? item.manager_note,
			});
			setItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)));
			setEditingNoteId(null);
		} catch (err) {
			console.error('Ошибка сохранения заметки:', err);
		} finally {
			setUpdatingId(null);
		}
	};

	const statusCards: { key: 'all' | StaffCallbackStatus; label: string; count: number; accent: string }[] = [
		{ key: 'new', label: 'Новые', count: counts.new, accent: 'text-blue-700' },
		{ key: 'in_progress', label: 'В работе', count: counts.in_progress, accent: 'text-amber-700' },
		{ key: 'completed', label: 'Завершены', count: counts.completed, accent: 'text-emerald-700' },
		{ key: 'rejected', label: 'Отказ', count: counts.rejected, accent: 'text-slate-600' },
		{ key: 'all', label: 'Все', count: counts.total, accent: 'text-[#283375]' },
	];

	return (
		<div className="space-y-6">
			{/* Статус-карточки */}
			<div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
				{statusCards.map((card) => {
					const active = statusFilter === card.key;
					return (
						<button
							key={card.key}
							type="button"
							onClick={() => setStatusFilter(card.key)}
							className={`p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
								active
									? 'border-[#283375] bg-blue-50/40 shadow-xs'
									: 'border-slate-200 bg-white hover:border-slate-300'
							}`}
						>
							<div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
								{card.label}
							</div>
							<div className={`text-2xl font-black mt-1 ${card.accent}`}>{card.count}</div>
						</button>
					);
				})}
			</div>

			{/* Панель поиска */}
			<div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
				<form
					onSubmit={(e) => {
						e.preventDefault();
						loadCallbacks(statusFilter, searchQuery);
					}}
					className="flex flex-1 gap-2"
				>
					<input
						type="text"
						value={searchQuery}
						onChange={(e) => setSearchQuery(e.target.value)}
						placeholder="Поиск по имени, телефону, профессии или заметке..."
						className="flex-1 px-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#283375]/20 focus:border-[#283375]"
					/>
					<button
						type="submit"
						className="px-4 py-2.5 bg-[#283375] hover:bg-[#1e265a] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
					>
						Найти
					</button>
					{searchQuery && (
						<button
							type="button"
							onClick={() => {
								setSearchQuery('');
								loadCallbacks(statusFilter, '');
							}}
							className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-semibold rounded-xl transition-colors cursor-pointer"
						>
							Сбросить
						</button>
					)}
				</form>
				<button
					type="button"
					onClick={() => loadCallbacks(statusFilter, searchQuery)}
					className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer"
				>
					Обновить список
				</button>
			</div>

			{/* Таблица заявок на консультацию */}
			<div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
				{loading ? (
					<div className="p-12 text-center text-sm text-slate-500">Загрузка заявок на консультацию...</div>
				) : items.length === 0 ? (
					<div className="p-12 text-center text-sm text-slate-500">
						Заявок на консультацию в этом разделе пока нет.
					</div>
				) : (
					<div className="divide-y divide-slate-100">
						{items.map((item) => {
							const badge = STATUS_BADGE[item.status];
							const waUrl = normalizeWhatsappUrl(item.phone);
							const isBusy = updatingId === item.id;
							const isEditingNote = editingNoteId === item.id;

							return (
								<div
									key={item.id}
									className="p-4 sm:p-5 hover:bg-slate-50/70 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
								>
									<div className="space-y-1.5 flex-1 min-w-0">
										<div className="flex flex-wrap items-center gap-2">
											<span className="font-bold text-slate-900 text-sm sm:text-base">
												{item.name}
											</span>
											<span
												className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full border ${badge.cls}`}
											>
												{badge.label}
											</span>
											<span className="text-xs text-slate-400">
												{formatDateTime(item.created_at)}
											</span>
										</div>

										<div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-600">
											<a
												href={`tel:${item.phone}`}
												className="font-semibold text-[#283375] hover:underline"
											>
												{item.phone}
											</a>
											{waUrl && (
												<a
													href={waUrl}
													target="_blank"
													rel="noopener noreferrer"
													className="inline-flex items-center gap-1 text-emerald-700 font-semibold hover:underline"
												>
													WhatsApp ↗
												</a>
											)}
											<span>
												Профессия:{' '}
												<strong className="text-slate-800">
													{item.profession || 'не указана'}
												</strong>
											</span>
											{item.assigned_to_name && (
												<span className="text-slate-500">
													Ведёт: <strong className="text-slate-700">{item.assigned_to_name}</strong>
												</span>
											)}
										</div>

										{/* Заметка сотрудника */}
										{isEditingNote ? (
											<div className="flex flex-col sm:flex-row gap-2 pt-1.5 max-w-xl">
												<input
													type="text"
													value={noteDrafts[item.id] ?? item.manager_note}
													onChange={(e) =>
														setNoteDrafts((prev) => ({
															...prev,
															[item.id]: e.target.value,
														}))
													}
													placeholder="Комментарий по звонку..."
													className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#283375]"
												/>
												<div className="flex gap-1.5">
													<button
														type="button"
														disabled={isBusy}
														onClick={() => handleSaveNote(item)}
														className="px-3 py-1.5 bg-[#283375] text-white text-xs font-bold rounded-lg hover:bg-[#1e265a] disabled:opacity-50 cursor-pointer"
													>
														Сохранить
													</button>
													<button
														type="button"
														onClick={() => setEditingNoteId(null)}
														className="px-3 py-1.5 bg-slate-100 text-slate-600 text-xs font-semibold rounded-lg hover:bg-slate-200 cursor-pointer"
													>
														Отмена
													</button>
												</div>
											</div>
										) : (
											<div className="flex items-center gap-2 text-xs text-slate-500">
												{item.manager_note ? (
													<span className="italic text-slate-600">
														Заметка: {item.manager_note}
													</span>
												) : (
													<span>Заметки нет</span>
												)}
												<button
													type="button"
													onClick={() => {
														setNoteDrafts((prev) => ({
															...prev,
															[item.id]: item.manager_note,
														}));
														setEditingNoteId(item.id);
													}}
													className="text-blue-600 hover:underline font-semibold cursor-pointer"
												>
													{item.manager_note ? 'Изменить' : '+ Добавить заметку'}
												</button>
											</div>
										)}
									</div>

									{/* Кнопки смены статуса */}
									<div className="flex flex-wrap items-center gap-2 shrink-0">
										{item.status === 'new' && (
											<button
												type="button"
												disabled={isBusy}
												onClick={() => handleStatusChange(item, 'in_progress')}
												className="px-3.5 py-2 bg-[#283375] hover:bg-[#1e265a] text-white text-xs font-bold rounded-xl transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
											>
												Взять в работу
											</button>
										)}
										{item.status === 'in_progress' && (
											<>
												<button
													type="button"
													disabled={isBusy}
													onClick={() => handleStatusChange(item, 'completed')}
													className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
												>
													Завершить
												</button>
												<button
													type="button"
													disabled={isBusy}
													onClick={() => handleStatusChange(item, 'rejected')}
													className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
												>
													Отказ
												</button>
											</>
										)}
										{item.status !== 'new' && (
											<button
												type="button"
												disabled={isBusy}
												onClick={() => handleStatusChange(item, 'new')}
												className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap disabled:opacity-50 cursor-pointer"
											>
												В новые
											</button>
										)}
									</div>
								</div>
							);
						})}
					</div>
				)}
			</div>
		</div>
	);
}
