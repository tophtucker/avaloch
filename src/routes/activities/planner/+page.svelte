<script>
	// The day planner itself is a React island (src/lib/planner), because the
	// drag-and-drop library it's built on is React-only. This page just loads
	// the data and gives it somewhere to live. It sits outside the (main)
	// layout group so that it can have the whole window.
	import { onMount } from 'svelte';

	let { data } = $props();
	let root;

	onMount(() => {
		let unmount;
		let gone = false;
		import('$lib/planner/mount.jsx').then(({ mount }) => {
			if (!gone) unmount = mount(root, data);
		});
		return () => {
			gone = true;
			unmount?.();
		};
	});
</script>

<svelte:head>
	<title>Plan a day in the Berkshires • Avaloch • Lenox, Mass.</title>
	<meta
		name="description"
		content="Drag hikes, lunches, museums and movies into a day in the Berkshires, and see how it all fits together."
	/>
</svelte:head>

<div class="root" bind:this={root}></div>

<style>
	.root {
		height: 100dvh;
		min-height: 600px;
		overflow: hidden;
		background: #fff;
	}

	@media (max-width: 900px) {
		.root {
			height: max(110vh, 820px);
		}
	}
</style>
