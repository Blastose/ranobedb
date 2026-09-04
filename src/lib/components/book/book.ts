import { PUBLIC_IMAGE_URL } from '$app/env/public';
import { avatarUrlPrefix } from '#lib/db/dbConsts.ts';
import type { Nullish } from '#lib/server/zod/schema.ts';

export function buildImageUrl(filename: Nullish<string>, prefix?: string) {
	if (!filename) {
		return null;
	}

	return `${PUBLIC_IMAGE_URL}${prefix ? `${prefix}/` : ''}${filename}`;
}

export function buildAvatarImageUrl(filename: Nullish<string>) {
	return buildImageUrl(filename, avatarUrlPrefix);
}
