<script lang="ts">
	import { fromAction } from 'svelte/attachments';
	import { Dialog } from 'bits-ui';
	import Icon from '#lib/components/icon/Icon.svelte';
	import { fade, fly } from 'svelte/transition';
	import type { userListSeriesSchema } from '#lib/server/zod/schema.ts';
	import type { Infer, SuperValidated } from 'sveltekit-superforms';
	import { superForm, formFieldProxy } from 'sveltekit-superforms';
	import SubmitButton from '#lib/components/form/SubmitButton.svelte';
	import { tick } from 'svelte';
	import { addToast } from '#lib/components/toast/Toaster.svelte';
	import {
		defaultUserListLabelsArray,
		languageNames,
		languagesArray,
		releaseFormatArray,
	} from '#lib/db/dbConsts.ts';
	import TitleDisplay from '#lib/components/display/TitleDisplay.svelte';
	import type { Series } from '#lib/server/db/series/series.ts';
	import MultiSelectField from '#lib/components/form/MultiSelectField.svelte';
	import Keyed from '#lib/components/form/Keyed.svelte';
	import SelectField from '#lib/components/form/SelectField.svelte';
	import TextField from '#lib/components/form/TextField.svelte';
	import CheckboxField from '#lib/components/form/CheckboxField.svelte';
	import LabelIcon from '#lib/components/icon/LabelIcon.svelte';
	import { defaultUserListLabelsCssClass } from '#lib/utils/colors.ts';
	import type { ReadingStatus } from '#lib/server/db/dbTypes.ts';
	import { applyReadingStatusToForm } from '#lib/utils/autoFillDates.ts';
	import { getBehaviorSettingsContext } from '#lib/display/prefs.ts';

	interface Props {
		series: Series;
		userListSeriesForm: SuperValidated<Infer<typeof userListSeriesSchema>>;
		allCustLabels: { id: number; label: string }[];
	}

	let { series, userListSeriesForm, allCustLabels }: Props = $props();

	let open = $state(false);
	let openNested = $state(false);

	const readingStatuses = defaultUserListLabelsArray.map((v) => {
		return { display: v, value: v };
	});

	// svelte-ignore state_referenced_locally
	const sForm = superForm(userListSeriesForm, {
		dataType: 'json',
		onUpdated: async ({ form }) => {
			if (!form.valid) return;

			openNested = false;
			await tick();
			open = false;

			addToast({
				data: {
					title: form.message?.text ?? 'Success',
					type: 'success',
				},
			});
		},
		taintedMessage: null,
		invalidateAll: 'force',
	});

	const { form, enhance, delayed, submitting } = sForm;

	const behaviorSettings = getBehaviorSettingsContext();

	const startedField = formFieldProxy(sForm, 'started');
	const finishedField = formFieldProxy(sForm, 'finished');

	if ($form.type === 'add') {
		applyReadingStatusToForm(
			startedField,
			finishedField,
			$form.readingStatus,
			false,
			$behaviorSettings,
		);
	}

	let prevStatus = $form.readingStatus;
	function handleStatusChange(newStatus: ReadingStatus) {
		if (newStatus === prevStatus) return;
		prevStatus = newStatus;

		applyReadingStatusToForm(
			startedField,
			finishedField,
			newStatus,
			$form.type === 'update',
			$behaviorSettings,
		);
	}

	let modalTitle = $derived(
		$form.type === 'add' ? 'Add series to reading list' : 'Update series in reading list',
	);
	let modalSubmitText = $derived($form.type === 'add' ? 'Add to reading list' : 'Update');
</script>

