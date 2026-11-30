// The timeline and the stack, as one Dragology "draggable": a pure function
// from planner state to SVG. Dragology calls it for the real state and for
// every hypothetical state a drag passes through, and animates between them.
//
// A place is one element (id `item-<place id>`) that lives either in the
// stack, as a card, or on the timeline, as a block. Because it's the same
// element drawn by the same function, dragging between the two is just a
// change of state, and Dragology morphs one into the other.
//
// Things Dragology needs from this file (see node_modules/dragology/docs):
//   - no React `key`s; `id` (a layer) or `dragologyKey` (a slot) instead
//   - anything that comes and goes needs an id or a dragologyKey
//   - an element must keep the same tag, classes and non-numeric attributes
//     in every state, or it can't be blended

import { translate, renderStateReadOnly } from 'dragology';
import { FAMILIES } from './meta.js';
import {
	DAY_START,
	DAY_END,
	placeItem,
	resizeItem,
	autoPlace,
	computeLegs,
	hungryMeals,
	rankPlaces,
	formatTime
} from './schedule.js';

const SWAP = { easing: 'cubic-out', duration: 180 };

/**
 * After adding something: if that was the last thing matching what you'd
 * typed, the filter has done its job, so clear it rather than leave you
 * looking at an empty stack.
 */
export function settle(env, state) {
	if (!state.query || rankPlaces(env, state.plan, state.query).length) return state;
	return { ...state, query: '' };
}
const NIGHT = '#1b2440';
const YOU_STEP = 3; // minutes per sample of the line that's you
const BAR = 1.5; // width of an activity's bar: the same as the line that's you, which it covers
const GLOW = 30; // how far its glow reaches
const DOT = 3; // radius of the dot on a firm edge

/**
 * The week you can plan, Monday first. Each weekday is its next occurrence
 * from today, so on a Wednesday, Monday and Tuesday are next week's: opening
 * hours mostly vary by weekday, and schedules further out aren't reliable.
 */
export function planWeek(today) {
	const [y, m, d] = today.split('-').map(Number);
	const t = new Date(Date.UTC(y, m - 1, d));
	const sinceMonday = (t.getUTCDay() + 6) % 7;
	const days = [];
	for (let i = 0; i < 7; i++) {
		const date = new Date(Date.UTC(y, m - 1, d - sinceMonday + i + (i < sinceMonday ? 7 : 0)));
		days.push({
			date: date.toISOString().slice(0, 10),
			weekday: ['Mon.', 'Tue.', 'Wed.', 'Thu.', 'Fri.', 'Sat.', 'Sun.'][i],
			weekend: i >= 5,
			number: date.getUTCDate()
		});
	}
	return days;
}

/** Where everything goes, for a board of the given size. */
export function makeLayout(width, height) {
	const narrow = width < 560;
	const top = 50;
	const bottom = 14;
	const ppm = (height - top - bottom) / (DAY_END - DAY_START);
	const labelW = narrow ? 34 : 42;
	// The Avaloch line runs down the left edge of the night shading.
	const railX = labelW;
	const colX = railX + 16;
	const gutter = narrow ? 14 : 28;
	const colW = Math.floor((width - colX - gutter - 8) / 2);
	const stackX = colX + colW + gutter;
	const cardW = width - stackX - 8;
	const reach = narrow ? 30 : 64;
	// Distance from the hotel, as an indent: log-scaled, so the difference
	// between 1 and 5 miles shows as much as between 5 and 25.
	const indent = (place) =>
		place.atInn ? 0 : 4 + (reach * Math.log1p(Math.min(place.miles, 40))) / Math.log1p(40);
	return {
		narrow,
		width,
		height,
		top,
		ppm,
		labelW,
		railX,
		colX,
		colW,
		colRight: colX + colW,
		stackX,
		cardW,
		cardGap: 4,
		stackY: 46,
		dayW: Math.min(44, Math.floor((colX + colW - labelW + 6) / 7)),
		// The strip of the board that counts as "on the timeline" for a drop.
		dropLeft: railX - 12,
		dropRight: colX + colW - 14,
		y: (t) => top + (t - DAY_START) * ppm,
		t: (y) => DAY_START + (y - top) / ppm,
		indent,
		// Where a place sits on the timeline: on the Avaloch line if it's at the
		// hotel, otherwise further right the further away it is.
		xOf: (place) => (place.atInn ? railX : colX + indent(place)),
		// Cards in the stack are as tall as they'd be on the timeline (but tall
		// enough to read).
		cardH: (place) => Math.max(17, place.dur * ppm)
	};
}

