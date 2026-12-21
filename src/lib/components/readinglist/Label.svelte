<script lang="ts">
	import type { UserLabel } from '#lib/server/db/user/list.ts';
	import LabelIcon from '../icon/LabelIcon.svelte';

	interface Props {
		userLabel: UserLabel;
		activeLabels: number[];
	}

	let { userLabel, activeLabels }: Props = $props();
	let active = $derived(activeLabels.includes(userLabel.label_id));
</script>

<div class="flex flex-col gap-1">
	<a class={['reading-label flex gap-1 font-bold', { active }]} href="?l={userLabel.label_id}">
		<LabelIcon label={userLabel.label} />{userLabel.label} ({userLabel.count})</a
	>
	<div class={['box-underline', { active }]}></div>
</div>

<style>
	.reading-label {
		transition: color 300ms;
	}

	.reading-label.active {
		color: #64649e;
	}

	:global(.dark) .reading-label.active {
		color: #aeaed8;
	}

	.reading-label:hover:not(.active) {
		color: #7171a5;
	}

	:global(.dark) .reading-label:hover {
		color: #a9a9ce;
	}

	.box-underline {
		width: 100%;
		height: 0.166rem;
		transition: background-color 300ms;
		border-radius: 2rem 2rem 0px 0px;
	}

	.box-underline.active {
		background-color: var(--primary-500);
	}

	:global(.dark) .box-underline.active {
		background-color: var(--primary-500);
	}
</style>
