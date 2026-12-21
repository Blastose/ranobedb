<script lang="ts" module>
	type Rec = Record<string, unknown>;
</script>

<script lang="ts" generics="T extends Rec">
	import MarkdownToHtml from '../markdown/MarkdownToHtml.svelte';
	import { formFieldProxy, type SuperForm, type FormPathLeaves } from 'sveltekit-superforms';

	interface Props {
		form: SuperForm<T, App.Superforms.Message>;
		field: FormPathLeaves<T>;
		label?: string;
		placeholder?: string;
		showRequiredSymbolIfRequired?: boolean;
		textareaRows?: number;
		textareaCols?: number;
		resetPadding?: boolean;
		disabled?: boolean;
		labelId: string;
	}

	let {
		form,
		field,
		label = '',
		placeholder = '',
		showRequiredSymbolIfRequired = true,
		textareaRows = 10,
		textareaCols = 30,
		resetPadding = false,
		disabled = false,
		labelId,
		...rest
	}: Props = $props();

	// svelte-ignore state_referenced_locally
	const { value, errors, constraints } = formFieldProxy(form, field);
	let view: 'edit' | 'preview' = $state('edit');
</script>

<div class="flex flex-col">
	<div class="flex items-center justify-between">
		<label for={labelId}>
			<span class="dark:text-[var(--text-dark)]">{label || String(field)}</span>
			{#if $constraints?.required && showRequiredSymbolIfRequired}
				<span class="error-text-color">*</span>
			{/if}
		</label>
		<div class="flex text-sm">
			<button
				type="button"
				class={['view-button', { active: view === 'edit' }]}
				onclick={() => {
					view = 'edit';
				}}>Markdown</button
			>
			<button
				type="button"
				class={['view-button', { active: view === 'preview' }]}
				onclick={() => {
					view = 'preview';
				}}>Preview</button
			>
		</div>
	</div>
	{#if view === 'edit'}
		<textarea
			id={labelId}
			name={field}
			{placeholder}
			cols={textareaCols}
			rows={textareaRows}
			{disabled}
			class={['input', { 'reset-padding': resetPadding, error: $errors }]}
			aria-invalid={$errors ? 'true' : undefined}
			bind:value={$value}
			{...$constraints}
			{...rest}></textarea>
	{:else}
		<div class="markdown-output">
			<MarkdownToHtml markdown={$value?.toString() || 'Nothing to preview'} type="full" />
		</div>
	{/if}
	<p
		class={[
			'flex justify-end pt-1 text-sm',
			{ 'error-text-color': $value?.length >= ($constraints?.maxlength ?? Infinity) },
		]}
	>
		{$value?.trim()?.length || 0} / {$constraints?.maxlength} characters
	</p>
	{#if $errors}
		<span class="error-text-color">{$errors}</span>
	{/if}
</div>

<style>
	.markdown-output {
		border-width: 1px;
		border-color: var(--primary-400);
		padding: 0.5rem;
		border-radius: 0.375rem 0 0.375rem 0.375rem;
	}

	:global(.dark) .markdown-output {
		border-color: var(--primary-700);
	}

	.view-button {
		border-radius: 0.5rem 0.5rem 0 0;
		padding: 0.375rem 0.75rem;
		transition-duration: 150ms;
	}

	.view-button:hover:not(.active) {
		background-color: rgb(202, 202, 214);
	}

	:global(.dark) .view-button:hover:not(.active) {
		background-color: rgb(74, 74, 78);
	}

	.view-button.active {
		color: white;
		background-color: var(--primary-500);
	}
</style>