/** How tall the whole stack of these places is, in px. */
export function stackHeight(L, places) {
	let h = 0;
	for (const place of places) h += L.cardH(place) + L.cardGap;
	return h;
}

/** How far a stack this tall can scroll, in px. */
export function maxScroll(L, height) {
	return Math.max(0, height + 12 - (L.height - L.stackY));
}

function truncate(text, px, fontSize = 14) {
	const max = Math.max(3, Math.floor(px / (fontSize * 0.5)));
	return text.length > max ? text.slice(0, max - 1).trimEnd() + '…' : text;
}

/**
 * @param {object} options
 * @param {Map<string, object>} options.places
 * @param {object} options.L layout, from makeLayout
 * @param {(date: string) => object} options.envFor
 * @param {(id: string|null) => void} options.onHover
 */
export function makeDraggable({ places, L, envFor, onHover, today, scroll = 0 }) {
	const days = planWeek(today);

	// ## Drag behaviours
	//
	// Dragology's built-in `d.vary` would find the start time by numerical
	// search; since the timeline is a straight line we can just read the time
	// off the pointer, which also lets us decide the order, the pushing and the
	// snapping in one place (placeItem).

	/** Dragging an item up and down the timeline, shoving the others. */
	const onTimeline = (d, base, env, pid, dur, fromCard) =>
		d.custom((ctx) => {
			const grabDy = Math.min(ctx.anchorPos.y, dur * L.ppm);
			let lastKey = null;
			let lastDrop = null;
			return (frame) => {
				const { x, y } = frame.pointer;
				const wanted = L.t(y - grabDy);
				const x_ = { id: pid, dur };
				const placed = placeItem(env, base.plan, x_, wanted);
				if (!placed) {
					return {
						preview: () => renderStateReadOnly(ctx, base),
						dropState: base,
						gap: Infinity,
						activePath: 'nowhere'
					};
				}
				const state = { ...base, plan: placed.plan, recent: null };

				// Only hand back a new drop state when it would actually differ, so
				// listeners (the map) aren't told the same thing sixty times a second.
				const snapped = placeItem(env, base.plan, x_, wanted, true) ?? placed;
				const key = snapped.plan.map((p) => `${p.id}@${p.start}`).join(',');
				if (key !== lastKey) {
					lastKey = key;
					lastDrop = settle(env, { ...base, plan: snapped.plan, recent: null });
				}

				const dx = x < L.dropLeft ? L.dropLeft - x : x > L.dropRight ? x - L.dropRight : 0;
				const dy = y < L.top - 40 ? L.top - 40 - y : y > L.height + 40 ? y - L.height - 40 : 0;
				const hungry = hungryMeals(env, placed.plan)
					.map((m) => m.key[0])
					.join('');
				let rendered;
				return {
					preview: () => (rendered ??= renderStateReadOnly(ctx, state)),
					dropState: lastDrop,
					gap: Math.hypot(dx, dy),
					// When the order (or what you're still hungry for) changes, the
					// others hop out of the way rather than teleporting.
					activePath: `slot${placed.index}-${hungry}`,
					activePathTransition: SWAP
				};
			};
		});

	/** Dragging the bottom edge of a block to make it longer or shorter. */
	const onResize = (d, state, env, pid) =>
		d.custom((ctx) => {
			const item = state.plan.find((p) => p.id === pid);
			let lastKey = null;
			let lastDrop = state;
			return (frame) => {
				const wanted = L.t(frame.pointer.y) - item.start;
				const preview = { ...state, plan: resizeItem(env, state.plan, pid, wanted) };
				const snapped = resizeItem(env, state.plan, pid, wanted, true);
				const key = snapped.map((p) => `${p.start}+${p.dur}`).join(',');
				if (key !== lastKey) {
					lastKey = key;
					lastDrop = { ...state, plan: snapped };
				}
				let rendered;
				return {
					preview: () => (rendered ??= renderStateReadOnly(ctx, preview)),
					dropState: lastDrop,
					gap: 0,
					activePath: 'resize'
				};
			};
		});

	// ## Drawing

	/**
	 * One place, as a card (in the stack) or a block (on the timeline): the
	 * same element either way, so one can morph into the other. Its only text
	 * is its name. It's drawn as a thick coloured bar that slots into the
	 * line that's you, with a faint glow of its colour to the right. A firm
	 * edge (a reservation, a showtime) gets a dot. (The glows' gradients are
	 * defined in Planner.jsx.)
	 */
	function drawItem({ place, x, y, w, h, z, off, grip, ...handlers }) {
		const family = FAMILIES[place.family];
		const fontSize = h < 15 ? 10 : h < 22 ? 11.5 : 13.5;
		const nameY = h < 24 ? h / 2 + fontSize * 0.35 : 16;
		return (
			<g
				id={`item-${place.id}`}
				className="pl-item"
				transform={translate(x, y)}
				opacity={off ? 0.4 : 1}
				dragologyZIndex={z}
				onMouseEnter={() => onHover(place.id)}
				onMouseLeave={() => onHover(null)}
				{...handlers}
			>
				<rect className="pl-face" x={-BAR / 2} width={w + BAR / 2} height={h} fill="transparent" />
				<rect
					className="pl-glow"
					x={BAR / 2}
					width={GLOW}
					height={h}
					fill={`url(#pl-glow-${place.family})`}
				/>
				<rect className="pl-bar" x={-BAR / 2} width={BAR} height={h} fill={family.color} />
				{place.firmStart && <circle dragologyKey="firm-start" className="pl-firm" r={DOT} />}
				{place.firmEnd && <circle dragologyKey="firm-end" className="pl-firm" cy={h} r={DOT} />}
				<text
					dragologyKey="name"
					className="pl-name"
					transform={translate(BAR / 2 + 6, nameY)}
					fontSize={fontSize}
				>
					{truncate(place.name, w - BAR - 10, fontSize)}
				</text>
				{grip && (
					<g
						dragologyKey="grip"
						className="pl-grip"
						transform={translate(0, h)}
						dragologyOnDrag={grip}
						onClick={(e) => e.stopPropagation()}
					>
						<rect y={-6} width={w} height={10} fill="transparent" />
					</g>
				)}
			</g>
		);
	}

	const hours = [];
	for (let t = DAY_START; t <= DAY_END; t += 60) hours.push(t);

	return function draggable({ state, d, draggedId, setState }) {
		const env = envFor(state.date);
		const { sun } = env;
		const plan = state.plan;
		const legs = computeLegs(env, plan);
		const hungry = hungryMeals(env, plan);
		const ranked = rankPlaces(env, plan, state.query, state.recent);
		const dragPid = draggedId?.startsWith('item-') ? draggedId.slice(5) : null;
		const dayX = L.labelW - 4;
		const dayIndex = Math.max(
			0,
			days.findIndex((day) => day.date === state.date)
		);
		const nightW = L.colRight - L.labelW + 6;

		const without = (pid) => ({ ...state, plan: plan.filter((p) => p.id !== pid) });
		const dragItem = (pid, dur, fromCard) => () => {
			const base = without(pid);
			return onTimeline(d, base, env, pid, dur, fromCard).whenFar(
				// Off the timeline it's just a card in your hand; let go and it
				// drops back onto the top of the stack.
				d.fixed({ ...base, recent: pid }).withFloating(),
				{ gapIn: 6, gapOut: 36 }
			);
		};

		// ### Timeline blocks

		const blocks = plan.map((item) => {
			const place = env.place(item.id);
			const x = L.xOf(place);
			const window = env.window(item.id);
			const wrong =
				!!window.closed || item.start < window.open || item.start + item.dur > window.close;
			return drawItem({
				place,
				x,
				y: L.y(item.start),
				w: L.colRight - x,
				h: item.dur * L.ppm,
				z: dragPid === item.id ? 9 : 3,
				off: wrong,
				grip:
					place.minDur < place.maxDur && !place.fixed
						? () => onResize(d, state, env, item.id)
						: null,
				dragologyOnDrag: dragItem(item.id, item.dur, false)
			});
		});

		// ### You: where you are all day
		//
		// A thick line that runs down the Avaloch line while you're at the hotel,
		// down the left edge of each place while you're there, and swings across
		// between them for the drive. Time with nothing in particular to do is
		// dashed.

		// The line is drawn from evenly spaced samples (one every few minutes),
		// so that it has the same structure in every state and Dragology can
		// blend it smoothly while things move. Slack is dashed by leaving out
		// every other sample.
		const segs = [];
		let ct = DAY_START;
		let cx = L.railX;
		const add = (t1, x1, firm) => {
			if (t1 > ct) segs.push({ t0: ct, t1, x0: cx, x1, firm });
			ct = Math.max(ct, t1);
			cx = x1;
		};
		plan.forEach((item, i) => {
			const x = L.xOf(env.place(item.id));
			const leg = legs[i];
			if (leg.in) {
				add(leg.in.depart, cx, false);
				add(item.start, x, true);
			} else {
				add(item.start, cx, false);
				cx = x;
			}
			add(item.start + item.dur, x, true);
			if (leg.out) add(leg.out.arrive, L.railX, true);
		});
		add(DAY_END, cx, false);

		let seg = 0;
		const at = (t) => {
			while (seg < segs.length - 1 && segs[seg].t1 <= t) seg++;
			const g = segs[seg];
			if (!g || g.x0 === g.x1) return { x: g ? g.x1 : L.railX, firm: !!g?.firm };
			const u = Math.max(0, Math.min(1, (t - g.t0) / (g.t1 - g.t0)));
			return { x: g.x0 + (g.x1 - g.x0) * u * u * (3 - 2 * u), firm: g.firm };
		};
		const r = (n) => Math.round(n * 10) / 10;
		let firm = '';
		let flex = '';
		let a = { ...at(DAY_START), y: L.y(DAY_START) };
		for (let i = 0, t = DAY_START; t < DAY_END; i++, t += YOU_STEP) {
			const mid = at(t + YOU_STEP / 2);
			const b = { ...at(t + YOU_STEP), y: L.y(t + YOU_STEP) };
			const line = `M${r(a.x)},${r(a.y)}L${r(b.x)},${r(b.y)}`;
			const blank = `M${r(b.x)},${r(b.y)}L${r(b.x)},${r(b.y)}`;
			firm += mid.firm ? line : blank;
			flex += !mid.firm && i % 4 < 2 ? line : blank;
			a = b;
		}

		// ### The stack

		const offset = Math.min(
			scroll,
			maxScroll(
				L,
				stackHeight(
					L,
					ranked.map((c) => env.place(c.id))
				)
			)
		);
		let cardY = L.stackY - offset;
		const cards = ranked.map((c) => {
			const place = env.place(c.id);
			const h = L.cardH(place);
			const y = cardY;
			cardY += h + L.cardGap;
			if ((y + h < L.stackY - 2 || y > L.height) && c.id !== dragPid) return null;
			const indent = L.indent(place);
			return drawItem({
				place,
				x: L.stackX + indent,
				y,
				w: L.cardW - indent,
				h,
				z: dragPid === c.id ? 9 : 1,
				off: !!c.off,
				dragologyOnDrag: dragItem(c.id, place.dur, true),
				onClick: () => {
					const next = autoPlace(env, plan, c.id);
					if (next) setState(settle(env, { ...state, plan: next, recent: null }));
				}
			});
		});
		const stackH = cardY + offset - L.stackY;

		// ### Meals you haven't planned: an empty slot

		const ghosts = hungry
			.filter(
				(meal) =>
					!plan.some(
						(p) => p.start < meal.ideal + meal.dur + 10 && p.start + p.dur > meal.ideal - 10
					)
			)
			.map((meal) => (
				<g
					id={`meal-${meal.key}`}
					className="pl-ghost"
					transform={translate(L.colX + 22, L.y(meal.ideal))}
					dragologyZIndex={0}
					onClick={() => setState({ ...state, query: state.query === meal.key ? '' : meal.key })}
				>
					<rect width={L.colW - 22} height={meal.dur * L.ppm} rx={2} />
				</g>
			));

		// ### When the thing in your hand is open

		let openBand = null;
		if (dragPid) {
			const window = env.window(dragPid);
			const color = FAMILIES[env.place(dragPid).family].color;
			if (!window.closed && (window.open > DAY_START || window.close < DAY_END)) {
				const open = Math.max(window.open, DAY_START);
				const close = Math.min(window.close, DAY_END);
				openBand = (
					<g id="pl-open" dragologyZIndex={-1}>
						<rect
							transform={translate(L.railX - 8, L.y(open))}
							width={L.colRight - L.railX + 14}
							height={(close - open) * L.ppm}
							fill={color}
							opacity={0.09}
							rx={3}
						/>
					</g>
				);
			}
		}

		return (
			<g>
				<defs>
					<linearGradient id="pl-dawn" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0" stopColor={NIGHT} stopOpacity="0.13" />
						<stop offset="1" stopColor={NIGHT} stopOpacity="0" />
					</linearGradient>
					<linearGradient id="pl-dusk" x1="0" y1="0" x2="0" y2="1">
						<stop offset="0" stopColor={NIGHT} stopOpacity="0" />
						<stop offset="1" stopColor={NIGHT} stopOpacity="0.13" />
					</linearGradient>
				</defs>

				{/* Night, either side of the day */}
				<g id="pl-sky" dragologyZIndex={-3}>
					<rect
						transform={translate(L.labelW, L.y(DAY_START))}
						width={nightW}
						height={Math.max(0, (sun.dawn - DAY_START) * L.ppm)}
						fill={NIGHT}
						opacity={0.13}
					/>
					<rect
						transform={translate(L.labelW, L.y(Math.max(sun.dawn, DAY_START)))}
						width={nightW}
						height={Math.max(0, (sun.sunrise - Math.max(sun.dawn, DAY_START)) * L.ppm)}
						fill="url(#pl-dawn)"
					/>
					<rect
						transform={translate(L.labelW, L.y(sun.sunset))}
						width={nightW}
						height={(sun.dusk - sun.sunset) * L.ppm}
						fill="url(#pl-dusk)"
					/>
					<rect
						transform={translate(L.labelW, L.y(sun.dusk))}
						width={nightW}
						height={(DAY_END - sun.dusk) * L.ppm}
						fill={NIGHT}
						opacity={0.13}
					/>
				</g>

				{/* Hours, and the Avaloch line */}
				<g id="pl-grid" dragologyZIndex={-2}>
					{hours.map((t) => (
						<g transform={translate(0, L.y(t))}>
							<line x1={L.labelW} x2={L.colRight + 6} className="pl-hour" />
							<text className="pl-hour-label" transform={translate(L.labelW - 6, 4)}>
								{formatTime(t % 1440)}
							</text>
						</g>
					))}
					<line
						className="pl-rail"
						x1={L.railX}
						x2={L.railX}
						y1={L.y(DAY_START)}
						y2={L.y(DAY_END)}
					/>
				</g>

				{/* Which day: slide the lens along */}
				<g id="pl-days" dragologyZIndex={-1}>
					{days.map((day, i) => (
						<g
							className="pl-day"
							transform={translate(dayX + i * L.dayW, 4)}
							onClick={() => setState({ ...state, date: day.date })}
						>
							<rect width={L.dayW} height={32} fill="transparent" />
							<text
								className="pl-day-letter"
								transform={translate(L.dayW / 2, 12)}
								opacity={day.weekend ? 1 : 0.6}
							>
								{L.dayW < 32 ? day.weekday[0] : day.weekday}
							</text>
							<text className="pl-day-number" transform={translate(L.dayW / 2, 26)}>
								{day.number}
							</text>
						</g>
					))}
				</g>
				<g
					id="pl-lens"
					className="pl-lens"
					transform={translate(dayX + dayIndex * L.dayW, 4)}
					dragologyOnDrag={() => d.between(days.map((day) => ({ ...state, date: day.date })))}
				>
					<rect x={-1} width={L.dayW + 2} height={32} rx={5} />
				</g>

				{openBand}
				{ghosts}
				{blocks}
				<path id="pl-you-flex" className="pl-you pl-you-flex" d={flex} dragologyZIndex={2} />
				<path id="pl-you-firm" className="pl-you" d={firm} dragologyZIndex={2} />
				{cards}

				{/* Cards scrolled up out of the stack disappear under the filter */}
				<rect
					id="pl-stack-cover"
					className="pl-stack-cover"
					transform={translate(L.stackX - 4, -40)}
					width={L.cardW + 12}
					height={L.stackY + 40 - 1}
					dragologyZIndex={5}
				/>
				{offset + (L.height - L.stackY) < stackH + 12 || offset > 0 ? (
					<rect
						id="pl-scrollbar"
						className="pl-scrollbar"
						transform={translate(L.width - 4, L.stackY + (offset / stackH) * (L.height - L.stackY))}
						width={2.5}
						height={Math.min(1, (L.height - L.stackY) / stackH) * (L.height - L.stackY)}
						rx={1.25}
						dragologyZIndex={5}
					/>
				) : null}
			</g>
		);
	};
}
