<script lang="ts">
	import NameDisplay from '#lib/components/display/NameDisplay.svelte';
	import { DateNumber } from '#lib/components/form/release/releaseDate.ts';
	import DBItemShell from '#lib/components/layout/db/DBItemShell.svelte';
	import MarkdownToHtml from '#lib/components/markdown/MarkdownToHtml.svelte';
	import { languageNames } from '#lib/db/dbConsts.ts';
	import type { Release } from '#lib/server/db/releases/releases.ts';
	import type { User } from '#lib/server/lucia/lucia.ts';
	import { formatDuration } from '#lib/utils/duration.ts';
	import {
		getDisplayPrefsContext,
		getReleaseTitleDisplay,
		getReleaseTitleDisplaySub,
	} from '#lib/display/prefs.ts';
	import BookImageContainer from '#lib/components/layout/container/BookImageContainer.svelte';
	import BookImage from '#lib/components/book/BookImage.svelte';
	import ReleaseOptions from '#lib/components/book/id/ReleaseOptions.svelte';
	import type { Infer, SuperValidated } from 'sveltekit-superforms';
	import type { userListReleaseSchema } from '#lib/server/zod/schema.ts';
	import BookImageBadge from '#lib/components/book/BookImageBadge.svelte';
	import DbExtLinkShort from '#lib/components/db-links/DbExtLinkShort.svelte';

	interface Props {
		release: Release;
		revision: number | undefined;
		user: User | null;
		userListReleaseForm?: SuperValidated<Infer<typeof userListReleaseSchema>> | undefined;
	}

	let { release, revision, user, userListReleaseForm = undefined }: Props = $props();

	const displayPrefs = getDisplayPrefsContext();
</script>

<DBItemShell
	dbItem="release"
	{revision}
	name={getReleaseTitleDisplay({ obj: release, prefs: $displayPrefs })}
	subName={getReleaseTitleDisplaySub({ obj: release, prefs: $displayPrefs })}
	{user}
	item={release}
	copyTo={{ to: ['book'] }}
>
	{#if userListReleaseForm !== undefined}
		<dl>
			<div>
				<dt>List status</dt>
				<dd>
					<ReleaseOptions
						{release}
						{userListReleaseForm}
						showStatus={true}
						side="bottom"
						align="start"
					/>
				</dd>
			</div>
		</dl>
	{/if}

	<dl>
		<div>
			<dt>Released</dt>
			<dd>{new DateNumber(release.release_date).getDateFormatted()}</dd>
		</div>

		<div>
			<dt>Language</dt>
			<dd>{languageNames[release.lang]}</dd>
		</div>

		<div>
			<dt>Format</dt>
			<dd>{release.format}</dd>
		</div>

		{#if release.format === 'audio' && release.duration}
			<div>
				<dt>Duration</dt>
				<dd>{formatDuration(release.duration)}</dd>
			</div>
		{/if}
		{#if release.format !== 'audio' && release.pages}
			<div>
				<dt>Pages</dt>
				<dd>{release.pages}</dd>
			</div>
		{/if}

		{#if release.isbn13}
			<div>
				<dt>ISBN13</dt>
				<dd>{release.isbn13}</dd>
			</div>
		{/if}
	</dl>

	{#if release.description}
		<section>
			<h2 class="font-bold">Note</h2>
			<MarkdownToHtml markdown={release.description} type="full" />
		</section>
	{/if}

	<section class="flex flex-col gap-1">
		<h2 class="text-lg font-bold">Links</h2>
		{#if release.website || release.amazon || release.bookwalker || release.rakuten}
			<div class="flex flex-wrap gap-x-2 gap-y-2">
				{#if release.website}
					<DbExtLinkShort href={release.website} name="Website" />
				{/if}
				{#if release.amazon}
					<DbExtLinkShort href={release.amazon} name="Amazon" />
				{/if}
				{#if release.bookwalker}
					<DbExtLinkShort href={release.bookwalker} name="BookWalker" />
				{/if}
				{#if release.rakuten}
					<DbExtLinkShort href={release.rakuten} name="Rakuten" />
				{/if}
			</div>
		{:else}
			<p class="italic">No links added</p>
		{/if}
	</section>

	{#if release.isbn13}
		<section class="flex flex-col gap-1">
			<h2 class="text-lg font-bold">ISBN lookup</h2>
			<div class="flex flex-wrap gap-x-2 gap-y-2">
				{#if release.lang === 'ja'}
					<DbExtLinkShort
						href="https://ja.wikipedia.org/wiki/%E7%89%B9%E5%88%A5:%E6%96%87%E7%8C%AE%E8%B3%87%E6%96%99?isbn={release.isbn13}"
						name="Wikipedia book sources"
					/>
				{:else}
					<DbExtLinkShort
						href="https://en.wikipedia.org/wiki/Special:BookSources?isbn={release.isbn13}"
						name="Wikipedia book sources"
					/>
				{/if}
			</div>
		</section>
	{/if}

	{#if release.publishers.length > 0}
		<section>
			<h2 class="text-lg font-bold">Publishers</h2>
			<p>
				{#each release.publishers as publisher, index (`${publisher.id}|${publisher.publisher_type}`)}
					<span>
						<a class="link" href="/publisher/{publisher.id}"><NameDisplay obj={publisher} /></a>
						<span class="text-xs">{publisher.publisher_type}</span
						>{#if index !== release.publishers.length - 1}<span>, {' '}</span>{/if}
					</span>
				{/each}
			</p>
		</section>
	{/if}

	<section class="flex flex-col gap-2">
		<h2 class="text-lg font-bold">Book relations</h2>

		{#if release.books.length > 0}
			<BookImageContainer moreColumns={true}>
				{#each release.books as book (book.id)}
					<BookImage {book} urlPrefix="/book/" blurTop={Boolean(book.label)}>
						{#if book.label}
							<BookImageBadge badges={[book.label.label]} location="top-right" />
						{/if}
					</BookImage>
				{/each}
			</BookImageContainer>
		{:else}
			<p class="italic">None</p>
		{/if}
	</section>
</DBItemShell>

<style>
	dl > div {
		display: grid;
		grid-template-columns: 100px 1fr;
	}

	dt {
		font-weight: 700;
	}
</style>
