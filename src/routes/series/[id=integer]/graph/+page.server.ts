import { error, redirect } from '@sveltejs/kit';
import { getDisplayPrefsUser, getTitleDisplay } from '#lib/display/prefs.ts';
import { groupBy, sortByLangObjEntries } from '#lib/db/array.ts';
import { languagesArray } from '#lib/db/dbConsts.ts';
import { buildReleaseGraph, type GraphPublisher } from '#lib/components/series/release-graph.ts';
import { DBChanges } from '#lib/server/db/change/change.ts';
import { db } from '#lib/server/db/db.ts';
import { getSeriesGraphData } from '#lib/server/db/series/graph.ts';
import { seriesGraphFiltersSchema } from '#lib/server/zod/schema.ts';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';

export const load = async ({ params, locals, url }) => {
	if (!url.search) {
		redirect(307, `${url.pathname}?lang=ja&lang=en&upcoming=on&bookType=main&bookType=sub`);
	}

	const id = Number(params.id);
	const displayPrefs = getDisplayPrefsUser(locals.user);
	const titlePrefs = displayPrefs.title_prefs;

	const filtersForm = await superValidate(url, zod4(seriesGraphFiltersSchema));

	const filters = filtersForm.data;

	const graphData = await getSeriesGraphData(id, titlePrefs, filters);
	if (!graphData) error(404);
	const { books: bookRows, releaseLanguages, publishers, ...series } = graphData;
	await new DBChanges(db).itemHiddenError({
		item: series,
		itemId: id,
		itemName: 'series',
		user: locals.user,
		title: getTitleDisplay({ obj: series, prefs: titlePrefs }),
	});

	const releaseLanguageSet = new Set(releaseLanguages.map((release) => release.lang));
	const seriesLanguages = languagesArray.filter((lang) => releaseLanguageSet.has(lang));
	const requestedLanguages = filters.lang;
	filters.lang = seriesLanguages.filter((lang) => requestedLanguages.includes(lang));

	const books = bookRows.map((book) => ({
		...book,
		title: getTitleDisplay({ obj: book, prefs: titlePrefs }),
	}));

	const graph = buildReleaseGraph({
		books,
		languages: requestedLanguages.length === 0 ? seriesLanguages : filters.lang,
		includeUpcoming: filters.upcoming,
		includePrediction: filters.prediction,
		seriesCompleted: series.publication_status === 'completed',
		originalLanguage: series.olang,
		today: locals.today,
	});

	// This section for publishers keeps the publisher order that is displayed on the main series page
	// (e.g. Japanese lang > English lang, publisher > label relation)
	const groupedPublishers = groupBy(publishers, (publisher) => publisher.lang);
	const publishersById = new Map<number, GraphPublisher>();
	for (const [, group] of sortByLangObjEntries(Object.entries(groupedPublishers), series.olang)) {
		for (const publisher of group) {
			if (!publishersById.has(publisher.id)) {
				publishersById.set(publisher.id, publisher);
			}
		}
	}
	const seriesPublishers = [...publishersById.values()];
	filters.publisher = filters.publisher.filter((id) => publishersById.has(id));

	return {
		series,
		filtersForm,
		seriesLanguages,
		seriesPublishers,
		graph,
	};
};
