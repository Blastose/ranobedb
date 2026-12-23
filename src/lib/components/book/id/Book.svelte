<script lang="ts">
	import type { BookOne, BookSeries } from '#lib/server/db/books/books.ts';
	import { getBgImageStyle, getThemeContext } from '#lib/stores/themeStore.ts';
	import type { User } from '#lib/server/lucia/lucia.ts';
	import BookModal from './BookModal.svelte';
	import type { userListBookSchema, userListReleaseSchema } from '#lib/server/zod/schema.ts';
	import type { Infer, SuperValidated } from 'sveltekit-superforms';
	import Description from '#lib/components/book/Description.svelte';
	import VisibilityDisplay from '#lib/components/layout/db/VisibilityDisplay.svelte';
	import VisibilityDisplayPerm from '#lib/components/layout/db/VisibilityDisplayPerm.svelte';
	import BookImage from '../BookImage.svelte';
	import BookCarousel from '../BookCarousel.svelte';
	import { buildRedirectUrl } from '#lib/utils/url.ts';
	import { page } from '$app/state';
	import { getDisplayPrefsContext } from '#lib/display/prefs.ts';
	import TitleDisplay from '#lib/components/display/TitleDisplay.svelte';
	import PublishersSection from '#lib/components/publisher/PublishersSection.svelte';
	import BookReleases from './BookReleases.svelte';
	import StaffsSectionSnippet from '#lib/components/staff/StaffsSectionSnippet.svelte';
	import { sortByLang } from '#lib/db/array.ts';
	import TitlesSection from '#lib/components/titles/TitlesSection.svelte';
	import { buildImageUrl } from '../book';
	import Tags from '#lib/components/series/Tags.svelte';
	import LangChip from '#lib/components/titles/LangChip.svelte';
	import BookImageBadge from '../BookImageBadge.svelte';
	import UserStats from '#lib/components/shared/UserStats.svelte';
	import Rating from '#lib/components/shared/Rating.svelte';
	import { defaultUserListLabelsCssClass } from '#lib/utils/colors.ts';
	import { hasEditPerms } from '#lib/db/permissions.ts';
	import Cover from '#lib/components/image/Cover.svelte';

	interface Props {
		book: BookOne;
		book_series: BookSeries | undefined;
		revision: number | undefined;
		user: User | null;
		userListForm?: SuperValidated<Infer<typeof userListBookSchema>> | undefined;
		allCustLabels?: { id: number; label: string }[] | undefined;
		userListReleaseForm?: SuperValidated<Infer<typeof userListReleaseSchema>> | undefined;
	}

	let {
		book,
		book_series,
		revision,
		user,
		userListForm = undefined,
		allCustLabels = undefined,
		userListReleaseForm = undefined,
	}: Props = $props();

	const theme = getThemeContext();
	let imageUrl = $derived(buildImageUrl(book.image?.filename));
	let bgImageStyle = $derived(getBgImageStyle($theme, imageUrl));
	let previousBook = $derived(
		book_series?.books[book_series?.books.findIndex((v) => v.id === book.id) - 1],
	); // We use [] brackets here because using -1 with .at() gets the last element of the array and we don't want that
	let nextBook = $derived(
		book_series?.books.at(book_series?.books.findIndex((v) => v.id === book.id) + 1),
	);
	const displayPrefs = getDisplayPrefsContext();
</script>

