<script>
	import Frame from '$lib/template/Frame.svelte';
	import Map from '$lib/components/Map.svelte';
	import NewsletterSubscribe from '$lib/components/NewsletterSubscribe.svelte';
	import HR from '$lib/components/HR.svelte';
	import Avaloch from '$lib/icons/Avaloch.svelte';
	import Icon from '$lib/icons/Icon.svelte';
	import Gallery from './lodge/Gallery.svelte';

	let { data } = $props();
	let { mainGallery } = data;

	// 0 at the top of the page, 1 once the frame has scrolled up over the video.
	// Where the browser supports scroll-driven animations the fade runs in CSS
	// on the compositor, in step with the scroll; this JS version is only the
	// fallback, since scroll events lag behind momentum scrolling on mobile.
	let scrollY = $state(0);
	let spacer = $state();
	let spacerHeight = $state(1);
	const fade = $derived(Math.min(1, Math.max(0, scrollY / spacerHeight)));
	let cssFade = $state(false);
	$effect(() => {
		cssFade = CSS.supports('animation-timeline: scroll()');
		if (cssFade) return;
		const onScroll = () => (scrollY = window.scrollY);
		onScroll();
		window.addEventListener('scroll', onScroll, { passive: true });
		return () => window.removeEventListener('scroll', onScroll);
	});

	// Once the green fully covers the video, stop decoding it and take the whole
	// backdrop out of rendering. Otherwise, when a fast scroll outruns painting
	// of the white frame, the browser shows what's behind it: the video.
	let video = $state();
	let covered = $state(false);
	$effect(() => {
		if (!spacer) return;
		const observer = new IntersectionObserver(
			([entry]) => (covered = !entry.isIntersecting),
			// Un-hide a little before the spacer comes back, so scrolling up never
			// reveals an empty green gap where the video should be
			{ rootMargin: '50% 0px 0px 0px' }
		);
		observer.observe(spacer);
		return () => observer.disconnect();
	});
	$effect(() => {
		if (!video) return;
		if (covered) return video.pause();
		// iOS refuses autoplay in Low Power Mode (and would show a play button,
		// hidden in the CSS below); a touch anywhere then counts as permission
		const play = () => {
			video.muted = true;
			video.play().catch(() => {});
		};
		play();
		const events = ['touchend', 'click', 'keydown'];
		const retry = () => video.paused && play();
		for (const e of events) window.addEventListener(e, retry, { passive: true });
		return () => events.forEach((e) => window.removeEventListener(e, retry));
	});

	function scrollToContent() {
		const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		window.scrollTo({
			top: spacer.getBoundingClientRect().bottom + window.scrollY,
			behavior: reduceMotion ? 'auto' : 'smooth'
		});
	}
</script>

<svelte:head>
	<title>Avaloch • Lenox, Mass.</title>
	<meta
		name="description"
		content="A historic hotel in Lenox, MA, with views of the Berkshires hills and 10-minute walks to Tanglewood or Kripalu. Formerly the Apple Tree Inn."
	/>
	<link rel="canonical" href="https://avalochinn.com/" />
</svelte:head>

{#snippet hero()}
	<div class="backdrop" class:covered style:--fade={cssFade ? null : fade} aria-hidden="true">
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
	<div class="title-card" class:covered>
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
				<span class="inalign">Avaloch</span> is the only lodging within walking distance to Tanglewood
				(nine minutes). We’re perched on a big hill with two buildings and a pool spread across twenty
				acres. The Main House has our historic quaint guest rooms and newly renovated common spaces.
				The Lodge has twenty more basic rooms.
			</p>
		</section>

		<Gallery images={mainGallery} />

		<HR />

		<section>
			<Map />
			<div class="notice">Activity guides</div>
			<p>
				<a href="/activities/tanglewood">Tanglewood</a> •
				<a href="/activities/berkshires">The Berkshires</a>
			</p>
		</section>

		<HR />

		<section class="coming-soon">
			<div>
				<div class="notice">Coming soon</div>
				<p>
					We are finishing our <a href="/about/renovations">renovations</a>. The
					<span class="inalign">Main House</span> guest rooms will reopen first, followed by the
					<span class="inalign">Ostrich Room</span>, followed by the new
					<span class="inalign">Café</span>. We don’t know the dates yet.
				</p>
				<p>Subscribe to our newsletter for updates.</p>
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

	.covered {
		visibility: hidden;
	}

	/* feTurbulence paints regardless of visibility */
	.covered .noise-svg {
		display: none;
	}

	.backdrop video::-webkit-media-controls,
	.backdrop video::-webkit-media-controls-start-playback-button {
		display: none !important;
		-webkit-appearance: none;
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

	@supports (animation-timeline: scroll()) {
		.blur,
		.green {
			animation: linear both;
			animation-timeline: scroll(root);
			animation-range: 0 100svh;
		}
		.blur {
			animation-name: fade-in;
			animation-range: 0 50svh;
		}
		.green {
			animation-name: fade-in;
		}
	}

	@keyframes fade-in {
		from {
			opacity: 0;
		}
		to {
			opacity: 1;
		}
	}

	section {
		margin: 2rem 0;
	}

	.lede {
		font-size: 1.75rem;
		line-height: 1.3;
		max-width: 100%;
		text-wrap: pretty;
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
