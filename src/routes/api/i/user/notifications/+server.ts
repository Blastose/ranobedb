import { db } from '#lib/server/db/db.ts';
import { Notifications } from '#lib/server/db/notifications/notifications.ts';
import type { RequestHandler } from './$types';
import { error } from '@sveltejs/kit';

export const GET: RequestHandler = async ({ locals }) => {
	const user = locals.user;

	if (!user) {
		return error(401);
	}

	const notif = new Notifications(db);
	const notificationsQuery = notif.getNotifications(user.id).limit(10);
	const notifications = await notificationsQuery.execute();

	return Response.json(notifications);
};

export const POST: RequestHandler = async ({ locals }) => {
	const user = locals.user;

	if (!user) {
		return error(401);
	}

	await db
		.updateTable('notification')
		.set({
			is_read: true,
		})
		.where('is_read', '=', false)
		.where('notification.user_id', '=', user.id)
		.execute();

	return Response.json({
		success: true,
	});
};
