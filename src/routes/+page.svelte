<script>
	import Frame from '$lib/template/Frame.svelte';
	import Map from '$lib/components/Map.svelte';
	import NewsletterSubscribe from '$lib/components/NewsletterSubscribe.svelte';
	import Avaloch from '$lib/icons/Avaloch.svelte';
	import Icon from '$lib/icons/Icon.svelte';
	import { BOOKING_URL } from '$lib/nav.js';
	import Gallery from './lodge/Gallery.svelte';
	import NoMinimum from './lodge/NoMinimum.svelte';

	let { data } = $props();
	let { mainGallery } = data;

	// 0 at the top of the page, 1 once the frame has scrolled up over the video
	let scrollY = $state(0);
	let spacer = $state();
	let spacerHeight = $state(1);
	const fade = $derived(Math.min(1, Math.max(0, scrollY / spacerHeight)));

	// Once the green fully covers the video there's no point decoding it
	let video = $state();
	const covered = $derived(fade >= 1);
	$effect(() => {
		if (!video) return;
		if (covered) video.pause();
		else video.play().catch(() => {});
	});

	function scrollToContent() {
		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		window.scrollTo({
			top: spacer.getBoundingClientRect().bottom + window.scrollY,
			behavior: reduceMotion ? 'auto' : 'smooth'
		});
	}
</script>

<svelte:window bind:scrollY />

<svelte:head>
	<title>Avaloch • Lenox, Mass.</title>
	<meta
		name="description"
		content="A historic hotel in Lenox, MA, with views of the Berkshires hills and 10-minute walks to Tanglewood or Kripalu. Formerly the Apple Tree Inn."
	/>
	<link rel="canonical" href="https://avalochinn.com/" />
</svelte:head>

{#snippet hero()}
	<div class="backdrop" style:--fade={fade} aria-hidden="true">
		<video bind:this={video} autoplay muted loop playsinline poster="/heropics/poster.jpg">
			<source
				media="(min-width: 1024px)"
				src="https://cdn.avaloch.co/hero_1080p.webm"
				type="video/webm"
			/>
			<source
				media="(min-width: 1024px)"
				src="https://cdn.avaloch.co/hero_1080p.mp4"
				type="video/mp4"
			/>
			<source src="https://cdn.avaloch.co/hero_720p.webm" type="video/webm" />
			<source src="https://cdn.avaloch.co/hero_720p.mp4" type="video/mp4" />
		</video>
		<svg class="noise-svg" xmlns="http://www.w3.org/2000/svg">
			<filter id="noise-filter">
				<feTurbulence
					type="fractalNoise"
					baseFrequency="0.65"
					numOctaves="3"
					stitchTiles="stitch"
				/>
			</filter>
			<rect width="100%" height="100%" filter="url(#noise-filter)" />
		</svg>
		<div class="grain-overlay"></div>
		<div class="blur"></div>
		<div class="green"></div>
	</div>
	<div class="title-card">
		<h1><Avaloch class="title-logo" role="img" aria-label="Avaloch" /></h1>
		<button class="scroll-down" onclick={scrollToContent} aria-label="Scroll to content">
			<Icon icon="ChevronDown" size={30} />
		</button>
	</div>
	<div class="spacer" bind:this={spacer} bind:clientHeight={spacerHeight}></div>
{/snippet}

<Frame {data} {hero}>
	<div class="inner">
		<section class="intro">
			<p class="lede">
				<span class="inalign">Avaloch</span> is the only lodging within walking distance to
				Tanglewood <small>(9 min.)</small>. Perched on a big hill, it has guest rooms, a beautiful
				lawn, a fire pit, and great views.
			</p>
			<div class="cta-row">
				<a class="cta" href={BOOKING_URL}>Book now</a>
				<NoMinimum class="nomin" />
			</div>
		</section>

		<hr />

		<Gallery images={mainGallery} />

		<hr />

		<section>
			<Map />
			<div class="notice">Activity guides</div>
			<p>
				<a href="/activities/tanglewood">Tanglewood</a> •
				<a href="/activities/berkshires">The Berkshires</a>
			</p>
		</section>

		<hr />

		<section class="coming-soon">
			<div>
				<div class="notice">Coming soon</div>
				<p>
					The <span class="inalign">Main House</span> and
					<span class="inalign">Ostrich Room</span> are currently closed for
					<a href="/about/renovations">renovations</a>. Subscribe to our newsletter for updates.
				</p>
				<NewsletterSubscribe />
			</div>
			<img
				src="/reno/hill.jpg"
				alt="Construction underway on the main house"
				style="border: 3px double currentColor"
			/>
		</section>
	</div>
</Frame>

<style>
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: 0;
	}

	.backdrop > * {
		position: absolute;
		inset: 0;
		pointer-events: none;
	}

	.spacer {
		height: 100svh;
	}

	.title-card {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		padding-bottom: 1.5rem;
		color: white;
		pointer-events: none;
	}

	.title-card h1 {
		margin: 0;
	}

	.title-card :global(.title-logo) {
		display: block;
		height: 100px;
		width: auto;
		max-width: 80vw;
	}

	.scroll-down {
		pointer-events: auto;
		background: none;
		border: none;
		color: inherit;
		padding: 0.5rem 1rem;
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

	.backdrop video {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: bottom;
	}

	.noise-svg {
		width: 100%;
		height: 100%;
		opacity: 0.25;
	}

	.grain-overlay {
		background: linear-gradient(to bottom, white 20%, var(--green) 100%);
		filter: contrast(120%) brightness(100%);
		mix-blend-mode: multiply;
	}

	.blur {
		backdrop-filter: blur(16px);
		-webkit-backdrop-filter: blur(16px);
		opacity: min(1, calc(var(--fade) * 2));
	}

	.green {
		background: var(--green);
		opacity: var(--fade);
	}

	section {
		margin: 2rem 0;
	}

	.lede {
		font-size: 1.75rem;
		line-height: 1.3;
		max-width: 32em;
		text-wrap: pretty;
	}

	.lede small {
		font-size: 0.6em;
	}

	.inalign {
		font-family: var(--hed-font);
		font-variation-settings: 'wght' 800;
		text-transform: uppercase;
	}

	.cta-row {
		display: flex;
		align-items: center;
		gap: 2rem;
	}

	.cta-row :global(.nomin) {
		width: 100px;
	}

	.notice {
		border: 3px double currentColor;
		padding: 0.25rem 0.5rem;
		margin-top: 1rem;
		font-family: var(--hed-font);
		font-size: 14px;
		font-variation-settings: 'wght' 700;
		text-transform: uppercase;
		letter-spacing: 2px;
		display: inline-block;
	}

	.coming-soon {
		display: grid;
		grid-template-columns: 3fr 2fr;
		gap: 2rem;
		align-items: start;
	}

	.coming-soon .notice {
		margin-top: 0;
		background: var(--green);
		border-color: var(--green);
		color: white;
	}

	@media (max-width: 1100px) {
		.lede {
			font-size: 1.4rem;
		}
	}

	@media (max-width: 600px) {
		.title-card :global(.title-logo) {
			height: 50px;
		}
		.lede {
			font-size: 1.2rem;
		}
		.cta-row :global(.nomin) {
			width: 80px;
		}
		.coming-soon {
			display: flex;
			flex-direction: column;
		}
	}
</style>
