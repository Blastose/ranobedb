<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import type { seriesSchema } from '#lib/server/zod/schema.ts';
	import { superForm, type Infer, type SuperValidated } from 'sveltekit-superforms';
	import TextField from '../TextField.svelte';
	import SubmitButton from '#lib/components/form/SubmitButton.svelte';
	import Hr from '#lib/components/layout/Hr.svelte';
	import { addToast } from '#lib/components/toast/Toaster.svelte';
	import VisibilityInputs from '../all/VisibilityInputs.svelte';
	import { hasVisibilityPerms } from '#lib/db/permissions.ts';
	import type { User } from '#lib/server/lucia/lucia.ts';
	import type { SeriesEdit } from '#lib/server/db/series/series.ts';
	import TitlesInput from '../book/TitlesInput.svelte';
	import SeriesBookInput from './SeriesBookInput.svelte';
	import SeriesRelInput from './SeriesRelInput.svelte';
	import SelectField from '../SelectField.svelte';
	import { seriesStatusArray } from '#lib/db/dbConsts.ts';
	import TitleDisplay from '#lib/components/display/TitleDisplay.svelte';
	import TextareaFieldMarkdown from '../TextareaFieldMarkdown.svelte';
	import TextFieldLink from '../TextFieldLink.svelte';
	import LinkInput from '../LinkInput.svelte';
	import ReleaseDateInput from '../release/ReleaseDateInput.svelte';
	import {
		aniDbLink,
		anilistLink,
		bookwalkerSeriesLink,
		malLink,
		wikidataLink,
	} from '#lib/components/db-links/db-ext-links.ts';
	import SeriesTagInput from './SeriesTagInput.svelte';

	interface Props {
		series: SeriesEdit | undefined;
		seriesForm: SuperValidated<Infer<typeof seriesSchema>>;
		type: 'add' | 'edit';
		user: User | null;
		actionUrl?: string | undefined;
	}

	let { series, seriesForm, type, user, actionUrl = undefined }: Props = $props();

	// svelte-ignore state_referenced_locally
	const sForm = superForm(seriesForm, {
		dataType: 'json',
		onUpdated({ form: f }) {
			if (!f.valid) {
				addToast({ data: { title: f.message?.text || 'Error in form!', type: 'error' } });
			}
		},
		taintedMessage: true,
	});
	const { form, enhance, delayed, submitting } = sForm;

	let submitButtonText = $derived(type === 'add' ? 'Submit' : 'Submit edit');
	let endDateInputVersion = $state(0);

	function copyStartDate() {
		$form.end_date = $form.start_date;
		// ReleaseDateInput initializes its dropdowns when mounted,
		// so this is needed to force the end date component to re-render
		endDateInputVersion += 1;
	}
</script>

<!-- <SuperDebug data={$form} /> -->

<form method="post" class="flex flex-col gap-4" action={actionUrl} {@attach fromAction(enhance)}>
	{#if series && type === 'edit'}
		<h1 class="text-xl font-bold">Editing <TitleDisplay obj={series} /></h1>
	{:else}
		<h1 class="text-xl font-bold">Add series</h1>
	{/if}

	{#if user && hasVisibilityPerms(user)}
		<VisibilityInputs form={sForm} />
	{/if}

	<TitlesInput form={sForm} field="titles" />

	<TextField
		form={sForm}
		type="textarea"
		field="aliases"
		label="Aliases"
		showRequiredSymbolIfRequired={false}
		placeholder="Aliases separated by new lines"
		textareaRows={3}
	/>

	<TextareaFieldMarkdown
		form={sForm}
		field="description"
		label="Note"
		textareaRows={4}
		placeholder="Note"
		labelId="description"
	/>

	<SelectField
		form={sForm}
		field="publication_status"
		dropdownOptions={seriesStatusArray.map((item) => ({
			display: item,
			value: item,
		}))}
		selectedValue={seriesForm.data.publication_status}
		label="Publication status"
		resetPadding={true}
		showRequiredSymbolIfRequired={false}
		fit={true}
		onChange={(v) => {
			if ($form.end_date === 99999999 && (v === 'completed' || v === 'cancelled')) {
				$form.end_date = series?.books.at(-1)?.c_release_date || 99999999;
				$form = $form;
			} else if (v === 'ongoing' || v === 'stalled' || v === 'unknown' || v === 'hiatus') {
				$form.end_date = 99999999;
				$form = $form;
			}
		}}
	/>

	<div class="flex flex-wrap gap-x-4">
		<ReleaseDateInput form={sForm} field="start_date" label="Start date" />
		<div class="flex flex-wrap items-end gap-2">
			{#key `${$form.publication_status}:${endDateInputVersion}`}
				<ReleaseDateInput form={sForm} field="end_date" label="End date" />
			{/key}
			{#if $form.start_date !== 99999999 && $form.books.length <= 2 && $form.end_date !== $form.start_date && ($form.publication_status === 'completed' || $form.publication_status === 'cancelled')}
				<button type="button" class="sub-btn" onclick={copyStartDate}>Copy start date</button>
			{/if}
		</div>
	</div>

	<div class="max-w-md">
		<LinkInput form={sForm} field="website" label="Website" resetPadding={true} placeholder="" />
	</div>

	<div class="max-w-md">
		<LinkInput
			form={sForm}
			field="web_novel"
			label="Web novel"
			resetPadding={true}
			placeholder="Syosetu, Kakuyomu, Alphapolis, or Pixiv links"
		/>
	</div>

	<TextFieldLink
		form={sForm}
		type="number"
		field="mal_id"
		label="MyAnimeList id"
		resetPadding={true}
		linkBeforeAfter={malLink}
	/>

	<TextFieldLink
		form={sForm}
		type="number"
		field="anilist_id"
		label="Anilist id"
		resetPadding={true}
		linkBeforeAfter={anilistLink}
	/>

	<TextFieldLink
		form={sForm}
		type="number"
		field="bookwalker_id"
		label="BookWalker id"
		resetPadding={true}
		linkBeforeAfter={bookwalkerSeriesLink}
	/>

	<TextFieldLink
		form={sForm}
		type="number"
		field="wikidata_id"
		label="Wikidata id"
		resetPadding={true}
		linkBeforeAfter={wikidataLink}
	/>

	<TextFieldLink
		form={sForm}
		type="number"
		field="anidb_id"
		label="AniDB id"
		resetPadding={true}
		linkBeforeAfter={aniDbLink}
	/>

	<Hr />

	<SeriesTagInput form={sForm} />

	<SeriesBookInput form={sForm} />
	<SeriesRelInput form={sForm} seriesId={series?.id} />

	<TextareaFieldMarkdown
		form={sForm}
		field="comment"
		label="Edit summary"
		textareaRows={4}
		placeholder="Summarize the changes you have made"
		labelId="edit-summary"
	/>

	<SubmitButton delayed={$delayed} submitting={$submitting} text={submitButtonText} />
</form>
