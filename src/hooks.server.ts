import type { ServerInit } from '@sveltejs/kit/hooks';
import { appSync } from '#lib/server/sync/app.ts';

// Start background sync with the online database (does nothing when SYNC_URL is empty).
export const init: ServerInit = () => {
	appSync();
};
