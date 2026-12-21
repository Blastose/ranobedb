<script lang="ts">
	import { publisherRelTypeArray } from '#lib/db/dbConsts.ts';
	import type { publisherSchema } from '#lib/server/zod/schema.ts';
	import { type SuperForm, arrayProxy, type Infer } from 'sveltekit-superforms';
	import ComboboxInput from '../ComboboxInput.svelte';
	import type { ApiPublisher } from '../../../../routes/api/i/publisher/+server';
	import NameDisplay from '#lib/components/display/NameDisplay.svelte';

	interface Props {
		form: SuperForm<Infer<typeof publisherSchema>, App.Superforms.Message>;
	}

	let { form }: Props = $props();

	// svelte-ignore state_referenced_locally
	const { values, errors, valueErrors } = arrayProxy(form, 'child_publishers');
	function handleRemovePublisher(index: number) {
		$values.splice(index, 1);
		$values = $values;
	}

	function handleAddPublisher(publisher: ApiPublisher[number]) {
		$values.push({
			name: publisher.name,
			id: publisher.id,
			romaji: publisher.romaji,
			relation_type: 'imprint',
		});
		$values = $values;
	}

	async function search(inputValue: string) {
		const res = await fetch(`/api/i/publisher?name=${encodeURIComponent(inputValue)}`);
		const json = await res.json();
		return json;
	}
</script>

<section class="flex flex-col gap-2">
	<h2 class="text-lg font-bold">Publisher Relations</h2>
	<div class="flex flex-wrap gap-6">
		{#each $values as publisher, i}
			<div class="flex flex-col flex-wrap gap-2">
				<a class="link w-fit" target="_blank" rel="noreferrer" href="/publisher/{publisher.id}"
					><span class="text-sm">#{publisher.id}:</span> <NameDisplay obj={publisher} /></a
				>
				<label class="flex items-center gap-2"
					><span>Relation type: </span>
					<select
						name="publisher-role"
						class="input reset-padding"
						bind:value={$values[i].relation_type}
					>
						{#each publisherRelTypeArray as rel_type (rel_type)}
							<option value={rel_type} selected={rel_type === $values[i].relation_type}
								>{rel_type}</option
							>
						{/each}
					</select>
				</label>
				<button
					onclick={() => {
						handleRemovePublisher(i);
					}}
					type="button"
					class="sub-btn w-fit">Remove</button
				>
			</div>
		{/each}
		<ComboboxInput
			handleAdd={handleAddPublisher}
			{search}
			title="Add publisher"
			selectedItems={$values}
			filterDuplicateIds={true}
		/>
	</div>
	{#if $errors}
		<p class="error-text-color">{$errors}</p>
	{/if}
</section>
