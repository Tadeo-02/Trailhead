import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DATABASE_URL: { description: 'The database connection string.' },
	UPLOADS_DIR: {
		description: 'Folder where Docs & Files uploads are stored. Defaults to ./uploads.',
		schema: (value) => value || 'uploads'
	},
	GITHUB_TOKEN: {
		description:
			'Optional GitHub token for Version history: raises the API limit and reads private repositories.',
		schema: (value) => value || ''
	},
	SYNC_URL: {
		description:
			'Optional online database to sync with (a Turso libsql:// URL). Empty keeps everything local.',
		schema: (value) => value || ''
	},
	SYNC_TOKEN: {
		description: 'Auth token for SYNC_URL (from `turso db tokens create`).',
		schema: (value) => value || ''
	},
	SYNC_INTERVAL: {
		description: 'Seconds between background syncs. Defaults to 60.',
		schema: (value) => Math.max(5, Number(value) || 60)
	}
});
