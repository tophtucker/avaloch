// The planner's rules, with no rendering in them: how long it takes to get
// between places, how a day's items push each other around, which meals are
// covered, and which places to suggest next.
//
// Times are minutes after local midnight. A plan is an array of
// { id, start, dur } sorted by start; `id` is a place id.

import { distanceMiles } from '../places/index.js';
import { windowFor, sunFor, INN_ID } from './meta.js';

export const DAY_START = 6 * 60;
export const DAY_END = 24 * 60;
export const GRID = 5;

// Long enough at the hotel to be worth driving back for.
const REST_AT_INN = 45;

const ceilTo = (n, g = GRID) => Math.ceil(n / g - 1e-9) * g;
const floorTo = (n, g = GRID) => Math.floor(n / g + 1e-9) * g;
const roundTo = (n, g = GRID) => Math.round(n / g) * g;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export const MEALS = [
	{ key: 'breakfast', from: 7 * 60, to: 10 * 60 + 30, ideal: 8 * 60 + 30, dur: 45 },
	{ key: 'lunch', from: 11 * 60 + 30, to: 14 * 60 + 30, ideal: 12 * 60 + 30, dur: 60 },
	{ key: 'dinner', from: 17 * 60 + 30, to: 21 * 60, ideal: 19 * 60, dur: 90 }
];

/**
 * Everything that depends on the date but not on the plan.
 * @param {Map<string, object>} places from buildPlaces()
 * @param {string} date ISO date
 */
export function makeEnv(places, date) {
	const sun = sunFor(date);
	const windows = new Map();
	const travelCache = new Map();
	const inn = { coords: null, atInn: true };

	const env = {
		places,
		date,
		sun,
		place: (id) => places.get(id),
		/** {open, close} or {closed: reason} */
		window(id) {
			let w = windows.get(id);
			if (!w) windows.set(id, (w = windowFor(places.get(id), date, sun)));
			return w;
		},
		/**
		 * Estimated travel between two places (or INN_ID). Straight-line
		 * distance, stretched for winding roads; on foot if it's close.
		 * @returns {{min: number, miles: number, mode: 'none'|'walk'|'drive'}}
		 */
		travel(a, b) {
			if (a === b) return NONE;
			const key = a < b ? `${a}|${b}` : `${b}|${a}`;
			let t = travelCache.get(key);
			if (t) return t;
			const pa = a === INN_ID ? inn : places.get(a);
			const pb = b === INN_ID ? inn : places.get(b);
			if (pa.atInn && pb.atInn) t = NONE;
			else {
				const crow = pa.atInn
					? pb.miles
					: pb.atInn
						? pa.miles
						: distanceMiles(pa.coords, pb.coords);
				const miles = crow * 1.3;
				t =
					miles < 0.4
						? { min: Math.max(1, Math.round((miles / 3) * 60)), miles, mode: 'walk' }
						: { min: Math.round((miles / 36) * 60 + 3), miles, mode: 'drive' };
			}
			travelCache.set(key, t);
			return t;
		}
	};
	return env;
}

const NONE = { min: 0, miles: 0, mode: 'none' };

// The window an item must stay inside. An item that's already somewhere its
// place isn't open (say the date changed under it) is treated as immovable
// rather than making the whole day unsolvable.
function effectiveWindow(env, item) {
	const w = env.window(item.id);
	if (w.closed || item.start < w.open || item.start + item.dur > w.close) {
		return { open: item.start, close: item.start + item.dur };
	}
	return w;
}

/**
 * Put `x` ({id, dur}) into the day at (as near as possible to) `wanted`,
 * pushing the others out of the way. The others spring back to where they
 * were in `others` when x moves off, because nothing here mutates them.
 *
 * x goes before or after each other item according to where its middle is
 * relative to theirs, like any sortable list.
 *
 * How the others give way depends on which of their edges are firm (see
 * `shove`); something firm in the way stops x short.
 *
 * @param {boolean} snap round everything to the 5-minute grid (for drops)
 * @returns {{plan: object[], index: number, start: number} | null} null when
 *   it can't fit anywhere (closed today, or the day is full)
 */
