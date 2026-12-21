<script lang="ts">
	import { cubicInOut } from 'svelte/easing';
	import { crossfade } from 'svelte/transition';
	import { page } from '$app/state';
	import type { ListCounts } from '#lib/server/db/user/list.ts';

	interface Props {
		userIdNum: number;
		listCounts: ListCounts;
	}

	let { userIdNum, listCounts }: Props = $props();

	const tabs = [
		{
			type: 'Books',
			key: 'book',
			url: 'books?booklist=1',
		},
		{
			type: 'Series',
			key: 'series',
			url: 'series?serieslist=1',
		},
		{
			type: 'Releases',
			key: 'release',
			url: 'releases',
		},
		{
			type: 'Staff',
			key: 'staff',
			url: 'staff',
		},
		{
			type: 'Publishers',
			key: 'publishers',
			url: 'publishers',
		},
	] as const;

	let currentPage = $derived(new URL(page.url.href));
	let currentTab = $derived(currentPage.pathname.split('/').at(-1)?.split('?').at(0) || '');

	const [send, receive] = crossfade({
		duration: 250,
		easing: cubicInOut,
	});
</script>

<div class="flex flex-col gap-2">
	<a href="/user/{userIdNum}" class="link w-fit px-2">To profile</a>

	<div class="grid overflow-x-auto overflow-y-hidden whitespace-nowrap">
		<nav class="flex gap-4">
			{#each tabs as tab}
				{const active = $derived(tab.url.split('?').at(0) === currentTab)}
				<div class="flex flex-col gap-2">
					<a
						class="{active
							? 'link no-underline'
							: 'tab-hover'} flex items-center gap-2 px-2 font-semibold capitalize duration-[250ms]"
						href="/user/{userIdNum}/list/{tab.url}">{tab.type} ({listCounts[tab.key]})</a
					>
					{#if active}
						<div
							class="tab-underline bg-link h-[3px] w-full"
							in:send={{ key: 'trigger' }}
							out:receive={{ key: 'trigger' }}
						></div>
					{/if}
				</div>
			{/each}
		</nav>
	</div>
</div>

<style>
	.tab-hover:hover {
		color: var(--primary-500);
	}

	.tab-underline {
		border-radius: 2rem 2rem 0px 0px;
	}
</style>
