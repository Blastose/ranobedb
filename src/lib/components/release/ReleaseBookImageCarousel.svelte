<script lang="ts">
	import { languageNames, languageNamesShort } from '#lib/db/dbConsts.ts';
	import type { getReleases } from '#lib/server/db/releases/query.ts';
	import BookCarousel from '../book/BookCarousel.svelte';
	import BookImage from '../book/BookImage.svelte';
	import BookImageBadge from '../book/BookImageBadge.svelte';
	import { DateNumber } from '../form/release/releaseDate';

	interface Props {
		releases: Awaited<ReturnType<typeof getReleases>>['releases'];
		heading: string;
		viewAllLink: string;
	}

	let { releases, heading, viewAllLink }: Props = $props();
</script>

<BookCarousel {viewAllLink}>
	{#snippet link()}
		<h2 class="text-lg font-bold">{heading}</h2>
	{/snippet}
	{#snippet items()}
		{#each releases as release (release.id)}
			<div class="carousel-item">
				<BookImage
					book={{
						id: release.id,
						image: release.image,
						title: release.title,
						romaji: release.romaji,
						lang: release.lang,
					}}
					urlPrefix="/release/"
				>
					<BookImageBadge
						badges={[
							new DateNumber(release.release_date).getDateFormatted(),
							languageNamesShort[release.lang],
							release.format,
						]}
					/>
				</BookImage>
			</div>
		{:else}
			<p>None</p>
		{/each}
	{/snippet}
</BookCarousel>
