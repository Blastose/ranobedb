<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { addToast } from '#lib/components/toast/Toaster.svelte';
	import type { displayPrefsSchema } from '#lib/server/zod/schema.ts';
	import { superForm, type Infer, type SuperValidated } from 'sveltekit-superforms';
	import TitlePrefsInput from './TitlePrefsInput.svelte';
	import SelectField from '../SelectField.svelte';
	import SubmitButton from '../SubmitButton.svelte';
	import CheckboxField from '../CheckboxField.svelte';
	import ReadingListBadge from '#lib/components/book/ReadingListBadge.svelte';

	interface Props {
		displayPrefsForm: SuperValidated<Infer<typeof displayPrefsSchema>>;
	}

	let { displayPrefsForm }: Props = $props();

	// svelte-ignore state_referenced_locally
	const sForm = superForm(displayPrefsForm, {
		dataType: 'json',
		onUpdated({ form }) {
			addToast({
				data: {
					title: form.message?.text || 'An unknown error has occurred.',
					type: form.message?.type ?? 'error',
				},
			});
		},
		invalidateAll: 'force',
		taintedMessage: true,
	});
	const { form, enhance, delayed, submitting, message } = sForm;
</script>

<form
	method="post"
	action="?/displayprefs"
	class="flex flex-col gap-4"
	{@attach fromAction(enhance)}
>
	<div>
		<TitlePrefsInput form={sForm} />
	</div>

	<div>
		<h3 class="text-lg font-bold">Staff and publisher names</h3>
		<SelectField
			form={sForm}
			dropdownOptions={[
				{ display: 'Romaji (e.g. Kawahara Reki, Dengeki Bunko)', value: 'romaji' },
				{ display: 'Native (e.g. 川原礫, 電撃文庫)', value: 'native' },
			]}
			field="names"
			label="Display name"
			selectedValue={$form.names}
			resetPadding={true}
			showRequiredSymbolIfRequired={false}
			fit={true}
		/>
	</div>
	<div>
		<h3 class="text-lg font-bold">Book descriptions</h3>
		<p class="text-sm">
			If a book does not have an English description, it will display the Japanese description if it
			has one.
		</p>

		<SelectField
			form={sForm}
			dropdownOptions={[
				{ display: 'English', value: 'en' },
				{ display: 'Japanese', value: 'ja' },
			]}
			field="descriptions"
			label="Descriptions"
			selectedValue={$form.descriptions}
			resetPadding={true}
			showRequiredSymbolIfRequired={false}
			fit={true}
		/>
	</div>

	<div>
		<h3 class="text-lg font-bold">Reading status label badge</h3>
		<p class="text-sm">
			Choose whether to display the reading status and the icon or the icon only (also affects
			display for scores).
		</p>

		<div class="w-fit">
			<CheckboxField
				form={sForm}
				field={'label_badge_display'}
				label="Display reading status label and icon"
				showRequiredSymbolIfRequired={false}
			/>
		</div>

		<div class="flex items-center gap-2">
			<span>Preview: </span>
			<ReadingListBadge
				badge="Reading"
				displayOverride={$form.label_badge_display ? 'full' : 'compact'}
			/>
		</div>
	</div>

	<div>
		<h3 class="text-lg font-bold">NSFW images</h3>
		<p class="text-sm">
			When disabled, NSFW images will be blurred by default. You can click to reveal them on the
			book detail page.
		</p>

		<div class="w-fit">
			<CheckboxField
				form={sForm}
				field={'show_nsfw'}
				label="Show NSFW images by default"
				showRequiredSymbolIfRequired={false}
			/>
		</div>
	</div>

	<SubmitButton delayed={$delayed} submitting={$submitting} text={'Save preferences'} />
</form>
