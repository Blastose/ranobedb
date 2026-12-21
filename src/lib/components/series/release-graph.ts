import { DateNumber } from '#lib/components/form/release/releaseDate.ts';
import { groupBy } from '#lib/db/array.ts';
import { languageNames } from '#lib/db/dbConsts.ts';
import type { Image, Language } from '#lib/server/db/dbTypes.ts';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import utc from 'dayjs/plugin/utc';

dayjs.extend(customParseFormat);
dayjs.extend(utc);

export interface GraphBook {
	id: number;
	title: string;
	image: Pick<Image, 'filename' | 'width' | 'height' | 'nsfw'> | null;
	releases: GraphRelease[];
}

export interface GraphRelease {
	lang: Language;
	release_date: number;
}

export interface GraphPublisher {
	id: number;
	name: string;
	romaji: string | null;
	lang: Language | null;
}

export interface GraphPoint {
	x: number;
	y: number;
	bookId: number;
	title: string;
	image: GraphBook['image'];
	date: number;
	approximate: boolean;
	status: 'released' | 'upcoming' | 'uncertain';
}

export interface GraphAverage {
	days: number | null;
	count: number;
}

type GraphPrediction = Omit<GraphPoint, 'bookId' | 'status'> & {
	bookId: null;
	status: 'predicted';
	overdue: boolean;
};

export type GraphChartPoint = GraphPoint | GraphPrediction;

export type GraphData = ReturnType<typeof buildReleaseGraph>;
type GraphDateRange = NonNullable<ReturnType<typeof graphDate>>;

const dayMs = 86_400_000;
const dateFormats = { day: 'YYYY-MM-DD', month: 'YYYY-MM', year: 'YYYY' };

export function graphDate(date: number) {
	if (!Number.isInteger(date)) {
		return null;
	}
	const dateNumber = new DateNumber(date);
	const { year, month, day } = dateNumber.extractYearMonthDay();
	if (year < 1000 || year >= 9999 || (month === 99 && day !== 99)) {
		return null;
	}

	let precision: 'day' | 'month' | 'year' = 'day';
	if (month === 99) {
		precision = 'year';
	} else if (day === 99) {
		precision = 'month';
	}
	const parsed = dayjs.utc(dateNumber.getDateFormatted(), dateFormats[precision], true);
	if (!parsed.isValid()) {
		return null;
	}
	const start = parsed.valueOf();
	const end = parsed.endOf(precision).startOf('day').valueOf();
	return { start, end, x: end, approximate: precision !== 'day' };
}

function average(values: number[]): GraphAverage {
	if (values.length === 0) {
		return { days: null, count: 0 };
	}
	const total = values.reduce((sum, value) => sum + value, 0);
	return { days: total / values.length, count: values.length };
}

function getReleaseStatus(date: GraphDateRange, today: number): GraphPoint['status'] {
	if (date.end <= today) {
		return 'released';
	}
	if (date.start > today) {
		return 'upcoming';
	}
	return 'uncertain';
}

function getFirstReleasePoint(
	book: GraphBook,
	position: number,
	releases: GraphRelease[],
	today: number,
): GraphPoint | null {
	let first: GraphPoint | null = null;
	for (const release of releases) {
		if (first && release.release_date >= first.date) continue;
		const date = graphDate(release.release_date);
		if (!date) continue;

		first = {
			x: date.x,
			y: position,
			bookId: book.id,
			title: book.title,
			image: book.image,
			date: release.release_date,
			approximate: date.approximate,
			status: getReleaseStatus(date, today),
		};
	}
	return first;
}

function getReleaseIntervals(releasedPoints: GraphPoint[]) {
	const intervals: number[] = [];
	for (let i = 1; i < releasedPoints.length; i++) {
		const previous = releasedPoints[i - 1];
		const current = releasedPoints[i];

		// Skip approximate dates from the average
		if (!previous.approximate && !current.approximate) {
			intervals.push((current.x - previous.x) / dayMs);
		}
	}
	return average(intervals);
}

function getTranslationDelay(
	releasedPoints: GraphPoint[],
	originalPointsByBook: Map<number, GraphPoint>,
) {
	const delays: number[] = [];
	for (const point of releasedPoints) {
		const original = originalPointsByBook.get(point.bookId);
		if (!original || original.status !== 'released' || original.approximate || point.approximate) {
			continue;
		}
		delays.push((point.x - original.x) / dayMs);
	}
	return average(delays);
}

function getBooksBehindJapanese(
	lang: Language,
	releasedJapaneseBookIds: Set<number>,
	releasedPoints: GraphPoint[],
) {
	if (lang === 'ja' || releasedJapaneseBookIds.size === 0) {
		return null;
	}
	let booksBehind = releasedJapaneseBookIds.size;
	for (const point of releasedPoints) {
		if (releasedJapaneseBookIds.has(point.bookId)) {
			booksBehind--;
		}
	}
	return booksBehind;
}

function compareGraphPoints(a: GraphPoint, b: GraphPoint) {
	return a.x - b.x || a.y - b.y;
}

