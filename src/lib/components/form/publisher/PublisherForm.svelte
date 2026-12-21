<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import type { publisherSchema } from '#lib/server/zod/schema.ts';
	import SuperDebug, { superForm, type Infer, type SuperValidated } from 'sveltekit-superforms';
	import TextField from '../TextField.svelte';
	import SubmitButton from '#lib/components/form/SubmitButton.svelte';
	import Hr from '#lib/components/layout/Hr.svelte';
	import { addToast } from '#lib/components/toast/Toaster.svelte';
	import VisibilityInputs from '../all/VisibilityInputs.svelte';
	import { hasVisibilityPerms } from '#lib/db/permissions.ts';
	import type { User } from '#lib/server/lucia/lucia.ts';
	import type { PublisherEdit } from '#lib/server/db/publishers/publishers.ts';
	import PublisherRelInput from './PublisherRelInput.svelte';
	import NameDisplay from '#lib/components/display/NameDisplay.svelte';
	import TextareaFieldMarkdown from '../TextareaFieldMarkdown.svelte';
	import TextFieldLink from '../TextFieldLink.svelte';
	import LinkInput from '../LinkInput.svelte';
	import SelectField from '../SelectField.svelte';
	import { languageNames, languagesArray } from '#lib/db/dbConsts.ts';
	import { twitterLink, wikidataLink } from '#lib/components/db-links/db-ext-links.ts';

	interface Props {
		publisher: PublisherEdit | undefined;
		publisherForm: SuperValidated<Infer<typeof publisherSchema>>;
		type: 'add' | 'edit';
		user: User | null;
		actionUrl?: string | undefined;
	}

	let { publisher, publisherForm, type, user, actionUrl = undefined }: Props = $props();

	// svelte-ignore state_referenced_locally
	const sForm = superForm(publisherForm, {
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
</script>

<!-- <SuperDebug data={$form} /> -->

<form method="post" class="flex flex-col gap-4" action={actionUrl} {@attach fromAction(enhance)}>
	{#if publisher && type === 'edit'}
		<h1 class="text-xl font-bold">
			Editing <NameDisplay obj={publisher} fallback={'publisher'} />
		</h1>
	{:else}
		<h1 class="text-xl font-bold">Add publisher</h1>
	{/if}

	{#if user && hasVisibilityPerms(user)}
		<VisibilityInputs form={sForm} />
	{/if}

	<TextField form={sForm} type="text" field="name" label="Name" placeholder="Name" />
	<TextField
		form={sForm}
		type="text"
		field="romaji"
		label="Romanization"
		placeholder="Romanization"
	/>

	<TextField
		form={sForm}
		type="textarea"
		field="aliases"
		label="Aliases"
		showRequiredSymbolIfRequired={false}
		placeholder="Aliases separated by new lines"
		textareaRows={3}
	/>

	<SelectField
		form={sForm}
		field="lang"
		dropdownOptions={languagesArray.map((item) => ({
			display: languageNames[item],
			value: item,
		}))}
		selectedValue={$form.lang}
		label="Primary language"
		showRequiredSymbolIfRequired={false}
		resetPadding={true}
		fit={true}
	/>

	<section>
		<h2 class="text-lg font-bold">Links</h2>
		<div class="flex flex-col gap-2">
			<div class="max-w-md">
				<LinkInput form={sForm} field="website" label="Website" resetPadding={true} />
			</div>
			<div class="max-w-md">
				<LinkInput form={sForm} field="bookwalker" label="BookWalker" resetPadding={true} />
			</div>
			<TextFieldLink
				form={sForm}
				type="number"
				field="wikidata_id"
				label="Wikidata"
				resetPadding={true}
				linkBeforeAfter={wikidataLink}
			/>
			<TextFieldLink
				form={sForm}
				type="text"
				field="twitter_id"
				label="Twitter"
				resetPadding={true}
				linkBeforeAfter={twitterLink}
			/>
		</div>
	</section>

	<TextareaFieldMarkdown
		form={sForm}
		field="description"
		label="Biography"
		textareaRows={4}
		placeholder="Biography"
		labelId="biography-md"
	/>

	<PublisherRelInput form={sForm} />

	<Hr />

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
