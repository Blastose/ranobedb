<script lang="ts">
	import type { Language } from '#lib/server/db/dbTypes.ts';
	import type { GraphChartPoint, GraphData } from './release-graph';
	import { buildReleaseGraphDatasets, toggleReleaseGraphLanguage } from './release-graph-chart';
	import { getThemeContext } from '#lib/stores/themeStore.ts';
	import { onMount } from 'svelte';
	import {
		Chart,
		LineController,
		LineElement,
		PointElement,
		LinearScale,
		Tooltip,
		Legend,
		type Plugin,
	} from 'chart.js';
	import ReleaseGraphPopup, { type ReleaseGraphPopupData } from './ReleaseGraphPopup.svelte';

	Chart.register(LineController, LineElement, PointElement, LinearScale, Tooltip, Legend);

	let {
		graph,
		showBookPositionLabels = $bindable(false),
	}: { graph: GraphData; showBookPositionLabels: boolean } = $props();

	let canvas: HTMLCanvasElement | undefined = $state();
	let tooltipElement: HTMLDivElement | undefined = $state();
	let activeTooltip = $state<ReleaseGraphPopupData | null>(null);
	let tooltipHovered = false;
	let showScrollableChart = $state(false);
	let hideTooltipTimeout: ReturnType<typeof setTimeout> | undefined;
	let chart: Chart<'line', GraphChartPoint[]> | null = null;
	const theme = getThemeContext();
	const hiddenLanguages = new Set<Language>();
	const dayMs = 86_400_000;

	function keepTooltipOpen() {
		clearTimeout(hideTooltipTimeout);
	}

	function hideTooltip() {
		keepTooltipOpen();
		tooltipHovered = false;
		activeTooltip = null;
	}

	function dismissTooltip() {
		chart?.tooltip?.setActiveElements([], { x: 0, y: 0 });
		hideTooltip();
	}

	function scheduleTooltipHide() {
		keepTooltipOpen();
		if (tooltipHovered) {
			return;
		}

		// Allow pointer to cross the gap between point and its popup
		hideTooltipTimeout = setTimeout(() => {
			if (!tooltipHovered && !tooltipElement?.contains(document.activeElement)) {
				hideTooltip();
			}
		}, 75);
	}

	function handleTooltipInteraction(active: boolean) {
		if (active) {
			keepTooltipOpen();
		} else {
			scheduleTooltipHide();
		}
	}

	function handleTooltipHoverChange(hovered: boolean) {
		tooltipHovered = hovered;
		handleTooltipInteraction(hovered);
	}

	function getLabelX(chart: Chart<'line'>, label: string, x: number) {
		const { ctx, chartArea } = chart;
		const halfWidth = ctx.measureText(label).width / 2;
		return Math.max(chartArea.left + halfWidth, Math.min(chartArea.right - halfWidth, x));
	}

	function getYAxisMax() {
		const lastPosition = Math.max(
			graph.bookCount,
			...graph.lines.map((line) => line.prediction?.y ?? 0),
		);
		const padding = Math.max(1, Math.ceil(lastPosition * (showBookPositionLabels ? 0.08 : 0.05)));
		return lastPosition + padding;
	}

	function setShowBookPositionLabels(value: boolean) {
		showBookPositionLabels = value;
		const y = chart?.options.scales?.y;
		if (y) y.max = getYAxisMax();
		chart?.update('none');
	}

	function createChart(dark: boolean) {
		const dateRange = graph.dateRange;
		if (!canvas || !dateRange) return null;
		const textColor = dark ? '#ccc' : '#555';
		const gridColor = dark ? '#404040' : '#e3e3e3';
		const datasets = buildReleaseGraphDatasets(graph, dark, hiddenLanguages);
		const { min, max } = dateRange;
		const padding = min === max ? 30 * dayMs : Math.max(7 * dayMs, (max - min) * 0.025);
		const dateFormat = new Intl.DateTimeFormat('en', {
			year: 'numeric',
			month: 'short',
			timeZone: 'UTC',
			...(max - min < 120 * dayMs ? ({ day: 'numeric' } as const) : {}),
		});
		const today = graph.today;
		const todayLine: Plugin<'line'> = {
			id: 'release-graph-today',
			afterDatasetsDraw(chart) {
				const x = chart.scales.x;
				if (today < x.min || today > x.max) return;
				const pixel = x.getPixelForValue(today);
				const { ctx, chartArea } = chart;
				ctx.save();
				ctx.strokeStyle = textColor;
				ctx.fillStyle = textColor;
				ctx.setLineDash([4, 4]);
				ctx.beginPath();
				ctx.moveTo(pixel, chartArea.top);
				ctx.lineTo(pixel, chartArea.bottom);
				ctx.stroke();
				ctx.textAlign = 'center';
				const labelX = getLabelX(chart, 'Today', pixel);
				ctx.fillText('Today', labelX, chartArea.top - 6);
				ctx.restore();
			},
		};
		const bookPositionLabels: Plugin<'line'> = {
			id: 'release-graph-book-position-labels',
			afterDatasetsDraw(chart) {
				if (!showBookPositionLabels) return;
				const { ctx } = chart;
				ctx.save();
				ctx.font = '12px sans-serif';
				ctx.textAlign = 'center';
				ctx.textBaseline = 'bottom';
				ctx.fillStyle = textColor;
				ctx.strokeStyle = dark ? '#222' : '#fff';
				ctx.lineWidth = 3;
				ctx.lineJoin = 'round';
				chart.data.datasets.forEach((dataset, datasetIndex) => {
					if (!chart.isDatasetVisible(datasetIndex)) return;
					chart.getDatasetMeta(datasetIndex).data.forEach((element, index) => {
						const point = dataset.data[index] as GraphChartPoint;
						const label = String(point.y);
						const x = getLabelX(chart, label, element.x);
						ctx.strokeText(label, x, element.y - 10);
						ctx.fillText(label, x, element.y - 10);
					});
				});
				ctx.restore();
			},
		};
		const chart = new Chart<'line', GraphChartPoint[]>(canvas, {
			type: 'line',
			plugins: [todayLine, bookPositionLabels],
			data: { datasets },
			options: {
				responsive: true,
				maintainAspectRatio: false,
				animation: false,
				layout: { padding: { top: 16 } },
				interaction: { mode: 'nearest', intersect: true },
				scales: {
					x: {
						type: 'linear',
						min: min - padding,
						max: max + padding,
						title: { display: true, text: 'Publication date', color: textColor },
						ticks: {
							color: textColor,
							maxTicksLimit: 8,
							maxRotation: 0,
							callback: (value) => dateFormat.format(Number(value)),
						},
						grid: { color: gridColor },
					},
					y: {
						min: 1,
						max: getYAxisMax(),
						title: { display: true, text: 'Book position', color: textColor },
						ticks: { color: textColor, precision: 0, maxTicksLimit: 11 },
						grid: { color: gridColor },
					},
				},
				plugins: {
					legend: {
						labels: { color: textColor },
						onClick: (_event, item, legend) => {
							if (item.datasetIndex === undefined) return;
							dismissTooltip();
							const { lang, visible } = toggleReleaseGraphLanguage(
								legend.chart,
								datasets,
								item.datasetIndex,
							);
							if (visible) hiddenLanguages.delete(lang);
							else hiddenLanguages.add(lang);
						},
						onHover: (_event, _item, legend) => {
							legend.chart.canvas.style.cursor = 'pointer';
						},
						onLeave: (_event, _item, legend) => {
							legend.chart.canvas.style.cursor = 'default';
						},
					},
					tooltip: {
						enabled: false,
						external: ({ tooltip }) => {
							if (tooltipHovered) return;
							const items = tooltip.dataPoints ?? [];
							const item = items[0];
							if (tooltip.opacity === 0 || !item) {
								scheduleTooltipHide();
								return;
							}
							keepTooltipOpen();
							const point = datasets[item.datasetIndex].data[item.dataIndex];
							const releases = items.flatMap(({ datasetIndex, dataIndex }) => {
								const dataset = datasets[datasetIndex];
								const release = dataset.data[dataIndex];
								if (release.x !== point.x || release.y !== point.y) return [];
								return [{ point: release, label: dataset.label ?? '', color: dataset.color }];
							});
							activeTooltip = {
								point,
								releases,
								x: tooltip.caretX,
								y: tooltip.caretY,
							};
						},
					},
				},
				onClick: (_event, elements) => {
					if (!elements.length) hideTooltip();
				},
				onHover: (_event, elements) => {
					chart.canvas.style.cursor = elements.length ? 'pointer' : 'default';
				},
			},
		});
		return chart;
	}

	// On mobile devices, the user can drag their pointer on the chart points, but it will scroll as they move through the points
	// This function prevents that behaviour
	function handlePointDrag(element: HTMLCanvasElement) {
		let startedOnPoint = false;

		function handleTouchStart(event: TouchEvent) {
			const points = chart?.getElementsAtEventForMode(event, 'nearest', { intersect: true }, false);
			startedOnPoint = event.touches.length === 1 && Boolean(points?.length);
		}

		function handleTouchMove(event: TouchEvent) {
			if (startedOnPoint && event.touches.length === 1 && event.cancelable) {
				event.preventDefault();
			}
		}

		element.addEventListener('touchstart', handleTouchStart, { passive: true });
		element.addEventListener('touchmove', handleTouchMove, { passive: false });
		return () => {
			element.removeEventListener('touchstart', handleTouchStart);
			element.removeEventListener('touchmove', handleTouchMove);
		};
	}

	onMount(() => {
		const unsubscribe = theme.subscribe((value) => {
			hideTooltip();
			chart?.destroy();
			chart = createChart(value === 'dark');
		});
		return () => {
			keepTooltipOpen();
			unsubscribe();
			chart?.destroy();
			chart = null;
		};
	});
