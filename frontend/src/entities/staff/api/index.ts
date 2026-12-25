// frontend/src/entities/staff/api/index.ts
import { authApi } from './authApi';
import { applicationApi } from './applicationApi';
import { registryApi } from './registryApi';
import { callbackApi } from './callbackApi';

export * from './types';
export * from './token';
export { authApi } from './authApi';
export { applicationApi } from './applicationApi';
export { registryApi } from './registryApi';
export { callbackApi } from './callbackApi';

export const staffApi = {
	...authApi,
	...applicationApi,
	...registryApi,
	...callbackApi,
};

export default staffApi;