export function placeItem(env, others, x, wanted, snap = false) {
	const wx = env.window(x.id);
	if (wx.closed || wx.close - wx.open < x.dur) return null;

	const n = others.length;
	const centre = wanted + x.dur / 2;
	let k0 = others.findIndex((o) => o.start + o.dur / 2 > centre);
	if (k0 < 0) k0 = n;

	// Try the natural slot first, then its neighbours, nearest first.
	for (let step = 0; step <= n; step++) {
		for (const k of step === 0 ? [k0] : [k0 - step, k0 + step]) {
			if (k < 0 || k > n) continue;
			const result = placeAt(env, others, x, wx, wanted, k, snap);
			if (result) return result;
		}
	}
	return null;
}

const shortest = (env, o) => Math.min(env.place(o.id).minDur, o.dur);

function placeAt(env, others, x, wx, wanted, k, snap) {
	const n = others.length;

	// How early could the items before x be done, squeezed as hard as their
	// firm edges allow?
	let prev = INN_ID;
	let earliest = DAY_START;
	for (let j = 0; j < k; j++) {
		const o = others[j];
		const p = env.place(o.id);
		const w = effectiveWindow(env, o);
		const s = p.firmStart ? o.start : Math.max(w.open, earliest + env.travel(prev, o.id).min);
		if (p.firmStart && s < earliest + env.travel(prev, o.id).min) return null;
		const e = p.firmEnd ? o.start + o.dur : Math.min(o.start + o.dur, s + shortest(env, o));
		if (e - s < shortest(env, o) - 1e-6 && p.firmEnd) return null;
		earliest = Math.max(e, s + shortest(env, o));
		prev = o.id;
	}
	const lo = ceilTo(Math.max(wx.open, earliest + env.travel(prev, x.id).min));

	// How late could the items after x start?
	let next = INN_ID;
	let latest = DAY_END;
	for (let j = n - 1; j >= k; j--) {
		const o = others[j];
		const p = env.place(o.id);
		const w = effectiveWindow(env, o);
		const e = p.firmEnd ? o.start + o.dur : Math.min(w.close, latest - env.travel(o.id, next).min);
		if (p.firmEnd && e > latest - env.travel(o.id, next).min) return null;
		const s = p.firmStart ? o.start : Math.max(o.start, e - shortest(env, o));
		latest = Math.min(s, e - shortest(env, o));
		next = o.id;
	}
	const hi = floorTo(Math.min(wx.close, latest - env.travel(x.id, next).min) - x.dur);
	if (lo > hi) return null;

	const start = clamp(snap ? roundTo(wanted) : wanted, lo, hi);
	const plan = shove(env, others, k, x, start, snap);
	return plan && { plan, index: k, start };
}

/**
 * The others, pushed out of the way of x, which sits at index k from `start`.
 *
 * Something after x that's pushed later first gives up the beginning of its
 * time, if its start isn't firm, down to its shortest; then moves later
 * whole, if its end isn't firm either. Something before x does the mirror
 * image. A firm edge in the way means x can't go there (null).
 */