<Dialog.Root bind:open>
	<div class="flex justify-center sm:justify-normal">
		<Dialog.Trigger
			type="button"
			class="primary-btn flex w-full max-w-xs items-center gap-1 {defaultUserListLabelsCssClass(
				$form.labels.at(0)?.label,
			)}"
			><LabelIcon label={$form.labels.at(0)?.label} />{$form.labels.at(0)?.label ??
				'Add to reading list'}</Dialog.Trigger
		>
	</div>

	<Dialog.Portal>
		<Dialog.Overlay forceMount>
			{#snippet child({ props, open: overlayOpen })}
				{#if overlayOpen}
					<div {...props} class="modal-bg" transition:fade={{ duration: 150 }}></div>
				{/if}
			{/snippet}
		</Dialog.Overlay>
		<div class="modal-content">
			<Dialog.Content forceMount>
				{#snippet child({ props, open: contentOpen })}
					{#if contentOpen}
						<div {...props} class="modal-content-inner" transition:fly={{ duration: 250, y: 8 }}>
							<div class="flex flex-col gap-2">
								<div class="flex flex-col">
									<Dialog.Title class="font-medium">{modalTitle}</Dialog.Title>
									<h3 class="text-xl font-bold"><TitleDisplay obj={series} /></h3>
								</div>

								<Dialog.Root bind:open={openNested}>
									<form
										action="/api/i/user/series/{series.id}"
										method="post"
										class="flex flex-col gap-4"
										{@attach fromAction(enhance)}
									>
										<div class="flex flex-wrap gap-x-4 gap-y-2">
											<SelectField
												form={sForm}
												field="readingStatus"
												label="Reading status"
												dropdownOptions={readingStatuses}
												showRequiredSymbolIfRequired={false}
												selectedValue={$form.readingStatus}
												resetPadding={true}
												fit={true}
												onChange={handleStatusChange}
											/>

											<div class="series-modal-volumes-read">
												<TextField
													form={sForm}
													field="volumes_read"
													label="Volumes read"
													type="number"
													resetPadding={true}
												/>
											</div>

											<TextField
												form={sForm}
												type="number"
												field="score"
												label="Score"
												placeholder=""
												resetPadding={true}
											/>
										</div>

										<div class="grid grid-cols-1 gap-x-2 sm:grid-cols-2 sm:gap-x-4">
											<div class="flex flex-col gap-1">
												<TextField
													form={sForm}
													type="date"
													field="started"
													label="Started"
													resetPadding={true}
												/>
												<TextField
													form={sForm}
													type="date"
													field="finished"
													label="Finished"
													resetPadding={true}
												/>
											</div>
											<div>
												<TextField
													form={sForm}
													type="textarea"
													field="notes"
													label="Notes"
													textareaRows={2}
												/>
												<div class="max-w-sm">
													<MultiSelectField
														form={sForm}
														field="selectedCustLabels"
														noneSelectedText="none"
														allSelectedText={undefined}
														labelText="Custom labels"
														dropdownOptions={allCustLabels.map((v) => ({
															display: v.label,
															value: v.id,
														}))}
													/>
												</div>
											</div>
										</div>

										<div>
											<CheckboxField
												form={sForm}
												field="show_upcoming"
												label="Show upcoming releases"
											/>

											{#if $form.show_upcoming}
												<CheckboxField
													form={sForm}
													field="notify_book"
													label="Also notify me when a new release is added"
												/>
												<CheckboxField
													form={sForm}
													field="notify_when_released"
													label="Also notify me when a release has been released"
												/>

												<p>When:</p>
												<div class="flex flex-wrap gap-x-2">
													<div class="max-w-fit">
														<Keyed>
															<MultiSelectField
																form={sForm}
																field="langs"
																noneSelectedText="any"
																allSelectedText="any"
																labelText="Release language is one of"
																dropdownOptions={languagesArray.map((v) => ({
																	display: languageNames[v],
																	value: v,
																}))}
															/>
														</Keyed>
													</div>
													<div class="max-w-fit">
														<Keyed>
															<MultiSelectField
																form={sForm}
																field="formats"
																noneSelectedText="any"
																allSelectedText="any"
																labelText="Release format is one of"
																dropdownOptions={releaseFormatArray.map((v) => ({
																	display: v,
																	value: v,
																}))}
															/>
														</Keyed>
													</div>
												</div>
											{/if}
										</div>

										<div class="flex flex-col justify-end gap-2 sm:flex-row">
											<SubmitButton
												value={$form.type}
												text={modalSubmitText}
												delayed={$delayed && !openNested}
												submitting={$submitting && !openNested}
											/>
											{#if $form.type === 'update'}
												<Dialog.Trigger
													disabled={$submitting}
													type="button"
													class="btn btn-pad whitespace-nowrap">Remove from list</Dialog.Trigger
												>
											{/if}
										</div>
									</form>

									<Dialog.Portal>
										<Dialog.Overlay forceMount>
											{#snippet child({ props, open: overlayOpenNested })}
												{#if overlayOpenNested}
													<div
														{...props}
														class="modal-bg"
														transition:fade={{ duration: 150 }}
													></div>
												{/if}
											{/snippet}
										</Dialog.Overlay>
										<div class="modal-content">
											<Dialog.Content forceMount>
												{#snippet child({ props, open: contentOpenNested })}
													{#if contentOpenNested}
														<div
															{...props}
															class="modal-content-inner confirm-modal"
															transition:fly={{ duration: 250, y: 8 }}
														>
															<Dialog.Title class="text-lg font-medium">Warning</Dialog.Title>
															<Dialog.Description>
																Are you sure you want to remove this series from your list?
																<span class="text-sm"
																	>Removing this series will also remove any associated books and
																	releases you have added to your list.</span
																>
															</Dialog.Description>

															<form
																action="/api/i/user/series/{series.id}"
																method="post"
																{@attach fromAction(enhance)}
																class="mt-6 flex justify-end gap-2"
															>
																<Dialog.Close type="button" class="btn btn-pad">Cancel</Dialog.Close
																>
																<button
																	onclick={() => {
																		$form.type = 'delete';
																	}}
																	type="submit"
																	class="primary-btn"
																>
																	Delete
																</button>
															</form>

															<Dialog.Close aria-label="close" class="close-btn btn">
																<Icon name="close" />
															</Dialog.Close>
														</div>
													{/if}
												{/snippet}
											</Dialog.Content>
										</div>
									</Dialog.Portal>
								</Dialog.Root>
							</div>

							<Dialog.Close aria-label="close" class="close-btn btn">
								<Icon name="close" />
							</Dialog.Close>
						</div>
					{/if}
				{/snippet}
			</Dialog.Content>
		</div>
	</Dialog.Portal>
</Dialog.Root>

<style>
	.modal-content-inner.confirm-modal {
		max-width: 512px;
	}

	.series-modal-volumes-read :global(input) {
		max-width: 72px;
	}
</style>
