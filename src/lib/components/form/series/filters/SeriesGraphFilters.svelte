<script lang="ts">
	import { resolve } from '$app/paths';
	import CheckboxField from '#lib/components/form/CheckboxField.svelte';
	import Keyed from '#lib/components/form/Keyed.svelte';
	import MultiSelectField from '#lib/components/form/MultiSelectField.svelte';
	import SubmitButton from '#lib/components/form/SubmitButton.svelte';
	import FiltersWrapper from '#lib/components/form/filters/FiltersWrapper.svelte';
	import { languageNames, releaseFormatArray, seriesBookTypeArray } from '#lib/db/dbConsts.ts';
	import type { Language } from '#lib/server/db/dbTypes.ts';
	import type { GraphPublisher } from '#lib/components/series/release-graph.ts';
	import { getDisplayPrefsContext, getNameDisplay } from '#lib/display/prefs.ts';
	import type { seriesGraphFiltersSchema } from '#lib/server/zod/schema.ts';
	import { superForm, type Infer, type SuperValidated } from 'sveltekit-superforms';

	interface Props {
		filtersForm: SuperValidated<Infer<typeof seriesGraphFiltersSchema>>;
		languages: Language[];
		publishers: GraphPublisher[];
		seriesId: number;
	}

	let { filtersForm, languages, publishers, seriesId }: Props = $props();
	const displayPrefs = getDisplayPrefsContext();

	// svelte-ignore state_referenced_locally
	const sForm = superForm(filtersForm, { dataType: 'json' });
	let publisherOptions = $derived(
		publishers.map((publisher) => ({
			display: getNameDisplay({ obj: publisher, prefs: $displayPrefs.names }),
			value: publisher.id,
		})),
	);
</script>

<form method="get">
	<FiltersWrapper>
		<div class="flex flex-col gap-4">
			<div class="flex w-fit flex-wrap gap-x-4 gap-y-2">
				<Keyed>
					<MultiSelectField
						form={sForm}
						field="lang"
						labelText="Languages"
						noneSelectedText="any"
						allSelectedText="any"
						dropdownOptions={languages.map((lang) => ({
							display: languageNames[lang],
							value: lang,
						}))}
					/>
				</Keyed>
				<Keyed>
					<MultiSelectField
						form={sForm}
						field="bookType"
						labelText="Book types"
						noneSelectedText="any"
						allSelectedText="any"
						dropdownOptions={seriesBookTypeArray.map((type) => ({
							display: type === 'main' ? 'Main books' : 'Sub books',
							value: type,
						}))}
					/>
				</Keyed>
				<Keyed>
					<MultiSelectField
						form={sForm}
						field="format"
						labelText="Formats"
						noneSelectedText="any"
						allSelectedText="any"
						dropdownOptions={releaseFormatArray.map((format) => ({
							display: format,
							value: format,
						}))}
					/>
				</Keyed>
				<Keyed>
					<MultiSelectField
						form={sForm}
						field="publisher"
						labelText="Publishers"
						noneSelectedText="any"
						allSelectedText="any"
						dropdownOptions={publisherOptions}
					/>
				</Keyed>
			</div>

			<div class="flex flex-wrap gap-4">
				<!-- This hidden input is needed for the value to reach the browser url param since browsers omit unchecked checkboxes -->
				<input type="hidden" name="upcoming" value="false" />
				<CheckboxField
					form={sForm}
					field="upcoming"
					label="Include upcoming releases"
					showRequiredSymbolIfRequired={false}
				/>
				<CheckboxField
					form={sForm}
					field="prediction"
					label="Show predicted next releases"
					showRequiredSymbolIfRequired={false}
				/>
			</div>
			<div class="flex w-fit items-center gap-4">
				<SubmitButton text="Filter" delayed={false} submitting={false} />
				<a
					class="tet-btn whitespace-nowrap"
					href={resolve('/series/[id=integer]/graph', { id: String(seriesId) })}>Restore defaults</a
				>
			</div>
		</div>
	</FiltersWrapper>
</form>
