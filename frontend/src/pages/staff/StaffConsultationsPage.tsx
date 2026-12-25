import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import StaffHeader from '../../components/staff/StaffHeader';
import { staffApi, StaffProfile } from '../../api/staff';
import StaffConsultationsPanel from './ui/StaffConsultationsPanel';

export default function StaffConsultationsPage() {
	const navigate = useNavigate();
	const [profile, setProfile] = useState<StaffProfile | null>(null);

	const loadProfile = useCallback(async () => {
		try {
			const p = await staffApi.getProfile();
			setProfile(p);
		} catch {
			navigate('/staff/login');
		}
	}, [navigate]);

	useEffect(() => {
		loadProfile();
	}, [loadProfile]);

	return (
		<div className='min-h-screen bg-[#f8fafc] text-slate-800 flex flex-col font-sans overflow-x-hidden'>
			<StaffHeader profile={profile} onProfileUpdated={setProfile} />

			<main className='max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 flex-1 w-full space-y-5 sm:space-y-6'>
				<div className='bg-gradient-to-r from-[#1b2559] via-[#283375] to-[#1e3a8a] text-white p-5 sm:p-6 rounded-3xl shadow-lg border border-blue-900/30'>
					<div className='inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-white/15 text-blue-100 text-[10px] font-extrabold uppercase tracking-wider border border-white/10 mb-2'>
						Обратная связь
					</div>
					<h2 className='text-xl sm:text-2xl font-black text-white tracking-tight'>
						Заявки на консультацию
					</h2>
					<p className='text-xs text-blue-100/80 leading-relaxed mt-1 max-w-2xl'>
						Обращения кандидатов на обратный звонок и первичную консультацию с сайта. Учёт ведётся отдельно от основных заявок на сертификацию и валидацию.
					</p>
				</div>

				<StaffConsultationsPanel onStatsChanged={loadProfile} />
			</main>
		</div>
	);
}
