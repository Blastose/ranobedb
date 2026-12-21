import type { Attachment } from 'svelte/attachments';

export function clickOutside(onOutside: () => void): Attachment {
	return (node) => {
		function handleClick(event: MouseEvent) {
			if (event.target instanceof Node && !node.contains(event.target)) {
				onOutside();
			}
		}

		document.addEventListener('click', handleClick, true);
		return () => document.removeEventListener('click', handleClick, true);
	};
}
