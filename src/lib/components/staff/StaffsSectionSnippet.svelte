<script lang="ts">
	import type { BookOne } from '#lib/server/db/books/books.ts';
	import NameDisplay from '../display/NameDisplay.svelte';

	interface Props {
		staffs: BookOne['editions'][number]['staff'];
	}

	let { staffs }: Props = $props();
</script>

<div class="flex flex-wrap gap-4">
	{#each staffs as staff}
		<div>
			<a class="link-box round flex flex-col px-4 py-2" href="/staff/{staff.staff_id}">
				<span><NameDisplay obj={staff} /></span>
				<span class="sub-text text-sm capitalize">{staff.role_type}</span>
				<span class="sub-text text-xs">{staff.note}</span>
			</a>
		</div>
	{/each}
</div>
