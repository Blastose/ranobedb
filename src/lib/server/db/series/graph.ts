import { jsonArrayFrom, jsonObjectFrom } from 'kysely/helpers/postgres';
import type { LanguagePriority, SeriesGraphFilters } from '#lib/server/zod/schema.ts';
import { withBookTitleCte } from '../books/books';
import { db } from '../db';
import type { Language } from '../dbTypes';
import { withSeriesTitleCte } from './series';

const completeReleaseTypes = ['complete', 'omnibus'] as const;

export function getSeriesGraphData(
	id: number,
	titlePrefs: LanguagePriority[],
	filters: SeriesGraphFilters,
) {
	const comparisonLanguages: Language[] = [...filters.lang, 'ja'];

	return db
		.with('graph_series', () => withSeriesTitleCte(titlePrefs).where('series.id', '=', id))
		.with('graph_books', () =>
			withBookTitleCte(titlePrefs)
				.innerJoin('series_book', 'series_book.book_id', 'book.id')
				.where('series_book.series_id', '=', id)
				.where('book.hidden', '=', false)
				.select(['series_book.book_type', 'series_book.sort_order']),
		)
		.with('graph_releases', (qb) =>
			qb
				.selectFrom('graph_books')
				.innerJoin('release_book', 'release_book.book_id', 'graph_books.id')
				.innerJoin('release', 'release.id', 'release_book.release_id')
				.where('release.hidden', '=', false)
				.select([
					'release.id',
					'graph_books.id as book_id',
					'release.lang',
					'release.format',
					'release.release_date',
					'release_book.rtype',
				]),
		)
		.with('matching_releases', (qb) =>
			qb
				.selectFrom('graph_releases')
				.crossJoin('graph_series')
				.selectAll('graph_releases')
				.$if(filters.format.length > 0, (qb) =>
					qb.where('graph_releases.format', 'in', filters.format),
				)
				.where('graph_releases.rtype', 'in', completeReleaseTypes)
				.$if(filters.lang.length > 0, (qb) =>
					qb.where((eb) =>
						eb.or([
							eb('graph_releases.lang', 'in', comparisonLanguages),
							eb('graph_releases.lang', '=', eb.ref('graph_series.olang')),
						]),
					),
				)
				.$if(filters.publisher.length > 0, (qb) =>
					qb.where((eb) =>
						eb.exists(
							eb
								.selectFrom('release_publisher')
								.innerJoin('publisher', 'publisher.id', 'release_publisher.publisher_id')
								.select('release_publisher.release_id')
								.whereRef('release_publisher.release_id', '=', 'graph_releases.id')
								.where('publisher.hidden', '=', false)
								.where('publisher.id', 'in', filters.publisher),
						),
					),
				),
		)
		.selectFrom('graph_series')
		.select([
			'id',
			'hidden',
			'olang',
			'title',
			'romaji',
			'lang',
			'title_orig',
			'romaji_orig',
			'publication_status',
		])
		.select((eb) => [
			jsonObjectFrom(
				eb
					.selectFrom('graph_books')
					.leftJoin('image', 'image.id', 'graph_books.c_image_id')
					.select(['image.filename', 'image.nsfw'])
					.orderBy('graph_books.sort_order')
					.orderBy('graph_books.id')
					.limit(1),
			).as('cover'),
			jsonArrayFrom(eb.selectFrom('graph_releases').select('lang').distinct()).as(
				'releaseLanguages',
			),
			jsonArrayFrom(
				eb
					.selectFrom('graph_books')
					.select([
						'graph_books.id',
						'graph_books.title',
						'graph_books.title_orig',
						'graph_books.romaji',
						'graph_books.romaji_orig',
						'graph_books.lang',
					])
					.$if(filters.bookType.length > 0, (qb) =>
						qb.where('graph_books.book_type', 'in', filters.bookType),
					)
					.select((eb) => [
						jsonObjectFrom(
							eb
								.selectFrom('image')
								.select(['image.filename', 'image.width', 'image.height', 'image.nsfw'])
								.whereRef('image.id', '=', 'graph_books.c_image_id'),
						).as('image'),
						jsonArrayFrom(
							eb
								.selectFrom('matching_releases')
								.select(['matching_releases.lang', 'matching_releases.release_date'])
								.whereRef('matching_releases.book_id', '=', 'graph_books.id'),
						).as('releases'),
					])
					.orderBy('graph_books.sort_order')
					.orderBy('graph_books.id'),
			).as('books'),
			jsonArrayFrom(
				eb
					.selectFrom('graph_releases')
					.innerJoin('release_publisher', 'release_publisher.release_id', 'graph_releases.id')
					.innerJoin('publisher', 'publisher.id', 'release_publisher.publisher_id')
					.where('publisher.hidden', '=', false)
					.select([
						'publisher.id',
						'publisher.name',
						'publisher.romaji',
						'graph_releases.lang',
						'release_publisher.publisher_type',
					])
					.distinct()
					.orderBy('release_publisher.publisher_type')
					.orderBy('publisher.id'),
			).as('publishers'),
		])
		.executeTakeFirst();
}
