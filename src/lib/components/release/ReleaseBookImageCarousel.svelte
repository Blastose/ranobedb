<script lang="ts" module>
	const dateFormatter = new Intl.DateTimeFormat('en-US', {
		month: 'short',
		day: 'numeric',
		year: 'numeric',
		timeZone: 'UTC',
	});
</script>

<script lang="ts">
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import { languageNames } from '#lib/db/dbConsts.ts';
	import { getDisplayPrefsContext, getReleaseTitleDisplay } from '#lib/display/prefs.ts';
	import type { getHomeReleases } from '#lib/server/db/releases/query.ts';
	import BookCarousel from '../book/BookCarousel.svelte';
	import BookImage from '../book/BookImage.svelte';
	import { DateNumber } from '../form/release/releaseDate.ts';
	import Icon from '../icon/Icon.svelte';
	import LangFlag from '../titles/LangFlag.svelte';

	type HomeReleases = Awaited<ReturnType<typeof getHomeReleases>>;

	interface Props {
		releases: HomeReleases;
		heading: string;
		viewAllLink: string;
	}

	let { releases, heading, viewAllLink }: Props = $props();
	const displayPrefs = getDisplayPrefsContext();

	const formats = {
		digital: { icon: 'laptop', label: 'Digital' },
		print: { icon: 'bookW', label: 'Print' },
		audio: { icon: 'headphones', label: 'Audiobook' },
	} as const;

	const groups = $derived(Map.groupBy(releases, (card) => card.release_date));

	function dateLink(date: string) {
		const [path, search] = viewAllLink.split('?');
		const filters = new SvelteURLSearchParams(search);
		filters.set('minDate', date);
		filters.set('maxDate', date);
		return `${path}?${filters}`;
	}
</script>

{#snippet formatReleaseLinks(card: HomeReleases[number])}
	{#each Map.groupBy(card.releases, (edition) => edition.lang) as [lang, editions] (lang)}
		<div class="flex items-start gap-1">
			<div class="py-1" title={languageNames[lang]}>
				<LangFlag {lang} />
			</div>
			<div class="format-links grid min-w-0 flex-1 gap-0.5">
				{#each editions as edition (edition.id)}
					{const format = $derived(formats[edition.format])}
					{const title = $derived(getReleaseTitleDisplay({ obj: edition, prefs: $displayPrefs }))}
					{const label = $derived(`${languageNames[lang]} · ${format.label}`)}
					<a
						href="/release/{edition.id}"
						class="link-box grid h-6 place-items-center"
						title={`${title}\n${label}`}
						aria-label="{title} - {label}"
					>
						<Icon name={format.icon} width="16" height="16" />
					</a>
				{/each}
			</div>
		</div>
	{/each}
{/snippet}

<BookCarousel snapshotId={heading} {viewAllLink}>
	{#snippet link()}
		<h2 class="text-lg font-bold">{heading}</h2>
	{/snippet}
	{#snippet items()}
		{#each groups as [date, cards] (date)}
			{const releaseDate = $derived(new DateNumber(date))}
			{const isoDate = $derived(releaseDate.getDateFormatted())}
			<section class="date-group flex shrink-0 flex-col gap-2 self-start">
				<h3
					class="sticky left-1 ml-1 w-fit whitespace-nowrap text-xs font-semibold leading-5 @md:text-sm"
				>
					{#if releaseDate.isFullDate()}
						<a href={dateLink(isoDate)} class="link-box block px-1.5 py-1">
							<time datetime={isoDate}>{dateFormatter.format(new Date(isoDate))}</time>
						</a>
					{:else}
						<span class="block rounded bg-[var(--bg-light1)] px-1.5 py-1 dark:bg-[var(--bg-dark1)]">
							{isoDate}
						</span>
					{/if}
				</h3>
				<div class="cards grid grid-flow-col">
					{#each cards as card (card.book_id)}
						<div class="flex flex-col gap-1 px-1">
							<div class="book-preview relative">
								<BookImage
									book={{ ...card, id: card.book_id }}
									urlPrefix="/book/"
									titleSize="sm"
									reserveTwoTitleLines
								/>
							</div>
							{@render formatReleaseLinks(card)}
						</div>
					{/each}
				</div>
			</section>
		{:else}
			<p>None</p>
		{/each}
	{/snippet}
</BookCarousel>

<style>
	.format-links {
		grid-template-columns: repeat(3, minmax(0, 1.5rem));
	}

	.cards {
		--columns: 2;
		grid-auto-columns: calc(100cqw / var(--columns));
	}

	@container carousel-container (min-width: 300px) {
		.cards {
			--columns: 3;
		}
	}

	@container carousel-container (min-width: 448px) {
		.cards {
			--columns: 4;
		}
	}

	@container carousel-container (min-width: 560px) {
		.cards {
			--columns: 5;
		}
	}

	@container carousel-container (min-width: 672px) {
		.cards {
			--columns: 6;
		}
	}

	@container carousel-container (min-width: 784px) {
		.cards {
			--columns: 7;
		}
	}

	@container carousel-container (min-width: 896px) {
		.cards {
			--columns: 8;
		}
	}

	@container carousel-container (min-width: 1120px) {
		.cards {
			--columns: 9;
		}
	}

	@container carousel-container (min-width: 1235px) {
		.cards {
			--columns: 10;
		}
	}

	.date-group + .date-group .cards > :first-child .book-preview::before {
		content: '';
		position: absolute;
		top: -2.25rem;
		bottom: 0;
		left: calc(-0.25rem - 1px);
		width: 1px;
		background: var(--primary-200);
	}

	:global(.dark) .date-group + .date-group .cards > :first-child .book-preview::before {
		background: var(--dark-500);
	}
</style>
