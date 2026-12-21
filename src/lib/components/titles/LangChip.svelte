<script lang="ts">
	import type { Language } from '#lib/server/db/dbTypes.ts';

	interface Props {
		lang: Language;
	}

	let { lang }: Props = $props();
</script>

<div class="pt-[4px]">
	<p class="sub-text">
		{#if lang === 'zh-Hans'}
			{'zhs'}
		{:else if lang === 'zh-Hant'}
			{'zht'}
		{:else}{lang}
		{/if}
	</p>
</div>

<style>
	.sub-text {
		display: flex;
		align-items: center;
		justify-content: center;
		height: fit-content;
		font-size: 0.625rem;
		line-height: 1rem;
		font-weight: 600;
		text-transform: uppercase;
		border-radius: 0.375rem;
		border-width: 1px;
		border-color: var(--text-light-sub);
	}

	:global(.dark) .sub-text {
		border-color: var(--text-dark-sub);
	}
</style>
