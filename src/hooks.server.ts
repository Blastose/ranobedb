import { error } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import type { Theme } from '#lib/stores/themeStore.ts';
import { getMode } from '#lib/mode/mode.ts';
import schedule from 'node-schedule';
import { sendRecentlyReleasedNotifications } from '#lib/server/db/cron/release.ts';
import {
	updateBookImageCacheAll,
	updateBookReleaseDate,
	updateBookReleaseDates,
} from '#lib/server/db/cron/book.ts';
import {
	updateNewlyLicensedEnglishSeries,
	updateSeriesAverage,
	updateSeriesPopularity,
	updateSeriesStartEndDates,
	updateSeriesTranslated,
} from '#lib/server/db/cron/series.ts';
import { Lucia } from '#lib/server/lucia/lucia.ts';
import { db } from '#lib/server/db/db.ts';
import { DateNumber, DateNumberGenerator } from '#lib/components/form/release/releaseDate.ts';
import { DBUsers } from '#lib/server/db/user/user.ts';

schedule.scheduleJob('0 0 * * *', async function () {
	await sendRecentlyReleasedNotifications();
	await updateBookReleaseDate();
	await updateBookReleaseDates();
	await updateBookImageCacheAll();
	await updateSeriesStartEndDates();
	await updateSeriesPopularity();
	await updateSeriesAverage();
	await updateSeriesTranslated();
	await updateNewlyLicensedEnglishSeries();
});

export const handle: Handle = async ({ event, resolve }) => {
	const sessionCookieName = 'auth_session';
	const sessionId = event.cookies.get(sessionCookieName);
	const lucia = new Lucia(db);
	if (!sessionId) {
		event.locals.user = null;
		event.locals.session = null;
	} else {
		const { session, user } = await lucia.validateSessionToken(sessionId);
		if (session !== null) {
			lucia.setSessionTokenCookie(event, sessionId, session.expiresAt);
		} else {
			lucia.deleteSessionTokenCookie(event);
		}
		event.locals.user = user;
		event.locals.session = session;
	}

	const themeCookie = event.cookies.get('theme');
	let theme: Theme = 'dark';
	if (themeCookie === 'light' || themeCookie === 'dark') {
		theme = themeCookie;
	}
	event.locals.theme = theme;

	const todayDateNumber = new DateNumber(DateNumberGenerator.fromToday().date);
	event.locals.today = todayDateNumber.date;

	if (event.url.pathname.startsWith('/api/v0/user')) {
		const authHeaderValue = event.request.headers.get('Authorization');
		if (!authHeaderValue) {
			if (!event.locals.user) return error(401, 'unauthorized');
		} else {
			const [type, token] = authHeaderValue.split(' ');
			if (type !== 'Bearer' || !token) {
				return error(400, 'Invalid authorization header format');
			}

			const dbUsers = new DBUsers(db);
			const user = await dbUsers.getUserByPat(token);
			if (!user) {
				return error(401, 'unauthorized');
			}
			event.locals.user = user;
			event.locals.pat = token;
		}
	}

	const response = await resolve(event, {
		transformPageChunk: ({ html }) => {
			return html.replace('<html lang="en">', `<html lang="en" class="${theme}">`);
		},
	});

	// Limit link header since it can be too large for Nginx
	// See https://github.com/sveltejs/kit/issues/11084
	if (getMode() === 'production') {
		const linkHeader = response.headers.get('link');
		let newLinkHeader = '';
		if (linkHeader) {
			const splits = linkHeader.split(',');
			for (const split of splits) {
				if (newLinkHeader.length + split.length < 3500) {
					newLinkHeader += split;
				}
			}
		}
		if (newLinkHeader) {
			response.headers.set('link', newLinkHeader);
		} else {
			response.headers.delete('link');
		}
	}

	return response;
};
