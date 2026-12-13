import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DATABASE_URL: { description: 'The database connection string.' },
	UPLOADS_DIR: {
		description: 'Folder where Docs & Files uploads are stored. Defaults to ./uploads.',
		schema: (value) => value || 'uploads'
	}
});
