<script lang="ts" module>
	export type Rec = { hidden: boolean; locked: boolean; id: number };
	export type CopyTo = { to: Array<'book' | 'series' | 'release'>; langs?: Array<Language> };
</script>

<script lang="ts" generics="T extends Rec">
	import VisibilityDisplayOverflow from './VisibilityDisplayOverflow.svelte';
	import Icon from '#lib/components/icon/Icon.svelte';
	import type { DbItem, Language } from '#lib/server/db/dbTypes.ts';
	import { hasVisibilityPerms } from '#lib/db/permissions.ts';
	import type { User } from '#lib/server/lucia/lucia.ts';

	interface Props {
		item: T;
		type: DbItem;
		user: User | null;
		copyTo?: CopyTo | undefined;
		revision: number | undefined;
	}

	let { item, type, user, copyTo = undefined, revision }: Props = $props();

	function addRevisionParams(url: URL) {
		if (revision) {
			url.searchParams.set('revision', revision.toString());
		}
		return url;
	}

	function getHref(type: DbItem, item: { id: number }) {
		// We only need the relative part of the url so we use localhost as a dummy base
		let url = new URL(`/${type}/${item.id}/edit`, 'http://localhost:5173');
		url = addRevisionParams(url);
		return url.pathname + url.search;
	}
</script>

<div class="flex gap-2">
	{#if item.locked && !hasVisibilityPerms(user)}
		<p class="sub-btn loading flex w-fit items-center gap-2">
			<Icon name="lock" height="16" width="16" />Locked
		</p>
	{:else}
		<a class="sub-btn flex w-fit items-center gap-2" href={getHref(type, item)}
			><Icon name="pencil" height="16" width="16" />Edit</a
		>
	{/if}
	<a class="sub-btn flex w-fit items-center gap-2" href="/{type}/{item.id}/history">
		<Icon name="history" height="16" width="16" />History</a
	>
	<VisibilityDisplayOverflow {item} {type} {copyTo} {revision} />
</div>
