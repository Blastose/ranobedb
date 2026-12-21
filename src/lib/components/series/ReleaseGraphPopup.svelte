<script lang="ts" module>
	import type { GraphChartPoint } from './release-graph';

	export interface ReleaseGraphPopupData {
		point: GraphChartPoint;
		releases: { point: GraphChartPoint; label: string; color: string }[];
		x: number;
		y: number;
	}
</script>

<script lang="ts">
	import { resolve } from '$app/paths';
	import { DateNumber } from '#lib/components/form/release/releaseDate.ts';
	import Icon from '#lib/components/icon/Icon.svelte';
	import Cover from '#lib/components/image/Cover.svelte';
	import { releaseGraphPointDetails } from './release-graph-chart';
	import { autoUpdate, computePosition, flip, offset, shift } from '@floating-ui/dom';

	interface Props {
		canvas: HTMLCanvasElement;
		tooltip: ReleaseGraphPopupData;
		element?: HTMLDivElement;
		onClose: () => void;
		onHoverChange: (hovered: boolean) => void;
		onFocusChange: (focused: boolean) => void;
	}

	let {
		canvas,
		tooltip,
		element = $bindable(),
		onClose,
		onHoverChange,
		onFocusChange,
	}: Props = $props();

	let { point, releases } = $derived(tooltip);
	let book = $derived(releases.find((release) => release.point.bookId !== null)?.point ?? point);
	let position = $state<{ x: number; y: number } | null>(null);

	function positionPopup(popup: HTMLDivElement) {
		const { x, y } = tooltip;
		const chartCanvas = canvas;
		const anchor = {
			contextElement: chartCanvas,
			getBoundingClientRect() {
				const rect = chartCanvas.getBoundingClientRect();
				return new DOMRect(rect.left + x, rect.top + y, 0, 0);
			},
		};
		let disposed = false;
		const cleanup = autoUpdate(chartCanvas, popup, () => {
			void computePosition(anchor, popup, {
				strategy: 'fixed',
				placement: 'top',
				middleware: [offset(12), flip(), shift({ padding: 8 })],
			}).then(({ x, y }) => {
				if (!disposed) position = { x, y };
			});
		});
		return () => {
			disposed = true;
			cleanup();
		};
	}
</script>

<div
	bind:this={element}
	{@attach positionPopup}
	role="dialog"
	aria-label="Release details"
	tabindex="-1"
	class="popup shadow-md"
	style:left="{position?.x ?? 0}px"
	style:top="{position?.y ?? 0}px"
	style:visibility={position ? 'visible' : 'hidden'}
	onpointerenter={() => onHoverChange(true)}
	onpointerleave={() => onHoverChange(false)}
	onfocusin={() => onFocusChange(true)}
	onfocusout={() => onFocusChange(false)}
>
	{#if book.image}
		<div class="w-16 shrink-0">
			<a href={resolve('/book/[id=integer]', { id: String(book.bookId) })}>
				<Cover image={book.image} useDefaultCoverAspectRatio={true} />
			</a>
		</div>
	{/if}
	<div class="flex flex-col gap-1">
		{#if book.bookId === null}
			<p class="font-semibold">{book.title}</p>
		{:else}
			<a
				class="link inline-flex items-center font-semibold"
				href={resolve('/book/[id=integer]', { id: String(book.bookId) })}
			>
				{book.title}
			</a>
		{/if}
		{#each releases as release (release.label)}
			<div>
				<p>
					<span
						class="mr-1 inline-block h-2 w-2 rounded-full"
						style:background-color={release.color}
					></span>
					{release.label} · #{point.y} ·
					<span class="whitespace-nowrap"
						>{new DateNumber(release.point.date).getDateFormatted()}</span
					>
				</p>
				{#each releaseGraphPointDetails(release.point) as detail}
					<p>{detail}</p>
				{/each}
			</div>
		{/each}
	</div>
	<button
		type="button"
		class="btn flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
		aria-label="Close release details"
		onclick={onClose}
	>
		<Icon name="close" width="18" height="18" />
	</button>
</div>

<style>
	.popup {
		position: fixed;
		z-index: 99999;
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		width: max-content;
		max-width: min(20rem, calc(100vw - 1rem));
		max-height: calc(100dvh - 1rem);
		overflow-y: auto;
		overflow-wrap: break-word;
		border-radius: 0.375rem;
		background-color: var(--bg-light1);
		padding: 0.5rem;
		font-size: 0.875rem;
		line-height: 1.25rem;
	}

	:global(.dark) .popup {
		background-color: var(--bg-dark1);
	}
</style>
