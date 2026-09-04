<script lang="ts">
	import Hr from '#lib/components/layout/Hr.svelte';
	import DBItemShell from '#lib/components/layout/db/DBItemShell.svelte';
	import MarkdownToHtml from '#lib/components/markdown/MarkdownToHtml.svelte';
	import type { Staff, StaffWorks } from '#lib/server/db/staff/staff.ts';
	import type { User } from '#lib/server/lucia/lucia.ts';
	import { getDisplayPrefsContext, getNameDisplay, getNameDisplaySub } from '#lib/display/prefs.ts';
	import Works from './Works.svelte';
	import {
		bookwalkerAuthorLink,
		bookwalkerGlobalAuthorLink,
		bskyLink,
		kakuyomuLink,
		pixivLink,
		syosetuLink,
		twitterLink,
		wikidataLink,
	} from '#lib/components/db-links/db-ext-links.ts';
	import DbExtLinkShort from '#lib/components/db-links/DbExtLinkShort.svelte';
	import FollowStaff from '#lib/components/form/staff/FollowStaff.svelte';
	import type { Infer, SuperValidated } from 'sveltekit-superforms';
	import type { userListStaffSchema } from '#lib/server/zod/schema.ts';
	import NameDisplayBoth from '#lib/components/display/NameDisplayBoth.svelte';
	import Icon from '#lib/components/icon/Icon.svelte';
	import LangFlag from '#lib/components/titles/LangFlag.svelte';
	import { languageNames } from '#lib/db/dbConsts.ts';

	interface Props {
		staff: Staff;
		works: StaffWorks;
		user: User | null;
		revision: number | undefined;
		results: string;
		currentPage: number;
		totalPages: number;
		userListStaffForm: SuperValidated<Infer<typeof userListStaffSchema>> | undefined;
	}

	let {
		staff,
		works,
		user,
		revision,
		results,
		currentPage,
		totalPages,
		userListStaffForm = undefined,
	}: Props = $props();

	const displayPrefs = getDisplayPrefsContext();

	const aliases = $derived(staff.aliases.filter((v) => v.main_alias === false));
</script>

<DBItemShell
	dbItem="staff"
	{revision}
	name={getNameDisplay({ obj: staff, prefs: $displayPrefs.names })}
	subName={getNameDisplaySub({ obj: staff, prefs: $displayPrefs.names })}
	{user}
	item={staff}
>
	<section class="flex items-center gap-4">
		{#if user && userListStaffForm}
			<FollowStaff {staff} {userListStaffForm}></FollowStaff>
		{/if}
		<div class="flex items-center gap-2">
			<Icon name="peopleOutline" height="24" width="24" />
			<p class="text-sm">
				<span class="font-bold">{staff.follow_count?.count ?? 0}</span> followers
			</p>
		</div>
	</section>

	<div class="flex items-center gap-2 pt-1 text-sm">
		<span class="font-semibold">Primary language:</span>
		<LangFlag lang={staff.lang} />
		<span>{languageNames[staff.lang]}</span>
	</div>

	<section>
		<h2 class="text-lg font-bold">Biography</h2>
		{#if staff.description}
			<MarkdownToHtml markdown={staff.description} type="full" />
		{:else}
			<p class="mb-2 italic">No biography added</p>
		{/if}
	</section>

	{#if aliases.length > 0}
		<section>
			<h2 class="text-lg font-bold">Other names</h2>

			{#each aliases as alias (alias.id)}
				<p><NameDisplayBoth obj={alias} /></p>
			{:else}
				<p>No other names</p>
			{/each}
		</section>
	{/if}

	<section class="flex flex-col gap-1">
		<h2 class="text-lg font-bold">Links</h2>
		{#if staff.website || staff.bookwalker_id || staff.bookwalker_gl_con_id || staff.twitter_id || staff.pixiv_id || staff.wikidata_id || staff.syosetu_id || staff.kakuyomu_id || staff.bsky_id}
			<div class="flex flex-wrap gap-x-2 gap-y-2">
				{#if staff.website}
					<DbExtLinkShort href={staff.website} name="Website" />
				{/if}
				{#if staff.syosetu_id}
					<DbExtLinkShort fullLink={{ ...syosetuLink, value: staff.syosetu_id }} />
				{/if}
				{#if staff.kakuyomu_id}
					<DbExtLinkShort fullLink={{ ...kakuyomuLink, value: staff.kakuyomu_id }} />
				{/if}
				{#if staff.bookwalker_id}
					<DbExtLinkShort fullLink={{ ...bookwalkerAuthorLink, value: staff.bookwalker_id }} />
				{/if}
				{#if staff.bookwalker_gl_con_id}
					<DbExtLinkShort
						fullLink={{ ...bookwalkerGlobalAuthorLink, value: staff.bookwalker_gl_con_id }}
					/>
				{/if}
				{#if staff.twitter_id}
					<DbExtLinkShort fullLink={{ ...twitterLink, value: staff.twitter_id }} />
				{/if}
				{#if staff.bsky_id}
					<DbExtLinkShort fullLink={{ ...bskyLink, value: staff.bsky_id }} />
				{/if}
				{#if staff.pixiv_id}
					<DbExtLinkShort fullLink={{ ...pixivLink, value: staff.pixiv_id }} />
				{/if}
				{#if staff.wikidata_id}
					<DbExtLinkShort fullLink={{ ...wikidataLink, value: staff.wikidata_id }} />
				{/if}
			</div>
		{:else}
			<p class="italic">No links added</p>
		{/if}
	</section>

	<Hr />

	<div class="mt-2">
		<Works
			{currentPage}
			{results}
			{totalPages}
			{works}
			staffId={staff.aliases.find((v) => v.main_alias == true)?.id ?? -1}
		/>
	</div>
</DBItemShell>
