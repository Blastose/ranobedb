<script lang="ts" generics="T extends string">
	import Icon, { type IconType } from '#lib/components/icon/Icon.svelte';

	interface Props {
		label: string;
		options: readonly { value: T; label: string; icon?: IconType }[];
		view: T;
		class?: string;
	}

	let { label, options, view = $bindable(), class: className }: Props = $props();
</script>

<div
	role="group"
	aria-label={label}
	class={['inline-flex overflow-hidden rounded-full border border-[var(--primary-500)]', className]}
>
	{#each options as option (option.value)}
		<button
			type="button"
			aria-pressed={view === option.value}
			onclick={() => (view = option.value)}
		>
			{#if option.icon}
				<Icon name={option.icon} width="18" height="18" />
			{/if}
			{option.label}
		</button>
	{/each}
</div>

<style>
	button {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		padding: 0.375rem 0.625rem;
		font-size: 0.875rem;
		transition: background-color 150ms;
	}

	button:hover:not([aria-pressed='true']) {
		background-color: var(--primary-200);
	}

	:global(.dark) button:hover:not([aria-pressed='true']) {
		background-color: var(--primary-800);
	}

	button[aria-pressed='true'] {
		background-color: var(--primary-600);
		color: white;
	}
</style>
