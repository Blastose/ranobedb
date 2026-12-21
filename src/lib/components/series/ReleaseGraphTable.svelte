<script lang="ts">
	import { resolve } from '$app/paths';
	import { DateNumber } from '#lib/components/form/release/releaseDate.ts';
	import { languageNames } from '#lib/db/dbConsts.ts';
	import type { GraphChartPoint, GraphData } from './release-graph';

	let { graph }: { graph: GraphData } = $props();

	const releaseRows = $derived(
		graph.lines
			.flatMap(({ lang, points, prediction }) => {
				const releases = prediction ? [...points, prediction] : points;
				return releases.map((point) => ({ lang, point }));
			})
			.sort((a, b) => a.point.y - b.point.y || a.point.x - b.point.x),
	);

	const releaseStatusLabels: Record<GraphChartPoint['status'], string> = {
		released: 'Released',
		upcoming: 'Upcoming',
		uncertain: 'Upcoming',
		predicted: 'Predicted',
	};
</script>

<div class="overflow-x-auto text-sm sm:text-base">
	<table class="w-full text-left [overflow-wrap:normal]">
		<caption class="sr-only">Series releases</caption>
		<thead>
			<tr>
				<th scope="col" class="p-2">Position</th>
				<th scope="col" class="p-2">Book</th>
				<th scope="col" class="p-2">Language</th>
				<th scope="col" class="p-2">Release date</th>
				<th scope="col" class="p-2">Status</th>
			</tr>
		</thead>
		<tbody>
			{#each releaseRows as { lang, point } (`${lang}-${point.y}`)}
				<tr class="border-t border-[var(--primary-200)] dark:border-[var(--dark-400)]">
					<td class="p-2">{point.y}</td>
					<th scope="row" class="p-2 font-normal">
						{#if point.bookId === null}
							{point.title}
						{:else}
							<a
								class="link"
								href={resolve('/book/[id=integer]', { id: String(point.bookId) })}
							>
								{point.title}
							</a>
						{/if}
					</th>
					<td class="p-2">{languageNames[lang]}</td>
					<td class="whitespace-nowrap p-2">
						{new DateNumber(point.date).getDateFormatted()}
					</td>
					<td class="p-2">
						{point.status === 'predicted' && point.overdue
							? 'Predicted date has passed'
							: releaseStatusLabels[point.status]}
					</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>