</script>

<svelte:document
	onpointerdown={(event) => {
		const target = event.target;
		if (target instanceof Node && !canvas?.contains(target) && !tooltipElement?.contains(target)) {
			dismissTooltip();
		}
	}}
	onkeydown={(event) => {
		if (event.key === 'Escape' && activeTooltip) dismissTooltip();
	}}
/>

<div class="flex flex-col gap-2">
	<div
		class="overflow-x-auto @md:overflow-visible"
		onscroll={() => {
			if (activeTooltip) dismissTooltip();
		}}
	>
		<div class="relative h-[420px] w-full {showScrollableChart ? 'min-w-[48rem] @md:min-w-0' : ''}">
			<canvas
				bind:this={canvas}
				{@attach handlePointDrag}
				aria-label="Release graph by language. Hover over or tap a point for details."
			>
				Release graph by language.
			</canvas>
		</div>
	</div>
	{#if activeTooltip && canvas}
		<ReleaseGraphPopup
			{canvas}
			tooltip={activeTooltip}
			bind:element={tooltipElement}
			onClose={dismissTooltip}
			onHoverChange={handleTooltipHoverChange}
			onFocusChange={handleTooltipInteraction}
		/>
	{/if}
	<div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs @sm:text-base">
		<label class="flex items-center gap-2 @md:hidden">
			<input type="checkbox" class="checkbox" bind:checked={showScrollableChart} />
			<span>Scrollable graph</span>
		</label>
		<label class="ml-auto flex items-center gap-2">
			<input
				type="checkbox"
				class="checkbox"
				checked={showBookPositionLabels}
				onchange={(event) => setShowBookPositionLabels(event.currentTarget.checked)}
			/>
			<span>Show book position labels</span>
		</label>
	</div>
	<details class="flex flex-col gap-2 text-sm">
		<summary class="w-fit cursor-pointer font-semibold">Graph legend</summary>
		<div class="flex flex-col gap-2">
			<ul class="flex flex-wrap gap-x-4 gap-y-1" aria-label="Markers">
				<li><span aria-hidden="true">●</span> Exact release date</li>
				<li><span aria-hidden="true">◆</span> Approximate release date</li>
				<li><span aria-hidden="true">△</span> Upcoming release date</li>
				<li><span aria-hidden="true">✳︎</span> Predicted release date</li>
			</ul>
			<ul class="flex flex-wrap gap-x-4 gap-y-1" aria-label="Lines">
				<li class="flex items-center gap-2">
					<span class="w-8 border-t-2 border-current" aria-hidden="true"></span>
					Exact release date
				</li>
				<li class="flex items-center gap-2">
					<span class="w-8 border-t-2 border-dotted border-current" aria-hidden="true"></span>
					Approximate release date
				</li>
				<li class="flex items-center gap-2">
					<span class="w-8 border-t-2 border-dashed border-current" aria-hidden="true"></span>
					Upcoming release date
				</li>
				<li class="flex items-center gap-2">
					<span class="dash-dot h-0.5 w-8" aria-hidden="true"></span>
					Predicted release date
				</li>
			</ul>
		</div>
	</details>
</div>

<style>
	.dash-dot {
		background-image: repeating-linear-gradient(
			to right,
			currentColor 0 6px,
			transparent 6px 9px,
			currentColor 9px 10px,
			transparent 10px 13px
		);
	}
</style>
