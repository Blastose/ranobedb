import { expressionBuilder, sql, type SqlBool } from 'kysely';
import { escapeRegex } from '#lib/db/match.ts';
import type { DB } from '../dbTypes';

export function seriesSearch(query: string, seriesId?: number) {
	const eb = expressionBuilder<DB, never>();

	const matchingIds = eb
		.selectFrom('series_title')
		.select('series_title.series_id as id')
		.where((eb) =>
			eb.or([
				eb(eb.val(query), sql.raw('<%'), eb.ref('series_title.title')).$castTo<boolean>(),
				eb(eb.val(query), sql.raw('<%'), eb.ref('series_title.romaji')).$castTo<boolean>(),
			]),
		)
		.unionAll(
			eb
				.selectFrom('series')
				.select('series.id')
				.where((eb) =>
					eb.fn<SqlBool>('regexp_like', [
						'series.aliases',
						eb.val(`^${escapeRegex(query)}$`),
						eb.val('im'),
					]),
				),
		);

	// Used in internal api searches (/api/i/series) (e.g. searching for series relations) when searching directly by the series id
	if (seriesId) {
		return matchingIds.unionAll(
			eb.selectFrom('series').select('series.id').where('series.id', '=', seriesId),
		);
	}

	return matchingIds;
}
