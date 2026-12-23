<script lang="ts">
	import type { Language } from '#lib/server/db/dbTypes.ts';
	import type { Nullish } from '#lib/server/zod/schema.ts';
	import TitleDisplay from '../display/TitleDisplay.svelte';
	import Cover from '../image/Cover.svelte';

	const titleSizes = {
		default: 'text-sm sm:text-base',
		xs: 'text-xs',
		sm: 'text-sm',
		base: 'text-base',
	} as const;

	interface Props {
		book: {
			title: string;
			title_orig?: string | null;
			romaji?: string | null;
			romaji_orig?: string | null;
			lang?: Language;
			id: number;
			image: Nullish<{
				width: number;
				height: number;
				filename: string;
				nsfw: boolean;
			}>;
		};
		urlPrefix: string;
		titleSize?: keyof typeof titleSizes;
		reserveTwoTitleLines?: boolean;
		blurTop?: boolean;
		children?: import('svelte').Snippet;
	}

	let {
		book,
		urlPrefix,
		titleSize = 'default',
		reserveTwoTitleLines = false,
		blurTop = false,
		children,
	}: Props = $props();
</script>

<a href="{urlPrefix}{book.id}" class="flex flex-col gap-1">
	<Cover image={book.image} {blurTop} useDefaultCoverAspectRatio={true}>
		{@render children?.()}
	</Cover>
	<p class={['line-clamp-2', titleSizes[titleSize], reserveTwoTitleLines && 'min-h-[2lh]']}>
		<TitleDisplay
			obj={{
				lang: book.lang ?? 'en',
				romaji: book.romaji ?? null,
				romaji_orig: book.romaji_orig ?? null,
				title: book.title,
				title_orig: book.title_orig ?? '',
			}}
			fallback={book.title}
		/>
	</p>
</a>