<div class="flex flex-col gap-4">
	<div class="banner-img {revision ? 'h-[128px]' : 'h-[256px]'}" style={bgImageStyle}>
		<div class="blur-image"></div>
	</div>

	<div class="z-10 -mt-32 flex flex-col gap-4">
		<div
			class="grid grid-cols-1 gap-6 pb-4 @sm:grid-cols-[168px_1fr] @md:grid-cols-[256px_1fr] sm:gap-4 md:gap-8"
		>
			<div class="flex flex-col items-center gap-4">
				{#if book.image}
					{#key book.image.id}
						<div class="w-full max-w-[196px] @sm:max-w-[150px] @md:max-w-[200px]">
							<Cover image={book.image} revealable={true}>
								{#if hasEditPerms(user)}
									<a
										href="/image/{book.image.id}"
										class="absolute bottom-2 left-2 rounded-md bg-black/50 px-2 py-1 text-xs text-white opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
									>
										Edit image
									</a>
								{/if}
							</Cover>
						</div>
					{/key}
				{:else}
					<div class="h-[320px] w-[240px] rounded-md bg-neutral-500">
						<p class="p-4">No cover</p>
					</div>
				{/if}

				{#if userListForm}
					{#if user}
						<!-- This div is needed to prevent the flex from above because the BookModal component has a portal -->
						<!-- so it will generate an empty gap space before hydration -->
						<div class="flex w-full justify-center">
							{#key book.id}
								<BookModal {userListForm} {book} allCustLabels={allCustLabels ?? []} />
							{/key}
						</div>
					{:else}
						<a
							class="primary-btn w-full max-w-xs"
							href={buildRedirectUrl(new URL(page.url.href), '/login')}>Add to reading list</a
						>
					{/if}
				{/if}
			</div>

			<div>
				<h1 class="text-3xl font-bold sm:text-4xl">
					<TitleDisplay obj={book} />
				</h1>
				<p class="sub-text"><TitleDisplay obj={book} type="sub" /></p>

				<section class="pt-4">
					<VisibilityDisplay
						item={book}
						type="book"
						{user}
						copyTo={{ to: ['release', 'series'], langs: book.titles.map((t) => t.lang) }}
						{revision}
					/>
				</section>

				<section>
					<VisibilityDisplayPerm item={book} {user} />
				</section>

				<div class="flex justify-between gap-6 pt-4 @sm:justify-normal">
					{#if previousBook}
						<a class="link" href="/book/{previousBook.id}">{'<-'} Previous book</a>
					{/if}
					{#if nextBook}
						<a class="link" href="/book/{nextBook.id}">Next book {'->'}</a>
					{/if}
				</div>

				<div class="pb-2 pt-3">
					<Rating
						rating={book.rating}
						itemId={book.id}
						itemType="book"
						numReviews={Number(book.num_reviews?.count) || undefined}
					/>
				</div>

				<section>
					<h2 class="text-lg font-bold">Description</h2>
					{#if book.description || book.description_ja}
						{#key book.id}
							{#if $displayPrefs.descriptions === 'en'}
								<Description description={(book.description || book.description_ja) ?? ''} />
							{:else if $displayPrefs.descriptions === 'ja'}
								<Description description={book.description_ja || book.description} />
							{/if}
						{/key}
					{:else}
						<p>This book doesn't have a description yet.</p>
					{/if}
				</section>
			</div>
		</div>

		<TitlesSection titles={book.titles} />

		{#if book_series && book_series.tags.length > 0}
			<Tags tags={book_series.tags || []} />
		{/if}

		<section>
			<h2 class="text-lg font-bold">Staff</h2>
			<div class="flex flex-col gap-x-4 gap-y-2">
				{#each sortByLang(book.editions, book.olang) as edition (edition.eid)}
					<div class="flex flex-col gap-2">
						<div class="grid grid-cols-[24px_1fr] gap-1 font-semibold">
							<LangChip lang={edition.lang || book.olang} />
							<p>{edition.title}</p>
						</div>
						<StaffsSectionSnippet staffs={edition.staff} />
					</div>
				{/each}
			</div>
		</section>

		<PublishersSection publishers={book.publishers} olang={book.olang} onlyOpenOlang={false} />

		<BookReleases
			releases={book.releases}
			releaseDates={book.c_release_dates}
			olang={book.olang}
			{userListReleaseForm}
		/>

		{#if book_series}
			{#key book_series.id}
				<section>
					<h2 class="text-lg font-bold">Series</h2>
					<div class="flex flex-col gap-2">
						<BookCarousel snapshotId="book-series">
							{#snippet link()}
								<span>
									<a class="link w-fit font-bold" href="/series/{book_series.id}"
										><TitleDisplay obj={book_series} /></a
									>{#if book_series.label?.label}
										<span
											style="outline-color: var(--{defaultUserListLabelsCssClass(
												book_series.label?.label,
											)});"
											class="ml-2 whitespace-nowrap rounded-full px-2 text-xs font-bold outline outline-2"
											>{book_series.label?.label}</span
										>{/if}
								</span>
							{/snippet}
							{#snippet items()}
								{#each book_series.books as other_book, index (other_book.id)}
									{const isCurrent = $derived(other_book.id === book.id)}
									<div class="carousel-item">
										<BookImage
											book={other_book}
											urlPrefix="/book/"
											blurTop={Boolean(other_book.label)}
										>
											{#if other_book.label}
												<BookImageBadge
													badges={[
														`${other_book.label.label}`,
														other_book.score?.score
															? `Score: ${Number(other_book.score.score)}`
															: '',
													]}
													location="top-right"
												/>
											{/if}
											{#if isCurrent}
												<BookImageBadge
													badges={[`Viewing #${index + 1}`]}
													location="bottom-right"
												/>
											{:else}
												<BookImageBadge badges={[`#${index + 1}`]} location="bottom-right" />
											{/if}
										</BookImage>
									</div>
								{/each}
							{/snippet}
						</BookCarousel>
					</div>
				</section>
			{/key}
		{/if}

		{#if revision === undefined}
			<UserStats
				rating={book.rating}
				type="book"
				id={book.id}
				user_stats_score={book.user_stats_score}
				user_stats_label={book.user_stats_label}
			/>
		{/if}
	</div>
</div>

<style>
	.banner-img {
		overflow: hidden;
		background-repeat: no-repeat;
		background-size: cover;
		background-position: 20% 20%;
		margin-left: calc(-50vw + 50%);
		margin-right: calc(-50vw + 50%);
	}

	.blur-image {
		height: 100%;
		width: 100%;
		backdrop-filter: blur(8px);
	}
</style>
