<script>
	import Lightbox from '$lib/lightbox/Lightbox.svelte';
	import Header from '$lib/template/Header.svelte';
	import Footer from '$lib/template/Footer.svelte';
	import Urgent from '$lib/template/Urgent.svelte';
	import Nav from './Nav.svelte';
	import { setContext } from 'svelte';

	let { children, data, hero } = $props();

	let lightbox = $state({ src: null });
	setContext('lightbox', lightbox);

	let mobileNav = $state(false);
	const toggleNav = () => {
		mobileNav = !mobileNav;
	};
	function onResize() {
		if (window.matchMedia('(min-width: 801px)').matches) {
			mobileNav = false;
		}
	}
</script>

{#snippet circle()}
	<svg style="display: block; width: 20px; height: 20px; border: 1px solid black;">
		<circle r="3.5" cx="9" cy="9" stroke="black" fill="none"></circle>
	</svg>
{/snippet}

<svelte:window on:resize={onResize} />

<div class:top-strip={hero}>
	<Urgent bulletins={data.bulletins} />
</div>

{@render hero?.()}

<main class:over-hero={hero}>
	<Nav {toggleNav} {mobileNav} {data} />

	<div class="frame">
		{#if hero}<div class="underlay"></div>{/if}
		{@render circle()}
		<div class="top bottom"></div>
		{@render circle()}

		<div class="left right bottom"></div>
		<div class="bottom"></div>
		<div class="left right bottom"></div>

		<div class="left right mobile-no-border"></div>
		<div class="content">
			<Header {toggleNav} />
			<div class="page">{@render children()}</div>
			<Footer />
		</div>
		<div class="left right mobile-no-border"></div>

		<div class="left right top"></div>
		<div class="top"></div>
		<div class="left right top"></div>

		{@render circle()}
		<div class="top bottom"></div>
		{@render circle()}
	</div>
</main>

<Lightbox />

<style>
	main {
		display: flex;
		justify-content: center;
		padding: 2rem;
		gap: 2rem;
		background: var(--green);
		color: white;
	}
	main.over-hero {
		position: relative;
		z-index: 2;
		background: none;
	}
	.top-strip {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		z-index: 1;
	}
	.page {
		position: relative;
	}

	.top {
		border-top: 1px solid var(--black);
	}
	.bottom {
		border-bottom: 1px solid var(--black);
	}
	.left {
		border-left: 1px solid var(--black);
	}
	.right {
		border-right: 1px solid var(--black);
	}
	.frame {
		min-height: 100vh;
		display: grid;
		grid-template-columns: 20px 1fr 20px;
		grid-template-rows: 20px 3px 1fr 3px 20px;
		max-width: 1200px;
		width: 100%;
		background: white;
		color: var(--black);
		box-shadow: 0 0 32px rgba(0, 0, 0, 0.35);
	}
	.over-hero .frame {
		position: relative;
		z-index: 0;
	}
	/* The frame scrolls over a fixed hero, and during a fast scroll its tiles
	   can reach the screen before they're painted, showing the hero through.
	   An empty solid-color box on its own compositor layer needs no painting
	   (the compositor just fills it), so there's always white behind the frame. */
	.underlay {
		position: absolute;
		inset: 0;
		z-index: -1;
		background: white;
		will-change: transform;
	}

	@media (max-width: 1000px) {
		main {
			padding: 1rem;
		}
	}

	@media (max-width: 800px) {
		main {
			padding: 0;
		}
		.mobile-no-border {
			border: none;
		}
	}
</style>
