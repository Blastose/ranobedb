import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	ORIGIN: { static: true },
	CF_TURNSTILE_SECRET_KEY: { static: true },
	MAILGUN_API_KEY: { static: true },
	MAILGUN_DOMAIN: { static: true },
	DATABASE_URL: { static: true },
	CF_ACCESS_KEY_ID: { static: true },
	CF_ACCOUNT_ID: { static: true },
	CF_BUCKET_NAME: { static: true },
	CF_SECRET_ACCESS_KEY: { static: true },
	PUBLIC_IMAGE_URL: { public: true, static: true },
	PUBLIC_CF_TURNSTILE_SITE_KEY: { public: true, static: true },
});
