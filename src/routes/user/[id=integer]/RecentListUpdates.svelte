<script lang="ts">
	import TitleDisplay from '#lib/components/display/TitleDisplay.svelte';
	import ReadingListBadge from '#lib/components/book/ReadingListBadge.svelte';
	import Cover from '#lib/components/image/Cover.svelte';
	import { relativeTime } from '#lib/utils/relative-time.ts';
	import type { Book } from '#lib/server/db/books/books.ts';
	import type { SeriesMany } from '#lib/server/db/series/series.ts';
	import Icon from '#lib/components/icon/Icon.svelte';

	interface Props {
		title: string;
		items: { items: Book[]; type: 'book' } | { items: SeriesMany[]; type: 'series' };
		itemType: 'book' | 'series';
		viewAllHref: string;
	}

	let { title, items, itemType, viewAllHref }: Props = $props();
</script>

{#if items.items.length > 0}
	<section>
		<div class="flex items-center gap-2">
			<h2 class="text-lg font-bold">
				{title}
			</h2>
			<a href={viewAllHref} class="ml-6 text-xs">View all</a>
		</div>

		<div class="flex flex-col gap-1">
			{#each items.items as item, idx (item.id)}
				<div class="grid grid-cols-[60px_1fr] gap-2 rounded-lg px-2 py-1">
					<div class="pt-1">
						<a href="/{itemType}/{item.id}">
							{#if items.type === 'book'}
								<Cover image={items.items[idx].image} />
							{:else}
								<Cover image={items.items[idx].book?.image} />
							{/if}
						</a>
					</div>
					<div class="flex flex-col gap-1">
						<a class="link line-clamp-2 w-fit" href="/{itemType}/{item.id}"
							><TitleDisplay obj={item} /></a
						>
						<div class="flex items-center gap-2">
							<ReadingListBadge
								badge={item.label?.label ?? ''}
								textSize={'compact'}
								shadow={false}
							/>
							{#if item.score}
								<div class="flex items-center gap-1">
									<Icon name="star" height="16" width="16" />
									<p class="sub-text-alt text-xs">Score: {Number(item.score)}</p>
								</div>
							{/if}
						</div>
						<div class="sub-text-alt px-1 text-xs">
							{#if items.type === 'series'}
								{const vols_read = $derived(
									Number(
										items.items[idx].vols_read?.volumes_read ?? items.items[idx].c_vols_read?.count,
									),
								)}
								{#if vols_read > 0}
									<p>
										{vols_read} / {items.items[idx].volumes?.count} vols
									</p>
								{/if}
							{/if}
							{#if item.last_updated}
								<p title={item.last_updated.toLocaleString()}>
									{relativeTime(item.last_updated.getTime() / 1000, true)}
								</p>
							{/if}
						</div>
					</div>
				</div>
			{/each}
		</div>
	</section>
{/if}