function shove(env, others, k, x, start, snap) {
	const n = others.length;
	const plan = new Array(n + 1);
	plan[k] = { id: x.id, start, dur: x.dur };

	let limit = start;
	let after = x.id;
	for (let j = k - 1; j >= 0; j--) {
		const o = others[j];
		const p = env.place(o.id);
		let s = o.start;
		let e = o.start + o.dur;
		const r = limit - env.travel(o.id, after).min;
		if (e > r + 1e-6) {
			if (p.firmEnd) return null;
			e = snap ? floorTo(r) : r;
			if (e - s < shortest(env, o)) {
				if (p.firmStart) return null;
				s = e - shortest(env, o);
				if (s < effectiveWindow(env, o).open) return null;
			}
		}
		plan[j] = s === o.start && e === o.start + o.dur ? o : { ...o, start: s, dur: e - s };
		limit = s;
		after = o.id;
	}

	limit = start + x.dur;
	let before = x.id;
	for (let j = k; j < n; j++) {
		const o = others[j];
		const p = env.place(o.id);
		let s = o.start;
		let e = o.start + o.dur;
		const r = limit + env.travel(before, o.id).min;
		if (s < r - 1e-6) {
			if (p.firmStart) return null;
			s = snap ? ceilTo(r) : r;
			if (e - s < shortest(env, o)) {
				if (p.firmEnd) return null;
				e = s + shortest(env, o);
				if (e > effectiveWindow(env, o).close) return null;
			}
		}
		plan[j + 1] = s === o.start && e === o.start + o.dur ? o : { ...o, start: s, dur: e - s };
		limit = e;
		before = o.id;
	}
	return plan;
}

/**
 * Stretch or shrink an item from its end, pushing later items (which give
 * way as in `shove`).
 * @returns {object[]} the new plan
 */
export function resizeItem(env, plan, id, wantedDur, snap = false) {
	const i = plan.findIndex((p) => p.id === id);
	const item = plan[i];
	const place = env.place(id);
	const w = effectiveWindow(env, item);
	const others = plan.filter((_, j) => j !== i);
	const top = Math.min(place.maxDur, w.close - item.start);
	let dur = clamp(snap ? roundTo(wantedDur) : wantedDur, Math.min(place.minDur, item.dur), top);
	for (; dur >= Math.min(place.minDur, item.dur); dur -= snap ? GRID : 1) {
		const out = shove(env, others, i, { id, dur }, item.start, snap);
		if (out) return out.map((p, j) => (j === i ? { ...item, dur } : p));
	}
	return plan;
}

/**
 * The trips a plan implies. Each item gets the trip that brings you to it
 * (`in`) and, when you go back to the hotel afterwards, the trip home (`out`).
 * Between two stops you go straight from one to the other unless there's
 * enough of a gap to go back and put your feet up.
 *
 * @returns {Array<{in: object|null, out: object|null}>} parallel to `plan`;
 *   each trip is {from, to, depart, arrive, min, mode, miles}
 */
export function computeLegs(env, plan) {
	const legs = plan.map(() => ({ in: null, out: null }));
	const trip = (from, to, depart, t) => ({ from, to, depart, arrive: depart + t.min, ...t });

	for (let i = 0; i < plan.length; i++) {
		const b = plan[i];
		const pb = env.place(b.id);
		const a = plan[i - 1];
		const pa = a && env.place(a.id);

		if (!a) {
			if (!pb.atInn) {
				const t = env.travel(INN_ID, b.id);
				legs[i].in = trip(INN_ID, b.id, b.start - t.min, t);
			}
		} else if (pa.atInn && pb.atInn) {
			// already home
		} else if (pb.atInn) {
			const t = env.travel(a.id, INN_ID);
			legs[i - 1].out = trip(a.id, INN_ID, a.start + a.dur, t);
		} else if (pa.atInn) {
			const t = env.travel(INN_ID, b.id);
			legs[i].in = trip(INN_ID, b.id, b.start - t.min, t);
		} else {
			const gap = b.start - (a.start + a.dur);
			const home = env.travel(a.id, INN_ID);
			const back = env.travel(INN_ID, b.id);
			if (gap >= home.min + back.min + REST_AT_INN) {
				legs[i - 1].out = trip(a.id, INN_ID, a.start + a.dur, home);
				legs[i].in = trip(INN_ID, b.id, b.start - back.min, back);
			} else {
				const t = env.travel(a.id, b.id);
				legs[i].in = trip(a.id, b.id, b.start - t.min, t);
			}
		}
	}

	const last = plan[plan.length - 1];
	if (last && !env.place(last.id).atInn) {
		const t = env.travel(last.id, INN_ID);
		legs[plan.length - 1].out = trip(last.id, INN_ID, last.start + last.dur, t);
	}
	return legs;
}

