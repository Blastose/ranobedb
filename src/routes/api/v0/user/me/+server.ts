import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';

export const GET: RequestHandler = async ({ locals }) => {
	if (!locals.user) {
		error(401, 'unauthorized');
	}
	return Response.json(locals.user);
};
