<script lang="ts">
	import { defaultUserListLabelsArray } from '#lib/db/dbConsts.ts';
	import ScoresChart from './ScoresChart.svelte';

	interface Props {
		user_stats_score: {
			gs: number;
			count: string | number | bigint;
		}[];
		user_stats_label: {
			label_id: number;
			count: string | number | bigint;
		}[];
		rating: {
			score: string | number;
			count: string | number | bigint;
		} | null;
		type: 'book' | 'series';
		id: number;
	}

	let { user_stats_score, user_stats_label, rating, type, id }: Props = $props();

	let scoreCount = $derived(user_stats_score.reduce((a, c) => a + Number(c.count), 0));
	let listCounts = $derived(user_stats_label.reduce((a, c) => a + Number(c.count), 0));
</script>

<div class="grid grid-cols-1 gap-x-2 gap-y-4 @md:grid-cols-2">
	<section>
		<h2 class="text-lg font-bold">User scores</h2>
		{#if scoreCount > 0}
			<ScoresChart {rating} {user_stats_score} />
		{:else}
			<p class="italic">There are no scores for this {type} yet</p>
		{/if}
	</section>

	<section>
		<h2 class="text-lg font-bold">User list stats</h2>
		{#if listCounts > 0}
			<div>
				{#each defaultUserListLabelsArray as ar, index}
					<div>
						{ar}: {user_stats_label.find((v) => v.label_id === index + 1)?.count ?? 0}
					</div>
				{/each}
				<div>Total: {listCounts}</div>
			</div>
		{:else}
			<p class="italic">No users have added this {type} to their list yet</p>
		{/if}
		{#if listCounts > 0}
			<p class="mt-4"><a class="link" href="/{type}/{id}/stats">View all stats</a></p>
		{/if}
	</section>
</div>
