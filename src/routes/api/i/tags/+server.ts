import type { RequestHandler } from '@sveltejs/kit';
import { db } from '#lib/server/db/db.ts';
import { superValidate } from 'sveltekit-superforms';
import { searchTagNameSchema } from '#lib/server/zod/schema.ts';
import { zod4 } from 'sveltekit-superforms/adapters';
import { addCharacterBetweenString } from '#lib/db/match.ts';

async function getTagByName(name: string, all: boolean) {
	return await db
		.selectFrom('tag')
		.$if(!all, (qb) => qb.where('tag.ttype', '!=', 'genre'))
		.where('tag.name', 'ilike', name)
		.select(['tag.id', 'tag.name', 'tag.ttype'])
		.limit(16)
		.execute();
}
export type ApiTag = Awaited<ReturnType<typeof getTagByName>>;

export const GET: RequestHandler = async ({ url }) => {
	const form = await superValidate(url.searchParams, zod4(searchTagNameSchema));
	if (!form.valid) {
		return Response.json([]);
	}

	let name = form.data.name;
	if (name !== '') name = addCharacterBetweenString(name, '%');

	const s = await getTagByName(name, Boolean(form.data.all));
	return Response.json(s);
};
