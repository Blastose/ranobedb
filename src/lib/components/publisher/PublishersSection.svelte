<script lang="ts">
	import NameDisplay from '#lib/components/display/NameDisplay.svelte';
	import { groupBy, sortByLangObjEntries } from '#lib/db/array.ts';
	import { languageNames } from '#lib/db/dbConsts.ts';
	import { getDisplayPrefsContext } from '#lib/display/prefs.ts';
	import type { BookOne } from '#lib/server/db/books/books.ts';
	import type { Language } from '#lib/server/db/dbTypes.ts';
	import Collapsible from '../display/Collapsible.svelte';

	interface Props {
		publishers: BookOne['publishers'];
		olang: Language;
		onlyOpenOlang: boolean;
	}

	let { publishers, olang, onlyOpenOlang }: Props = $props();

	let groupedPublishersByLang = $derived(groupBy(publishers, (item) => item.lang));

	const displayPrefs = getDisplayPrefsContext();

	function getLanguageFromString(langCode: string) {
		return languageNames[langCode as Language];
	}
</script>

<section>
	<h2 class="text-lg font-bold">Publishers</h2>

	<div class="flex flex-col gap-x-4 gap-y-1">
		{#each sortByLangObjEntries(Object.entries(groupedPublishersByLang), olang) as [key, publishers]}
			<section>
				<Collapsible
					open={onlyOpenOlang
						? key === olang
						: key === 'ja' ||
							key === 'en' ||
							Boolean($displayPrefs.title_prefs.find((v) => v.lang === key))}
				>
					{#snippet summary()}
						<h3 class="font-semibold">{getLanguageFromString(key)}</h3>
					{/snippet}
					{#snippet details()}
						<p>
							{#each publishers as publisher, index}
								<span>
									<a class="link" href="/publisher/{publisher.id}"
										><NameDisplay obj={publisher} /></a
									>
									<span class="text-xs">{publisher.publisher_type}</span
									>{#if index !== publishers.length - 1}<span>,{' '}</span>{/if}
								</span>
							{/each}
						</p>
					{/snippet}
				</Collapsible>
			</section>
		{:else}
			<p>This item doesn't have any publishers associated with it yet.</p>
		{/each}
	</div>
</section>
