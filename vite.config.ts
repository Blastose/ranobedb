import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			// Consult https://kit.svelte.dev/docs/integrations#preprocessors
			// for more information about preprocessors
			preprocess: vitePreprocess(),

			// adapter-auto only supports some environments, see https://kit.svelte.dev/docs/adapter-auto for a list.
			// If your environment is not supported or you settled on a specific environment, switch out the adapter.
			// See https://kit.svelte.dev/docs/adapters for more information about adapters.
			adapter: adapter(),
			version: { pollInterval: 60000 },
			paths: { origin: process.env.ORIGIN },
		}),
	],
	test: {
		include: ['src/**/*.{test,spec}.{js,ts}'],
		exclude: ['src/tests/integration/**'],
	},
	optimizeDeps: {
		exclude: ['@node-rs/argon2'],
	},
});
