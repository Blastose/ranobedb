<script lang="ts" module>
	type Rec = Record<string, unknown>;
</script>

<script lang="ts" generics="T extends Rec">
	import {
		type SuperForm,
		type Infer,
		formFieldProxy,
		type FormPathLeaves,
		numberProxy,
	} from 'sveltekit-superforms';
	import { DateNumber } from './releaseDate';

	interface Props {
		form: SuperForm<T, App.Superforms.Message>;
		field: FormPathLeaves<T>;
		label: string;
	}

	let { form, field, label }: Props = $props();

	// svelte-ignore state_referenced_locally
	const { value, errors, constraints } = formFieldProxy(form, field);
	// svelte-ignore state_referenced_locally
	const proxy = numberProxy(form, field);

	const years = ['TBA', ...Array.from({ length: 81 }, (_, index) => 2030 - index)] as const;
	const months = [
		'-month-',
		'Jan.',
		'Feb.',
		'Mar.',
		'Apr.',
		'May',
		'Jun.',
		'Jul.',
		'Aug.',
		'Sep.',
		'Oct.',
		'Nov.',
		'Dec.',
	] as const;
	const days = ['-day-', ...Array.from({ length: 31 }, (_, index) => index + 1)] as const;

	function resetMonthOptions() {
		const monthOptions = selectContainer?.querySelectorAll<HTMLOptionElement>('.month-option');
		if (!monthOptions) return;
		for (const item of monthOptions) {
			if (item.value === '0') {
				item.selected = true;
				break;
			}
		}
	}
	function resetDayOptions() {
		const dayOptions = selectContainer?.querySelectorAll<HTMLOptionElement>('.day-option');
		if (!dayOptions) return;
		for (const item of dayOptions) {
			if (item.value === '-day-') {
				item.selected = true;
				break;
			}
		}
	}

	const initalDate = new DateNumber(Number($proxy));
	let hideMonth = $state(initalDate.getYear() === 9999);
	let hideDay = $state(initalDate.getYear() === 9999 || initalDate.getMonth() === 99);
	function handleYearChange(e: Event & { currentTarget: EventTarget & HTMLSelectElement }) {
		const inputValue = e.currentTarget.value;
		if (inputValue === 'TBA') {
			const newDateNumber = new DateNumber(Number($value));
			newDateNumber.setYear(9999);
			newDateNumber.setMonth(99);
			newDateNumber.setDay(99);
			proxy.set(newDateNumber.date.toString());
			hideMonth = true;
			hideDay = true;
			resetMonthOptions();
			resetDayOptions();
		} else {
			proxy.set(new DateNumber(Number($proxy)).setYear(Number(inputValue)).toString());
			hideMonth = false;
			hideDay = hideDay ?? false;
		}
	}
	function handleMonthChange(e: Event & { currentTarget: EventTarget & HTMLSelectElement }) {
		const inputValue = e.currentTarget.value;
		if (inputValue === '0') {
			const newDateNumber = new DateNumber(Number($proxy));
			newDateNumber.setMonth(99);
			newDateNumber.setDay(99);
			proxy.set(newDateNumber.date.toString());
			hideDay = true;
			resetDayOptions();
		} else {
			proxy.set(new DateNumber(Number($proxy)).setMonth(Number(inputValue)).toString());
			hideDay = false;
		}
	}
	function handleDayChange(e: Event & { currentTarget: EventTarget & HTMLSelectElement }) {
		const inputValue = e.currentTarget.value;
		if (inputValue === '-day-') {
			const newDateNumber = new DateNumber(Number($proxy));
			newDateNumber.setDay(99);
			proxy.set(newDateNumber.date.toString());
		} else {
			proxy.set(new DateNumber(Number($proxy)).setDay(Number(inputValue)).toString());
		}
	}

	let selectContainer: HTMLDivElement | undefined = $state();
</script>

<div class="flex flex-col gap-1">
	<label class="flex flex-col gap-1">
		<span>{label}</span>
		<div class="flex gap-2" bind:this={selectContainer}>
			<select onchange={handleYearChange} class="input reset-padding" name="" id="">
				{#each years as year (year)}
					<option
						value={year}
						selected={year === initalDate.getYear() ||
							(year === 'TBA' && initalDate.getYear() === 9999)}>{year}</option
					>
				{/each}
			</select>
			{#if !hideMonth}
				<select onchange={handleMonthChange} class="input reset-padding" name="" id="">
					{#each months as month, index (month)}
						<option
							class="month-option"
							value={index}
							selected={index === initalDate.getMonth() ||
								(index === 0 && initalDate.getMonth() === 99)}
							>{#if index === 0}{month}{:else}{index} ({month}){/if}</option
						>
					{/each}
				</select>
			{/if}
			{#if !hideDay}
				<select onchange={handleDayChange} class="input reset-padding" name="" id="">
					{#each days as day, index (day)}
						{const currentDateNumber = $derived(new DateNumber(Number($proxy)))}
						{const maxNumberOfDays = $derived(
							new Date(currentDateNumber.getYear(), currentDateNumber.getMonth(), 0).getDate(),
						)}
						{#if index - 1 < maxNumberOfDays}
							<option
								class="day-option"
								value={day}
								selected={day === initalDate.getDay() ||
									(day === '-day-' && initalDate.getDay() == 99)}>{day}</option
							>
						{/if}
					{/each}
				</select>
			{/if}
		</div>
	</label>
	{#if $errors}
		<p class="error-text-color">{$errors}</p>
	{/if}
</div>

<style>
	select {
		width: fit-content;
	}
</style>
