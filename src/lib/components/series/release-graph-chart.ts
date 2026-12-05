import { languageNames } from '$lib/db/dbConsts';
import type { Language } from '$lib/server/db/dbTypes';
import type { Chart, ChartDataset, PointStyle } from 'chart.js';
import type { GraphChartPoint, GraphData } from './release-graph';

export type ReleaseGraphDataset = ChartDataset<'line', GraphChartPoint[]> & {
	lang: Language;
	color: string;
};

const languageColors: Record<Language, { light: string; dark: string }> = {
	ja: { light: '#8167d4', dark: '#a394ff' },
	en: { light: '#3864b9', dark: '#78a8ff' },
	'zh-Hant': { light: '#1e8591', dark: '#63dce7' },
	th: { light: '#ba5548', dark: '#ff9075' },
	de: { light: '#91771e', dark: '#f2ce52' },
	'zh-Hans': { light: '#b74251', dark: '#ff818b' },
	fr: { light: '#3d915c', dark: '#83d59b' },
	es: { light: '#a8661e', dark: '#ffb651' },
	ko: { light: '#b14687', dark: '#f78ed0' },
	ar: { light: '#788930', dark: '#c1d66f' },
	bg: { light: '#956e53', dark: '#d5ad88' },
	ca: { light: '#a67a0f', dark: '#efd06b' },
	cs: { light: '#7768ae', dark: '#b6a5eb' },
	ck: { light: '#668395', dark: '#9abed4' },
	da: { light: '#bd5572', dark: '#f496b0' },
	el: { light: '#2e7da8', dark: '#76c7f1' },
	eo: { light: '#5b8f3f', dark: '#a3d97f' },
	eu: { light: '#a76851', dark: '#e8a08a' },
	fa: { light: '#9a56aa', dark: '#d49be7' },
	fi: { light: '#587cbc', dark: '#9dbcf0' },
	ga: { light: '#648d35', dark: '#b1d873' },
	gd: { light: '#328e7c', dark: '#7bd4bc' },
	he: { light: '#6572bf', dark: '#a9b1f1' },
	hi: { light: '#b97124', dark: '#f5be73' },
	hr: { light: '#ae6060', dark: '#eaa0a0' },
	hu: { light: '#7e8643', dark: '#c6cc85' },
	id: { light: '#c45f42', dark: '#ff9b78' },
	it: { light: '#4a7f65', dark: '#91c6a7' },
	iu: { light: '#588990', dark: '#9eced5' },
	mk: { light: '#b26684', dark: '#eba2bf' },
	ms: { light: '#4d784a', dark: '#a5d891' },
	la: { light: '#946e87', dark: '#cfaac3' },
	lt: { light: '#808737', dark: '#ced783' },
	lv: { light: '#9e6374', dark: '#dba0b2' },
	nl: { light: '#c5683f', dark: '#ffac85' },
	no: { light: '#5e80a4', dark: '#9fbfdf' },
	pl: { light: '#ad566d', dark: '#ed9ab0' },
	'pt-pt': { light: '#258372', dark: '#71ceb3' },
	'pt-br': { light: '#758632', dark: '#c0df6a' },
	ro: { light: '#aa782e', dark: '#eac58c' },
	ru: { light: '#805278', dark: '#d6a4ce' },
	sk: { light: '#6f7fb6', dark: '#afbee9' },
	sl: { light: '#458e83', dark: '#97d6cc' },
	sr: { light: '#a6688e', dark: '#dca4cb' },
	sv: { light: '#988024', dark: '#e2cd78' },
	ta: { light: '#a57042', dark: '#ddb186' },
	tr: { light: '#c7587b', dark: '#ff98ba' },
	uk: { light: '#4886b4', dark: '#88c5fd' },
	ur: { light: '#548e5d', dark: '#9cd4a3' },
	vi: { light: '#837234', dark: '#e3ca76' },
};

function languageColor(lang: Language, dark: boolean) {
	const colors = languageColors[lang];
	return dark ? colors.dark : colors.light;
}

function pointStyle(point: GraphChartPoint): PointStyle {
	if (point.status === 'predicted') return 'star';
	if (point.approximate) return 'rectRot';
	return point.status === 'upcoming' ? 'triangle' : 'circle';
}

function pointFillColor(point: GraphChartPoint, color: string, dark: boolean) {
	if (point.status === 'released') {
		return color;
	}
	return dark ? '#222' : '#fff';
}

export function releaseGraphPointDetails(point: GraphChartPoint) {
	if (point.status === 'predicted') {
		if (point.overdue) return ['Predicted date has passed'];
		return ['Predicted date'];
	}
	const details: string[] = [];
	if (point.approximate) {
		details.push('Approximate date');
	}
	if (point.status === 'upcoming') {
		details.push('Upcoming release');
	} else if (point.status === 'uncertain') {
		details.push('Release date uncertain');
	}
	return details;
}

export function buildReleaseGraphDatasets(
	graph: GraphData,
	dark: boolean,
	hiddenLanguages: ReadonlySet<Language>,
): ReleaseGraphDataset[] {
	const datasets: ReleaseGraphDataset[] = [];
	for (const { lang, points, prediction } of graph.lines) {
		if (!points.length) {
			continue;
		}

		const chartPoints = prediction ? [...points, prediction] : points;
		const color = languageColor(lang, dark);
		datasets.push({
			lang,
			color,
			label: languageNames[lang],
			data: chartPoints,
			hidden: hiddenLanguages.has(lang),
			borderColor: color,
			backgroundColor: color,
			borderWidth: 2,
			tension: 0,
			pointRadius: graph.pointCount > 100 ? 3 : 4,
			pointHoverRadius: 7,
			pointHitRadius: 8,
			pointStyle: chartPoints.map(pointStyle),
			pointBackgroundColor: chartPoints.map((point) => pointFillColor(point, color, dark)),
			segment: {
				borderDash: (context) => {
					const a = chartPoints[context.p0DataIndex];
					const b = chartPoints[context.p1DataIndex];
					if (b.status === 'predicted') {
						return [6, 3, 1, 3];
					}
					if (a.approximate || b.approximate) {
						return [2, 4];
					}
					if (a.status !== 'released' || b.status !== 'released') {
						return [6, 4];
					}
					return undefined;
				},
			},
		});
	}

	return datasets;
}

export function toggleReleaseGraphLanguage(
	chart: Pick<Chart, 'isDatasetVisible' | 'setDatasetVisibility' | 'update'>,
	datasets: ReleaseGraphDataset[],
	datasetIndex: number,
) {
	const lang = datasets[datasetIndex].lang;
	const visible = !chart.isDatasetVisible(datasetIndex);
	chart.setDatasetVisibility(datasetIndex, visible);
	chart.update();
	return { lang, visible };
}