function predictNextRelease(points: GraphPoint[], today: number): GraphPrediction | null {
	if (points.some((point) => point.status !== 'released')) {
		return null;
	}

	// Predicted release date needs at least 3 previous books
	const [first, second, third] = points.slice(-3);
	if (!first || !second || !third || first.approximate || second.approximate || third.approximate) {
		return null;
	}
	if (second.y !== first.y + 1 || third.y !== second.y + 1) {
		return null;
	}
	if (first.x >= second.x || second.x >= third.x || points.some((point) => point.y > third.y)) {
		return null;
	}

	const averageInterval = Math.round((third.x - first.x) / (2 * dayMs));
	const x = third.x + averageInterval * dayMs;
	const date = dayjs.utc(x);
	if (date.year() >= 9999) {
		return null;
	}

	return {
		x,
		y: third.y + 1,
		bookId: null,
		title: 'Predicted next release',
		image: null,
		date: Number(date.format('YYYYMMDD')),
		approximate: false,
		status: 'predicted',
		overdue: x < today,
	};
}

function buildLanguageStatistics({
	pointsByLanguage,
	languages,
	originalLanguage,
	includeUpcoming,
	includePrediction,
	seriesCompleted,
	today,
}: {
	pointsByLanguage: Map<Language, GraphPoint[]>;
	languages: Language[];
	originalLanguage: Language;
	includeUpcoming: boolean;
	includePrediction: boolean;
	seriesCompleted: boolean;
	today: number;
}) {
	const originalPoints = pointsByLanguage.get(originalLanguage) ?? [];
	const originalPointsByBook = new Map(originalPoints.map((point) => [point.bookId, point]));
	const japanesePoints = pointsByLanguage.get('ja') ?? [];
	const releasedJapaneseBookIds = new Set(
		japanesePoints.filter((point) => point.status === 'released').map((point) => point.bookId),
	);
	const lines = languages.map((lang) => {
		const points = pointsByLanguage.get(lang) ?? [];
		points.sort(compareGraphPoints);
		const releasedPoints = points.filter((point) => point.status === 'released');
		let prediction: GraphPrediction | null = null;
		if (includePrediction && (!seriesCompleted || lang !== originalLanguage)) {
			const estimate = predictNextRelease(points, today);
			if (
				estimate &&
				(!seriesCompleted ||
					originalPoints.some((point) => point.y === estimate.y && point.status === 'released'))
			) {
				prediction = estimate;
			}
		}
		let translationDelay: GraphAverage | null = null;
		if (lang !== originalLanguage) {
			translationDelay = getTranslationDelay(releasedPoints, originalPointsByBook);
		}
		return {
			lang,
			points: includeUpcoming ? points : releasedPoints,
			prediction,
			interval: getReleaseIntervals(releasedPoints),
			translationDelay,
			booksBehindJapanese: getBooksBehindJapanese(lang, releasedJapaneseBookIds, releasedPoints),
		};
	});

	// Order languages by their first visible release, with empty lines last and ties
	// sorted alphabetically by display name
	return lines.toSorted(
		(a, b) =>
			(a.points[0]?.x ?? Infinity) - (b.points[0]?.x ?? Infinity) ||
			languageNames[a.lang].localeCompare(languageNames[b.lang], 'en'),
	);
}

function getGraphSummary(lines: { points: GraphPoint[]; prediction: GraphPrediction | null }[]) {
	let pointCount = 0;
	let min = Infinity;
	let max = -Infinity;
	for (const { points, prediction } of lines) {
		if (points.length === 0) {
			continue;
		}
		pointCount += points.length;
		min = Math.min(min, points[0].x);
		max = Math.max(max, prediction?.x ?? points[points.length - 1].x);
	}
	return { pointCount, dateRange: pointCount > 0 ? { min, max } : null };
}

export function buildReleaseGraph({
	books,
	languages,
	includeUpcoming,
	includePrediction,
	seriesCompleted,
	originalLanguage,
	today,
}: {
	books: GraphBook[];
	languages: Language[];
	includeUpcoming: boolean;
	includePrediction: boolean;
	seriesCompleted: boolean;
	originalLanguage: Language;
	today: number;
}) {
	const todayDate = graphDate(today);
	if (!todayDate) {
		throw new Error('Invalid current date for release graph');
	}

	const pointsByLanguage = new Map<Language, GraphPoint[]>();
	for (const [index, book] of books.entries()) {
		const releasesByLanguage = groupBy(book.releases, (release) => release.lang);
		for (const releases of Object.values(releasesByLanguage)) {
			const lang = releases[0].lang;
			const point = getFirstReleasePoint(book, index + 1, releases, todayDate.x);
			if (!point) {
				continue;
			}

			const points = pointsByLanguage.get(lang) ?? [];
			points.push(point);
			pointsByLanguage.set(lang, points);
		}
	}

	const lines = buildLanguageStatistics({
		pointsByLanguage,
		languages,
		originalLanguage,
		includeUpcoming,
		includePrediction,
		seriesCompleted,
		today: todayDate.x,
	});

	return {
		lines,
		...getGraphSummary(lines),
		bookCount: books.length,
		today: todayDate.x,
	};
}
