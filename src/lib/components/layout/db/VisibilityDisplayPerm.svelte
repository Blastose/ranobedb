<script lang="ts" module>
	type Rec = { hidden: boolean; locked: boolean };
</script>

<script lang="ts" generics="T extends Rec">
	import { hasVisibilityPerms } from '#lib/db/permissions.ts';
	import type { User } from '#lib/server/lucia/lucia.ts';

	interface Props {
		item: T;
		user: User | null;
	}

	let { item, user }: Props = $props();
</script>

{#if hasVisibilityPerms(user) && (item.locked || item.hidden)}
	<div class="mt-2 flex flex-col">
		{#if hasVisibilityPerms(user)}
			{#if item.locked}
				<p>
					This item is currently <span class="error-text-color">locked</span>
				</p>
			{/if}
			{#if item.hidden}
				<p>
					This item is currently <span class="error-text-color">hidden</span>
				</p>
			{/if}
		{/if}
	</div>
{/if}