export function totalTravel(env, plan) {
	let min = 0;
	for (const leg of computeLegs(env, plan)) min += (leg.in?.min ?? 0) + (leg.out?.min ?? 0);
	return min;
}

/** Which meals does this plan already take care of? */
export function coveredMeals(env, plan) {
	const covered = new Set();
	for (const item of plan) {
		const place = env.place(item.id);
		if (!place.meals.length) continue;
		for (const meal of MEALS) {
			const overlap =
				Math.min(item.start + item.dur, meal.to + 30) - Math.max(item.start, meal.from - 30);
			if (overlap >= 20) covered.add(meal.key);
		}
	}
	return covered;
}

export function hungryMeals(env, plan) {
	const covered = coveredMeals(env, plan);
	return MEALS.filter((m) => !covered.has(m.key));
}

/**
 * Find a sensible time for a place without being told one: the meal it would
 * cover if you're hungry for it, otherwise its usual time of day, nudged to
 * wherever disturbs the rest of the plan and adds the least driving.
 * @returns {object[] | null} the new plan
 */
export function autoPlace(env, plan, id) {
	const place = env.place(id);
	const x = { id, dur: place.dur };
	const hungry = hungryMeals(env, plan);
	const meal = hungry.find((m) => place.meals.includes(m.key));
	const pref = meal ? meal.ideal : place.pref;

	let best = null;
	for (let wanted = DAY_START; wanted <= DAY_END - x.dur; wanted += 15) {
		const placed = placeItem(env, plan, x, wanted, true);
		if (!placed) continue;
		let moved = 0;
		for (const item of placed.plan) {
			const was = plan.find((p) => p.id === item.id);
			if (was) moved += Math.abs(was.start - item.start);
		}
		const cost =
			moved * 4 +
			Math.abs(placed.start - wanted) * 4 +
			Math.abs(placed.start - pref) * 0.6 +
			totalTravel(env, placed.plan);
		if (!best || cost < best.cost) best = { cost, plan: placed.plan };
	}
	return best?.plan ?? null;
}

const SYNONYMS = {
	food: ['breakfast', 'lunch', 'dinner', 'coffee', 'bar', 'market'],
	eat: ['breakfast', 'lunch', 'dinner'],
	drink: ['bar', 'coffee'],
	drinks: ['bar'],
	outside: ['hike', 'swimming', 'skiing', 'farm'],
	outdoors: ['hike', 'swimming', 'skiing', 'farm'],
	walk: ['hike'],
	art: ['museum'],
	kids: ['farm', 'toy', 'bowling', 'swimming'],
	hotel: ['avaloch'],
	inn: ['avaloch'],
	here: ['avaloch']
};

function matches(place, tokens) {
	const hay = `${place.name} ${place.kindLabel} ${place.town} ${place.description}`.toLowerCase();
	return tokens.every(
		(token) => hay.includes(token) || SYNONYMS[token]?.some((word) => hay.includes(word))
	);
}

/**
 * The stack beside the timeline: every place that isn't in the plan, best
 * suggestion first. Nearby things rise; so do places that would feed you at a
 * meal you haven't planned; things that are closed or won't fit sink.
 *
 * @returns {Array<{id: string, score: number, hint: string|null, off: string|null}>}
 *   `hint` is the meal a place would cover ("lunch"); `off` is why it can't be
 *   added today, if it can't.
 */
