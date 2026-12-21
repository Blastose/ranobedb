<script lang="ts">
	// Adapted from https://github.com/ghostdevv/svelte-turnstile/blob/main/src/lib/Turnstile.svelte
	import { PUBLIC_CF_TURNSTILE_SITE_KEY } from '$app/env/public';
	import { onMount } from 'svelte';
	import type { Attachment } from 'svelte/attachments';

	interface Props {
		callback?: (token: string) => void;
		validToken?: any;
	}

	let {
		callback = () => {},
		validToken = $bindable(PUBLIC_CF_TURNSTILE_SITE_KEY === '1x00000000000000000000AA'),
	}: Props = $props();

	let loaded = $state(hasTurnstile());
	let mounted = $state(false);
	let widgetId: string | HTMLElement | undefined;

	onMount(() => {
		mounted = true;

		return () => {
			mounted = false;
		};
	});

	function hasTurnstile() {
		if (typeof window == 'undefined') return null;
		return 'turnstile' in window;
	}

	function loadCallback() {
		loaded = true;
	}

	export function reset(): void {
		window.turnstile.reset(widgetId);
	}

	const turnstile: Attachment<HTMLDivElement> = (node) => {
		validToken = PUBLIC_CF_TURNSTILE_SITE_KEY === '1x00000000000000000000AA';

		const id = window.turnstile.render(node, {
			sitekey: PUBLIC_CF_TURNSTILE_SITE_KEY,
			callback: (token: string) => {
				validToken = true;
				callback(token);
			},
		});

		widgetId = id ?? undefined;

		return () => {
			window.turnstile.remove(widgetId);
		};
	};
</script>

<svelte:head>
	{#if mounted && !loaded && PUBLIC_CF_TURNSTILE_SITE_KEY !== '1x00000000000000000000AA'}
		<script
			src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
			onload={loadCallback}
			async
		></script>
	{/if}
</svelte:head>

{#if PUBLIC_CF_TURNSTILE_SITE_KEY !== '1x00000000000000000000AA'}
	{#if loaded && mounted}
		<div class="h-[65px] w-[300px]" {@attach turnstile}></div>
	{:else}
		<div class="h-[65px] w-[300px]"></div>
	{/if}
{/if}
