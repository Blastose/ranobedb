import { DBBooks } from '#lib/server/db/books/books.ts';
import { languageSchema, releaseSchema, revisionSchema } from '#lib/server/zod/schema.ts';
import { error, redirect } from '@sveltejs/kit';
import { superValidate } from 'sveltekit-superforms';
import { zod4 } from 'sveltekit-superforms/adapters';
import { hasEditPerms, hasVisibilityPerms } from '#lib/db/permissions.ts';
import { getCurrentVisibilityStatus } from '#lib/server/db/dbHelpers.ts';
import { db } from '#lib/server/db/db.ts';
import { buildRedirectUrl } from '#lib/utils/url.ts';
import { DBReleases } from '#lib/server/db/releases/releases.ts';

export const load = async ({ params, locals, url }) => {
	if (!locals.user) {
		redirect(302, buildRedirectUrl(url, '/login'));
	}

	const id = params.id;
	const bookId = Number(id);
	let book;

	const user = locals.user;
	const dbBooks = DBBooks.fromDB(db, user);
	const revision = await superValidate(url, zod4(revisionSchema));
	if (revision.valid && revision.data.revision) {
		book = await dbBooks
			.getBookHistEdit({ id: bookId, revision: revision.data.revision })
			.executeTakeFirst();
	} else {
		book = await dbBooks.getBookEdit(bookId).executeTakeFirst();
	}

	if (!book) {
		error(404);
	}

	const visibilityStatus = getCurrentVisibilityStatus(book);

	if (visibilityStatus.locked || visibilityStatus.hidden) {
		if (!hasVisibilityPerms(user)) {
			error(403);
		}
	}
	// Let users with edit perms add new releases
	if (!hasEditPerms(user)) {
		error(403, 'Forbidden', { missingPerm: 'edit' });
	}

	const lang = await superValidate(url, zod4(languageSchema));
	if (!lang.valid) {
		error(400);
	}
	const bookTitle = book.titles.find((v) => v.lang === lang.data.lang) || book.titles.at(0);
	const relatedReleaseImages = await DBReleases.fromDB(db).getRelatedReleaseImages({
		bookIds: [bookId],
	});

	const form = await superValidate(
		{
			lang: lang.data.lang || book.lang,
			romaji: bookTitle?.romaji || undefined,
			title: bookTitle?.title || undefined,
			books: [
				{
					id: bookId,
					rtype: 'complete',
					title: book.title,
					romaji: book.romaji,
					lang: book.lang,
				},
			],
		},
		zod4(releaseSchema),
		{
			errors: false,
		},
	);

	return { book, form, relatedReleaseImages };
};