export function rankPlaces(env, plan, query = '', recent = null) {
	const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
	const inPlan = new Set(plan.map((p) => p.id));
	const hungry = hungryMeals(env, plan);
	const stops = plan.map((p) => env.place(p.id)).filter((p) => !p.atInn);
	const kindsInPlan = new Map();
	for (const p of plan) {
		const kind = env.place(p.id).kind;
		kindsInPlan.set(kind, (kindsInPlan.get(kind) ?? 0) + 1);
	}

	const candidates = [];
	for (const place of env.places.values()) {
		if (inPlan.has(place.id)) continue;
		if (place.fixed && place.fixed.date !== env.date) continue;
		if (tokens.length ? !matches(place, tokens) : place.kind === 'utility') continue;

		const window = env.window(place.id);
		let off = window.closed ?? null;
		if (!off && !placeItem(env, plan, { id: place.id, dur: place.minDur }, place.pref)) {
			off = 'no room left today';
		}

		// Near the hotel, or near somewhere you're already going.
		let score = 3 / (1 + place.miles / 2.5);
		if (stops.length && !place.atInn) {
			const nearest = Math.min(...stops.map((s) => distanceMiles(s.coords, place.coords)));
			score += 2.5 / (1 + nearest / 1.2);
		}

		const meal = hungry.find((m) => place.meals.includes(m.key));
		let hint = null;
		if (meal) {
			score += 2.5;
			hint = meal.key;
		} else if (place.meals.length) {
			score -= 2; // you've eaten
		}

		if (place.kind === 'sight') score -= 1.2;
		if (place.kind === 'utility') score -= 3;
		if (place.curated) score += 0.35;
		if (place.fixed) score += 3; // tonight only
		score -= 0.8 * (kindsInPlan.get(place.kind) ?? 0);
		if (off) score -= 10;
		if (place.id === recent) score += 100;
		if (tokens.length && place.name.toLowerCase().startsWith(tokens[0])) score += 4;

		candidates.push({ id: place.id, score, hint, off, group: off ? 'off' : (hint ?? place.kind) });
	}

	// Deal the deck so the top of it isn't six breakfasts: each pick makes the
	// next of its kind a little less urgent. (Skipped while filtering — if you
	// typed "dinner" you want dinners.)
	candidates.sort((a, b) => b.score - a.score);
	if (tokens.length) return candidates;

	const picked = [];
	const taken = new Map();
	const pool = candidates.slice();
	const HEAD = 40;
	while (pool.length && picked.length < HEAD) {
		let bestIndex = 0;
		let bestScore = -Infinity;
		const scan = Math.min(pool.length, 60);
		for (let i = 0; i < scan; i++) {
			const c = pool[i];
			const s = c.group === 'off' ? c.score : c.score - 1.1 * (taken.get(c.group) ?? 0);
			if (s > bestScore) {
				bestScore = s;
				bestIndex = i;
			}
		}
		const [c] = pool.splice(bestIndex, 1);
		taken.set(c.group, (taken.get(c.group) ?? 0) + 1);
		picked.push(c);
	}
	return picked.concat(pool);
}

/** "12:30 pm"; pass `bare` for "12:30". */
export function formatTime(min, bare = false) {
	const m = ((Math.round(min) % 1440) + 1440) % 1440;
	const h24 = Math.floor(m / 60);
	const mm = m % 60;
	const h = h24 % 12 || 12;
	const text = mm ? `${h}:${String(mm).padStart(2, '0')}` : `${h}`;
	if (bare) return text;
	return `${text} ${h24 < 12 ? 'am' : 'pm'}`;
}

/** "45 min", "1 hr", "2½ hr", "1 hr 20" */
export function formatDuration(min) {
	const m = Math.round(min);
	if (m < 60) return `${m} min`;
	const h = Math.floor(m / 60);
	const r = m % 60;
	if (r === 0) return `${h} hr`;
	if (r === 30) return `${h}½ hr`;
	return `${h} hr ${r}`;
}

export function formatRange(start, dur) {
	const a = roundTo(start);
	const b = roundTo(start + dur);
	const sameHalf = a < 720 === b % 1440 < 720 && b < 1440;
	return `${formatTime(a, sameHalf)}–${formatTime(b)}`;
}
