<script lang="ts">
	import { resolve } from '$app/paths';
	import { buildImageUrl } from '$lib/components/book/book';
	import SeriesGraphFilters from '$lib/components/form/series/filters/SeriesGraphFilters.svelte';
	import NoIndex from '$lib/components/layout/NoIndex.svelte';
	import PageTitle from '$lib/components/layout/PageTitle.svelte';
	import DbRouteShell from '$lib/components/layout/db/DBRouteShell.svelte';
	import ReleaseGraph from '$lib/components/series/ReleaseGraph.svelte';
	import { languageNames } from '$lib/db/dbConsts';
	import { getDisplayPrefsContext, getTitleDisplay } from '$lib/display/prefs';
	import type { GraphAverage } from '$lib/components/series/release-graph';
	import { getBgImageStyle, getThemeContext } from '$lib/stores/themeStore';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const displayPrefs = getDisplayPrefsContext();
	const theme = getThemeContext();
	let title = $derived(getTitleDisplay({ obj: data.series, prefs: $displayPrefs.title_prefs }));
	let coverUrl = $derived(
		data.series.cover?.nsfw && !$displayPrefs.show_nsfw
			? null
			: buildImageUrl(data.series.cover?.filename),
	);
	let bgImageStyle = $derived(getBgImageStyle($theme, coverUrl));
	let showBookPositionLabels = $state(false);

	function duration(days: number) {
		return Math.abs(days) >= 365.25
			? `${(days / 365.25).toFixed(1)} years`
			: `${(days / 30.4375).toFixed(1)} months`;
	}

	function formatJapaneseCatchUp(booksBehind: number | null) {
		if (booksBehind === null) {
			return 'N/A';
		}
		if (booksBehind === 0) {
			return 'Caught up';
		}
		const bookLabel = booksBehind === 1 ? 'book' : 'books';
		return `${booksBehind} ${bookLabel} untranslated`;
	}
</script>

{#snippet average(value: GraphAverage, unit: 'book' | 'interval')}
	{#if value.days === null}
		N/A
	{:else}
		{duration(value.days)}
		<span class="sub-text whitespace-nowrap text-sm">
			({value.count}
			{value.count === 1 ? unit : `${unit}s`})
		</span>
	{/if}
{/snippet}

{#snippet translationDelay(value: GraphAverage | null)}
	{#if value}
		{@render average(value, 'book')}
	{:else}
		N/A
	{/if}
{/snippet}

<PageTitle title={`Release graph for ${title}`} />
<NoIndex />

<DbRouteShell theme={$theme} {bgImageStyle}>
	<div class="flex flex-col gap-2">
		<header class="pb-2">
			<h1 class="flex flex-col text-2xl font-bold">
				<span class="text-xl font-bold">Release graph</span>
				<a class="link w-fit" href={resolve('/series/[id=integer]', { id: String(data.series.id) })}
					>{title}</a
				>
			</h1>
		</header>

		<SeriesGraphFilters
			filtersForm={data.filtersForm}
			languages={data.seriesLanguages}
			publishers={data.seriesPublishers}
			seriesId={data.series.id}
		/>

		<section class="flex min-w-0 flex-col gap-2" aria-label="Release timeline">
			{#if data.graph.pointCount > 0}
				{#key data.graph}
					<ReleaseGraph graph={data.graph} bind:showBookPositionLabels />
				{/key}
			{:else}
				<p>
					No releases match these filters. Adjust the languages, book types, formats, or publishers.
				</p>
			{/if}
		</section>

		<section class="flex flex-col gap-2">
			<h2 class="text-lg font-bold">Publication statistics</h2>
			<div class="text-sm sm:text-base">
				<table class="statistics-table w-full text-left [overflow-wrap:normal]">
					<thead>
						<tr>
							<th scope="col" class="p-2">Language</th>
							<th scope="col" class="p-2">Average release interval</th>
							<th scope="col" class="p-2">Average translation delay</th>
							<th scope="col" class="p-2">Books behind</th>
						</tr>
					</thead>
					<tbody>
						{#each data.graph.lines as line (line.lang)}
							<tr>
								<th scope="row" class="whitespace-nowrap p-2">{languageNames[line.lang]}</th>
								<td class="p-2">{@render average(line.interval, 'interval')}</td>
								<td class="p-2">{@render translationDelay(line.translationDelay)}</td>
								<td class="p-2">
									{formatJapaneseCatchUp(line.booksBehindJapanese)}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</section>
	</div>
</DbRouteShell>

<style>
	.statistics-table tbody tr {
		border-top: 1px solid var(--primary-200);
	}

	:global(.dark) .statistics-table tbody tr {
		border-top-color: var(--dark-400);
	}
</style>
