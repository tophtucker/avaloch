<script>
	import Avaloch from '$lib/icons/Avaloch.svelte';
	import Icon from '$lib/icons/Icon.svelte';

	/**
	 * covered: hides everything once the page has scrolled over the splash.
	 * fade: 0 → 1 scroll progress, only for browsers without scroll-driven
	 *   animations; pass null where CSS drives the fade.
	 * onscrolldown: called by the chevron button.
	 */
	let { covered = false, fade = null, onscrolldown } = $props();
</script>

{#snippet ornament(position)}
	<svg class="ornament {position}" aria-hidden="true">
		<circle r="28%" cx="50%" cy="50%" stroke="currentColor" fill="none" stroke-width="1.5"
		></circle>
	</svg>
{/snippet}

<div class="splash splash-frame" class:covered style:--fade={fade} aria-hidden="true">
	{@render ornament('top-left')}
	<div class="band-h band-top"></div>
	{@render ornament('top-right')}
	<div class="band-v band-left"></div>
	<div class="band-v band-right"></div>
	{@render ornament('bottom-left')}
	<div class="band-bottom band-bottom-left"></div>
	<div class="band-bottom band-bottom-right"></div>
	{@render ornament('bottom-right')}
</div>
<div class="splash title-card" class:covered>
	<h1><Avaloch class="title-logo" role="img" aria-label="Avaloch" /></h1>
	<button class="scroll-down" onclick={onscrolldown} aria-label="Scroll to content">
		<Icon icon="ChevronDown" size={30} />
	</button>
</div>

<style>
	.covered {
		visibility: hidden;
	}

	/* A frame around the viewport. The bottom band runs through the vertical 
	   middle of the logo: the logo spans rows 3–5, and row 4 (the band) sits 
	   exactly at its center.

	   The frame and the title card are separate layers on the same grid, so the
	   frame can blend with the video while the logo stays solid. (A fixed element
	   is its own stacking context, so a blend mode on lines inside the title
	   card would only blend with the card itself.) Every track is sized without
	   reference to content, so the two grids line up exactly. */
	.splash {
		--band: 10px;
		--line: 2px;
		/* Space between the chevron and the bottom of the window */
		--inset: 0.75rem;
		/* Horizontal clearance between the bottom band and the letters */
		--logo-gap: 12px;
		--logo-height: 100px;
		--half-logo: calc(var(--logo-height) / 2 - var(--band) / 2);
		--chevron-row: 38px;
		/* The bottom band's distance from the window is set by the logo and
		   chevron below it; the top matches it, and so do the sides until the
		   window gets narrow enough that they'd crowd the logo */
		--frame-inset: calc(var(--inset) + var(--chevron-row) + var(--half-logo));
		--side-inset: min(var(--frame-inset), 8vw);
		--logo-width: min(
			calc(var(--logo-height) * 500 / 120),
			calc(100vw - 2 * var(--side-inset) - 2 * var(--logo-gap) - 2 * var(--band))
		);
		/* One unit of the logo's 500×120 viewBox, in px. Width-based, so it stays
		   right when a narrow window squeezes the logo below its full height. */
		--unit: calc(var(--logo-width) / 500);
		/* Distance from the band's midline to the center of each of its lines */
		--line-offset: calc((var(--band) - var(--line)) / 2);
		position: fixed;
		inset: 0;
		z-index: 1;
		display: grid;
		grid-template-columns:
			var(--band) minmax(0, 1fr) var(--logo-width) minmax(0, 1fr)
			var(--band);
		grid-template-rows:
			var(--band) 1fr var(--half-logo) var(--band) var(--half-logo)
			var(--chevron-row);
		padding: var(--frame-inset) var(--side-inset) var(--inset);
		color: white;
		pointer-events: none;
	}

	/* White lines lighten whatever's behind them, so they shimmer with the
	   video and grain. They fade out on scroll in step with the blur. */
	.splash-frame {
		--frame-opacity: 1;
		mix-blend-mode: overlay;
		opacity: calc(var(--frame-opacity) * (1 - min(1, var(--fade, 0) * 2)));
	}
	.band-h {
		border-top: var(--line) solid currentColor;
		border-bottom: var(--line) solid currentColor;
	}
	.band-v {
		border-left: var(--line) solid currentColor;
		border-right: var(--line) solid currentColor;
	}

	/* The A's left edge and the H's right edge both slant like "/", so each
	   line of the bottom band stops at its own distance from the logo's box:
	   --edge is how far in from the box the letter's edge sits at the logo's
	   midline, and --slant how much further in or out it is at each line. */
	.band-bottom {
		position: relative;
	}
	.band-bottom::before,
	.band-bottom::after {
		content: '';
		position: absolute;
		height: var(--line);
		background: currentColor;
	}
	.band-bottom::before {
		top: 0;
	}
	.band-bottom::after {
		bottom: 0;
	}
	.band-bottom-left {
		--edge: calc(16.4 * var(--unit));
		--slant: calc(0.4 * var(--line-offset));
	}
	.band-bottom-left::before,
	.band-bottom-left::after {
		left: 0;
	}
	.band-bottom-left::before {
		right: calc(var(--logo-gap) - var(--edge) - var(--slant));
	}
	.band-bottom-left::after {
		right: calc(var(--logo-gap) - var(--edge) + var(--slant));
	}
	.band-bottom-right {
		--edge: calc(6 * var(--unit));
		--slant: calc(0.25 * var(--line-offset));
	}
	.band-bottom-right::before,
	.band-bottom-right::after {
		right: 0;
	}
	.band-bottom-right::before {
		left: calc(var(--logo-gap) - var(--edge) + var(--slant));
	}
	.band-bottom-right::after {
		left: calc(var(--logo-gap) - var(--edge) - var(--slant));
	}

	.ornament {
		display: block;
		box-sizing: border-box;
		width: var(--band);
		height: var(--band);
		border: var(--line) solid currentColor;
	}

	.top-left {
		grid-area: 1 / 1;
	}
	.band-top {
		grid-area: 1 / 2 / 2 / 5;
	}
	.top-right {
		grid-area: 1 / 5;
	}
	.band-left {
		grid-area: 2 / 1 / 4 / 2;
	}
	.band-right {
		grid-area: 2 / 5 / 4 / 6;
	}
	.bottom-left {
		grid-area: 4 / 1;
	}
	.band-bottom-left {
		grid-area: 4 / 2;
	}
	.band-bottom-right {
		grid-area: 4 / 4;
	}
	.bottom-right {
		grid-area: 4 / 5;
	}

	.title-card h1 {
		grid-area: 3 / 3 / 6 / 4;
		margin: 0;
	}

	.title-card :global(.title-logo) {
		display: block;
		height: var(--logo-height);
		width: var(--logo-width);
	}

	.scroll-down {
		grid-area: 6 / 1 / 7 / -1;
		justify-self: center;
		display: flex;
		align-items: center;
		pointer-events: auto;
		background: none;
		border: none;
		color: inherit;
		padding: 0.25rem 1rem;
		cursor: pointer;
		transition: transform 0.2s;
		opacity: 0.3;
	}

	.scroll-down:hover {
		background: none;
		color: inherit;
		transform: translateY(3px);
		border: none;
		opacity: 1;
	}

	@supports (animation-timeline: scroll()) {
		.splash-frame {
			animation: frame-fade-out linear both;
			animation-timeline: scroll(root);
			animation-range: 0 50svh;
		}
	}

	@keyframes frame-fade-out {
		from {
			opacity: var(--frame-opacity);
		}
		to {
			opacity: 0;
		}
	}

	@media (max-width: 600px) {
		.splash {
			--inset: 0.5rem;
			--logo-gap: 4px;
			--logo-height: 50px;
		}
	}
</style>
