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
	}
});
