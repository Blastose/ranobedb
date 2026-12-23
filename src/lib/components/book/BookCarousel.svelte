<script lang="ts">
	import { snapshot } from '$app/navigation';
	import { onDestroy, untrack } from 'svelte';
	import Icon from '#lib/components/icon/Icon.svelte';
	interface Props {
		snapshotId: string;
		link?: import('svelte').Snippet;
		items?: import('svelte').Snippet;
		viewAllLink?: string;
	}

	let { snapshotId, link, items, viewAllLink }: Props = $props();

	let width: number = $state(0);
	let counter = $state(0);
	let carouselContainer: HTMLDivElement | undefined = $state();
	let numTracks = $derived(
		carouselContainer && width ? carouselContainer.scrollWidth / width - 1 : 0,
	);
	let animation: { frame: number; target: number } | undefined;

	snapshot({
		id: untrack(() => `carousel:${snapshotId}`),
		capture: () => ({
			page: counter,
			left: animation?.target ?? carouselContainer?.scrollLeft ?? 0,
			width: carouselContainer?.clientWidth ?? 0,
		}),
		restore: (saved) => {
			const container = carouselContainer;
			if (!container || !container.clientWidth) return;
			stopScrolling();
			const pageWidth = container.clientWidth;
			const lastPage = Math.ceil((container.scrollWidth - pageWidth) / pageWidth);
			counter = Math.min(saved.page, lastPage);
			container.scrollLeft = saved.width === pageWidth ? saved.left : counter * pageWidth;
		},
	});

	function stopScrolling() {
		clearTimeout(timeout);
		if (animation) cancelAnimationFrame(animation.frame);
		animation = undefined;
	}

	onDestroy(stopScrolling);

	function scrollTo(element: HTMLElement | undefined, to: number, duration: number) {
		if (!element) {
			return;
		}
		stopScrolling();
		const start = element.scrollLeft;
		const change = to - start;
		let currentTime = 0;
		const increment = 25;

		function animateScroll() {
			currentTime += increment;
			const val = easeOutQuint(currentTime, start, change, duration);
			if (element) {
				element.scrollLeft = val;
			}
			if (currentTime < duration) {
				animation = { frame: requestAnimationFrame(animateScroll), target: to };
			} else {
				animation = undefined;
			}
		}

		animateScroll();
	}

	function easeOutQuint(currentTime: number, start: number, change: number, duration: number) {
		currentTime /= duration;
		currentTime--;
		return (
			change * (currentTime * currentTime * currentTime * currentTime * currentTime + 1) + start
		);
	}
	let animationDuration = 1000;

	let timeout: ReturnType<typeof setTimeout>;
	function onWidthChange(nextWidth: number) {
		if (width === nextWidth) return;
		const previousWidth = width;
		width = nextWidth;
		clearTimeout(timeout);
		if (!previousWidth || !width) return;

		timeout = setTimeout(() => {
			scrollTo(carouselContainer, 0, animationDuration);
			counter = 0;
		}, 300);
	}

	let buttonDimensions = '28';
</script>

<div class="flex flex-col gap-2">
	<div class="flex items-center justify-between">
		{@render link?.()}

		<div class="flex items-center">
			{#if viewAllLink}
				<p class="sub-text-alt mr-4 text-sm font-semibold"><a href={viewAllLink}>View all</a></p>
			{/if}
			<button
				type="button"
				class="btn rounded-full"
				disabled={counter <= 0}
				aria-label="Previous"
				onclick={() => {
					scrollTo(carouselContainer, (counter - 1) * width, animationDuration);
					counter--;
				}}><Icon name="chevronLeft" height={buttonDimensions} width={buttonDimensions} /></button
			>
			<button
				type="button"
				class="btn rounded-full"
				disabled={counter >= Math.ceil(numTracks)}
				aria-label="Next"
				onclick={() => {
					if (counter === Math.floor(numTracks)) {
						scrollTo(carouselContainer, carouselContainer!.scrollWidth - width, animationDuration);
					} else {
						scrollTo(carouselContainer, (counter + 1) * width, animationDuration);
					}
					counter++;
				}}><Icon name="chevronRight" height={buttonDimensions} width={buttonDimensions} /></button
			>
		</div>
	</div>

	<div class="grid overflow-x-hidden overflow-y-hidden" bind:clientWidth={null, onWidthChange}>
		<div class="carousel-container overflow-x-hidden" bind:this={carouselContainer}>
			{@render items?.()}
		</div>
	</div>
</div>
