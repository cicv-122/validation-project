import apiClient from '../../../api/client';
import { authHeader } from './token';
import type { StaffCallbackItem, StaffCallbacksResponse, StaffCallbackStatus } from './types';

export const callbackApi = {
	async getCallbacks(params?: { status?: string; q?: string }): Promise<StaffCallbacksResponse> {
		const res = await apiClient.get('/certification/staff/callbacks/', {
			params,
			headers: authHeader(),
		});
		return res.data;
	},

	async updateCallback(
		id: number,
		payload: { status?: StaffCallbackStatus; manager_note?: string }
	): Promise<StaffCallbackItem> {
		const res = await apiClient.patch(`/certification/staff/callbacks/${id}/`, payload, {
			headers: authHeader(),
		});
		return res.data;
	},
};
