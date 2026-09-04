<script lang="ts">
	import type { publishersFiltersObjSchema } from '#lib/server/zod/schema.ts';
	import { superForm, type Infer, type SuperValidated } from 'sveltekit-superforms';
	import { languageNames, languagesArray, publishersSortArray } from '#lib/db/dbConsts.ts';
	import Keyed from '../../Keyed.svelte';
	import SelectField from '../../SelectField.svelte';
	import MultiSelectField from '../../MultiSelectField.svelte';
	import FiltersWrapper from '#lib/components/form/filters/FiltersWrapper.svelte';

	interface Props {
		filtersForm: SuperValidated<Infer<typeof publishersFiltersObjSchema>>;
	}

	let { filtersForm }: Props = $props();

	// svelte-ignore state_referenced_locally
	const sForm = superForm(filtersForm, { dataType: 'json' });
</script>

<FiltersWrapper>
	<div class="flex flex-col gap-4">
		<div class="flex w-fit flex-wrap gap-x-4 gap-y-2">
			<Keyed>
				<MultiSelectField
					form={sForm}
					field="lang"
					noneSelectedText="any"
					allSelectedText="any"
					labelText="Publisher language"
					dropdownOptions={languagesArray.map((v) => ({ display: languageNames[v], value: v }))}
				/>
			</Keyed>

			<SelectField
				form={sForm}
				field="sort"
				dropdownOptions={publishersSortArray.map((v) => ({ display: v, value: v }))}
				selectedValue={filtersForm.data.sort}
				label="Sort by"
				resetPadding={true}
				showRequiredSymbolIfRequired={false}
				fit={true}
			/>
		</div>
	</div>
</FiltersWrapper>
