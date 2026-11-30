// Planner metadata for places: what kind of thing each one is, how long it
// takes, and when it's open.
//
// ⚠️  MOCK DATA. Sanity doesn't have hours or durations for places yet, so
// everything here is a plausible guess derived from each place's tags, plus a
// few hand-written overrides. When a place document does carry `hours` (same
// shape as the restaurant hours) or `duration` (see placeType.ts in
// avaloch-studio), those win over the guesses below.

import { INN_COORDINATES, distanceMiles } from '../places/index.js';
import { sunTimes } from './sun.js';

export const INN_ID = 'INN';

const hm = (h, m = 0) => h * 60 + m;
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_ABBR = [
	'Sundays',
	'Mondays',
	'Tuesdays',
	'Wednesdays',
	'Thursdays',
	'Fridays',
	'Saturdays'
];

// Each kind belongs to a colour family; see planner.css / draggable.jsx.
export const FAMILIES = {
	food: { color: '#750f29', tint: '#f6e9ec', label: 'Food & drink' },
	outdoors: { color: '#204638', tint: '#e7efe9', label: 'Outdoors' },
	culture: { color: '#a07a34', tint: '#f7f0e2', label: 'Culture' },
	show: { color: '#02718a', tint: '#e3f1f4', label: 'Shows' },
	shop: { color: '#6b5b4b', tint: '#f0ece7', label: 'Shops' },
	inn: { color: '#333333', tint: '#fffdf6', label: 'At Avaloch' },
	other: { color: '#777777', tint: '#f1f1f1', label: 'Other' }
};

/**
 * Defaults per kind. `hours` is [open, close] in minutes after midnight, or
 * 'daylight' (sunrise–sunset), or null for "any time". `months` is an
 * inclusive [first, last] month range (1–12; may wrap around the new year).
 * `pref` is when you'd ideally do it, used when auto-placing.
 */
const KINDS = {
	breakfast: {
		family: 'food',
		label: 'Breakfast',
		dur: 50,
		min: 30,
		max: 90,
		hours: [hm(7), hm(14)],
		pref: hm(8, 30)
	},
	lunch: {
		family: 'food',
		label: 'Lunch',
		dur: 60,
		min: 30,
		max: 120,
		hours: [hm(11, 30), hm(15)],
		pref: hm(12, 30)
	},
	dinner: {
		family: 'food',
		label: 'Dinner',
		dur: 90,
		min: 45,
		max: 150,
		hours: [hm(17), hm(21, 30)],
		pref: hm(19),
		firmStart: true // a reservation
	},
	coffee: {
		family: 'food',
		label: 'Coffee',
		dur: 30,
		min: 15,
		max: 90,
		hours: [hm(7), hm(16)],
		pref: hm(10)
	},
	bar: {
		family: 'food',
		label: 'Bar',
		dur: 75,
		min: 30,
		max: 180,
		hours: [hm(16), hm(24)],
		pref: hm(21)
	},
	hike: {
		family: 'outdoors',
		label: 'Hike',
		dur: 90,
		min: 40,
		max: 240,
		hours: 'daylight',
		pref: hm(10)
	},
	swim: {
		family: 'outdoors',
		label: 'Swimming',
		dur: 90,
		min: 45,
		max: 180,
		hours: 'daylight',
		months: [6, 9],
		pref: hm(14)
	},
	ski: {
		family: 'outdoors',
		label: 'Skiing',
		dur: 180,
		min: 120,
		max: 360,
		hours: [hm(9), hm(16)],
		months: [12, 3],
		pref: hm(10)
	},
	farm: {
		family: 'outdoors',
		label: 'Farm',
		dur: 60,
		min: 30,
		max: 150,
		hours: [hm(9), hm(17)],
		pref: hm(11)
	},
	museum: {
		family: 'culture',
		label: 'Museum',
		dur: 120,
		min: 60,
		max: 240,
		hours: [hm(10), hm(17)],
		pref: hm(11)
	},
	house: {
		family: 'culture',
		label: 'Historic house',
		dur: 75,
		min: 45,
		max: 150,
		hours: [hm(10), hm(16)],
		pref: hm(14)
	},
	sight: {
		family: 'culture',
		label: 'Sight',
		dur: 20,
		min: 10,
		max: 60,
		hours: 'daylight',
		pref: hm(15)
	},
	music: {
		family: 'show',
		label: 'Live music',
		dur: 120,
		min: 60,
		max: 180,
		hours: [hm(18), hm(23)],
		pref: hm(20),
		firmStart: true,
		firmEnd: true
	},
	show: {
		family: 'show',
		label: 'Entertainment',
		dur: 150,
		min: 90,
		max: 180,
		hours: [hm(13), hm(23)],
		pref: hm(19, 30),
		firmStart: true,
		firmEnd: true
	},
	antiques: {
		family: 'shop',
		label: 'Antiques',
		dur: 40,
		min: 15,
		max: 120,
		hours: [hm(10), hm(17)],
		pref: hm(15)
	},
	shop: {
		family: 'shop',
		label: 'Shop',
		dur: 30,
		min: 15,
		max: 90,
		hours: [hm(10), hm(18)],
		pref: hm(15)
	},
	market: {
		family: 'shop',
		label: 'Market',
		dur: 30,
		min: 15,
		max: 60,
		hours: [hm(8), hm(18)],
		pref: hm(16)
	},
	spa: {
		family: 'other',
		label: 'Spa',
		dur: 120,
		min: 60,
		max: 300,
		hours: [hm(9), hm(18)],
		pref: hm(15),
		firmStart: true, // an appointment
		firmEnd: true
	},
	utility: {
		family: 'other',
		label: 'Utility',
		dur: 30,
		min: 15,
		max: 120,
		hours: [hm(8), hm(18)],
		pref: hm(10)
	},
	inn: { family: 'inn', label: 'At Avaloch', dur: 45, min: 15, max: 180, hours: null, pref: hm(16) }
};

// Which tag decides the kind, in priority order.
const TAG_KIND = [
	['Dinner', 'dinner'],
	['Lunch', 'lunch'],
	['Breakfast', 'breakfast'],
	['Coffee', 'coffee'],
	['Bar', 'bar'],
	['Museum', 'museum'],
	['Historic house', 'house'],
	['Live music', 'music'],
	['Entertainment', 'show'],
	['Hike', 'hike'],
	['Swimming', 'swim'],
	['Skiing', 'ski'],
	['Farm', 'farm'],
	['Spa', 'spa'],
	['Antiques', 'antiques'],
	['Market', 'market'],
	['Shop', 'shop'],
	['Utility', 'utility']
];

const MEAL_TAGS = { Breakfast: 'breakfast', Lunch: 'lunch', Dinner: 'dinner' };

// Hand-written guesses for places where the tag default would be silly.
// Keyed by place name. All of this is mock data — see the note at the top.
const OVERRIDES = {
	'Triplex Cinema': { dur: 150, min: 120, max: 180, hours: [hm(12), hm(23)], blurb: 'A movie' },
	'Cove Bowling and Entertainment': {
		dur: 90,
		min: 45,
		max: 150,
		hours: [hm(12), hm(22)],
		firmStart: false,
		firmEnd: false
	},
	'MASS MoCA': { dur: 180, min: 90, max: 300, hours: [hm(10), hm(18)], closed: [2] },
	'Clark Art Institute': { dur: 150, min: 60, max: 240, closed: [1] },
	'Norman Rockwell Museum': { dur: 90, closed: [3] },
	'The Mount': { dur: 90 },
	Naumkeag: { dur: 90, months: [4, 10] },
	'Hancock Shaker Village': { dur: 120, months: [4, 12] },
	Arrowhead: { months: [5, 10] },
	Ashintully: { months: [6, 10], hours: 'daylight' },
	Kripalu: { dur: 180 },
	'Canyon Ranch': { dur: 240 },
	'Miraval Resort and Spa': { dur: 240 },
	'Jacob’s Pillow': { months: [6, 8], hours: [hm(14), hm(22)] },
	'Shakespeare & Company': { months: [5, 10], hours: [hm(14), hm(22)] },
	'Koussevitzky Music Shed': { months: [6, 9], dur: 150, hours: [hm(10), hm(22, 30)] },
	'Ozawa Hall': { months: [6, 9], dur: 120, hours: [hm(10), hm(22, 30)] },
	'Tanglewood Main Gate': { months: [6, 9], dur: 150, hours: [hm(10), hm(22, 30)] },
	'Dream Away Lodge': { hours: [hm(17), hm(23)], closed: [1, 2, 3] },
	'Lion’s Den': { hours: [hm(17), hm(23)] },
	Ombra: { hours: [hm(17), hm(24)] },
	'Olde Heritage Tavern': { hours: [hm(11, 30), hm(23)] },
	'Los Lopez Taco Truck': { hours: [hm(11), hm(15)], dur: 30, closed: [0, 1] },
	'The Lost Lamb': { hours: [hm(8), hm(15)], dur: 30 },
	'The Southfield Store': { hours: [hm(8), hm(15)] },
	'Bartlett House': { hours: [hm(8), hm(15)] },
	Haven: { hours: [hm(7, 30), hm(15)] },
	'Joe’s Diner': { hours: [hm(6), hm(20)] },
	'Berkshire Mountain Bakery': { hours: [hm(8), hm(18)], dur: 20 },
	'High Lawn Farm': { dur: 45 },
	'Seekonk Tree Farm': { months: [11, 12], dur: 45 },
	'Ioka Valley Farm': { dur: 90 },
	HomeFarm: { dur: 90 },
	'Olivia’s Overlook': { dur: 30, min: 10, max: 120 },
	'Lenox Library': { hours: [hm(10), hm(17)], closed: [0], dur: 30 },
	'Hilltown Hot Pies': { closed: [1, 2] },
	'Prairie Whale': { closed: [2, 3] },
	'No Comply': { closed: [1, 2] },
	'Juju’s': { hours: [hm(11, 30), hm(21)], closed: [1] }
};

// Things to do without leaving the hotel. Mock (names, hours and durations are
// placeholders; descriptions are left blank for someone who knows the place to
// write), except that the Ostrich Room's hours and the live music come from
// Sanity (see buildPlaces).
const INN_ACTIVITIES = [
	{
		_id: 'inn-breakfast',
		name: 'Breakfast at Avaloch',
		meals: ['breakfast'],
		dur: 45,
		min: 20,
		max: 75,
		hours: [hm(7, 30), hm(10)],
		pref: hm(8, 30)
	},
	{
		_id: 'inn-lounge',
		name: 'Read a book in the lounge',
		dur: 60,
		min: 20,
		max: 180,
		hours: [hm(7), hm(23)],
		pref: hm(15)
	},
	{
		_id: 'inn-fire',
		name: 'Sit by the fire',
		dur: 45,
		min: 20,
		max: 150,
		hours: [hm(16), hm(23, 30)],
		pref: hm(20, 30)
	},
	{
		_id: 'inn-deck',
		name: 'Sit on the deck',
		dur: 30,
		min: 15,
		max: 120,
		hours: 'daylight',
		pref: hm(16)
	},
	{
		_id: 'inn-games',
		name: 'Board games in the lounge',
		dur: 60,
		min: 30,
		max: 150,
		hours: [hm(9), hm(23)],
		pref: hm(21)
	},
	{
		_id: 'inn-pool',
		name: 'Swim in the pool',
		dur: 60,
		min: 30,
		max: 180,
		hours: [hm(10), hm(18)],
		months: [6, 9],
		pref: hm(14)
	},
	{
		_id: 'inn-badminton',
		name: 'Badminton on the lawn',
		dur: 30,
		min: 15,
		max: 90,
		hours: 'daylight',
		months: [5, 10],
		pref: hm(17)
	},
	{
		_id: 'inn-stars',
		name: 'Look at the stars from the lawn',
		dur: 20,
		min: 10,
		max: 60,
		hours: 'night',
		pref: hm(21, 30)
	}
];

function hash(str) {
	let h = 2166136261;
	for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
	return h >>> 0;
}

function parseTime(str) {
	const [h, m] = str.split(':').map(Number);
	return h * 60 + m;
}

// Sanity hours object ({monday: {open, close, closed}, …}) → per-weekday array.
function parseSanityHours(hours) {
	return DAYS.map((day) => {
		const h = hours?.[day];
		if (!h || h.closed || !h.open || !h.close) return null;
		return [parseTime(h.open), parseTime(h.close)];
	});
}

function milesFromDescription(text) {
	const match = text?.match(/(\d+(?:\.\d+)?)[ -]miles?/);
	return match ? parseFloat(match[1]) : null;
}

/** Turn a Sanity place document into what the planner needs. */
function enrichPlace(place) {
	const tags = place.tags ?? [];
	const kindKey = TAG_KIND.find(([tag]) => tags.includes(tag))?.[1] ?? 'sight';
	const kind = KINDS[kindKey];
	const o = OVERRIDES[place.name] ?? {};
	const meals = tags.map((t) => MEAL_TAGS[t]).filter(Boolean);

	// A place that serves several meals takes as long as the quickest of them.
	let dur = o.dur ?? (meals.length ? Math.min(...meals.map((m) => KINDS[m].dur)) : kind.dur);
	const trailMiles = kindKey === 'hike' ? milesFromDescription(place.description) : null;
	if (trailMiles && !o.dur) dur = Math.max(30, Math.round((trailMiles * 30 + 15) / 5) * 5);

	// Opening window: the union of the windows of each meal it serves.
	let hours = o.hours ?? kind.hours;
	if (!o.hours && meals.length > 1) {
		const windows = meals.map((m) => KINDS[m].hours);
		hours = [Math.min(...windows.map((w) => w[0])), Math.max(...windows.map((w) => w[1]))];
	}

	// Mock a weekly day off for restaurants, museums and shops.
	let closed = o.closed;
	if (!closed) {
		const h = hash(place._id);
		if (kind.family === 'food' && kindKey !== 'coffee')
			closed = h % 3 === 0 ? [1] : h % 3 === 1 ? [2] : [];
		else if (kindKey === 'museum' || kindKey === 'house') closed = h % 2 ? [2] : [];
		else if (kindKey === 'antiques' || kindKey === 'shop') closed = h % 2 ? [2, 3] : [];
		else closed = [];
	}

	const duration = place.duration ?? {};
	return {
		id: place._id,
		name: place.name,
		description: place.description ?? '',
		tags,
		town: place.address?.city ?? '',
		coords: place.coordinates,
		url: place.gmaps ?? place.website ?? null,
		atInn: false,
		kind: kindKey,
		kindLabel: tags.length ? tags.join(' · ') : kind.label,
		family: kind.family,
		meals,
		dur: duration.typical ?? dur,
		minDur: duration.min ?? o.min ?? Math.min(kind.min, dur),
		maxDur: duration.max ?? o.max ?? Math.max(kind.max, dur),
		pref: kind.pref,
		hours,
		weekly: place.hours ? parseSanityHours(place.hours) : null,
		closedDays: closed,
		months: o.months ?? kind.months ?? null,
		blurb: o.blurb ?? null,
		// Firm edges don't budge when something pushes on them: a reservation
		// has a firm start, a movie a firm start and end. Flexible edges give.
		firmStart: place.firmStart ?? o.firmStart ?? kind.firmStart ?? false,
		firmEnd: place.firmEnd ?? o.firmEnd ?? kind.firmEnd ?? false,
		curated: !!place.description,
		miles: distanceMiles(INN_COORDINATES, place.coordinates),
		mock: !place.hours
	};
}

function innActivity(a) {
	return {
		id: a._id,
		name: a.name,
		description: a.description ?? '',
		tags: ['At Avaloch'],
		town: 'Avaloch',
		coords: INN_COORDINATES,
		url: null,
		atInn: true,
		kind: 'inn',
		kindLabel: 'At Avaloch',
		family: 'inn',
		meals: a.meals ?? [],
		dur: a.dur,
		minDur: a.min ?? a.dur,
		maxDur: a.max ?? a.dur,
		pref: a.pref ?? KINDS.inn.pref,
		hours: a.hours ?? null,
		weekly: a.weekly ?? null,
		closedDays: [],
		months: a.months ?? null,
		blurb: null,
		curated: true,
		miles: 0,
		fixed: a.fixed ?? null,
		firmStart: a.firmStart ?? !!a.fixed,
		firmEnd: a.firmEnd ?? !!a.fixed,
		mock: a.mock ?? true
	};
}

/**
 * @param {object} data from +page.server.js: { places, restaurants, performances }
 * @returns {Map<string, object>} enriched places (and hotel activities) by id
 */
export function buildPlaces({ places, restaurants = [], performances = [] }) {
	const out = new Map();
	for (const a of INN_ACTIVITIES) out.set(a._id, innActivity(a));

	// The Ostrich Room's real hours live in Sanity already.
	const ostrich = restaurants.find((r) => /ostrich/i.test(r.name ?? ''));
	if (ostrich?.hours) {
		out.set(
			'inn-ostrich',
			innActivity({
				_id: 'inn-ostrich',
				name: 'Dinner at the Ostrich Room',
				meals: ['dinner'],
				dur: 90,
				min: 45,
				max: 180,
				pref: hm(19),
				weekly: parseSanityHours(ostrich.hours),
				firmStart: true,
				mock: false
			})
		);
	}

	// Live music, straight from the performance calendar. Each one only exists
	// on its own date, at its own time.
	for (const p of performances) {
		if (!p.start || p.noTime) continue;
		const id = `inn-music-${p._id}`;
		out.set(
			id,
			innActivity({
				_id: id,
				name: `Live music: ${p.act ?? 'tonight’s act'}`,
				description: p.note ?? '',
				dur: p.end - p.start,
				hours: [p.start, p.end],
				pref: p.start,
				fixed: { date: p.date, start: p.start, end: p.end },
				mock: false
			})
		);
	}

	for (const place of places) {
		if (!place.coordinates) continue;
		out.set(place._id, enrichPlace(place));
	}
	return out;
}

function inMonths(months, month) {
	if (!months) return true;
	const [a, b] = months;
	return a <= b ? month >= a && month <= b : month >= a || month <= b;
}

/**
 * When can you be at this place on this date?
 * @returns {{open: number, close: number} | {closed: string}}
 */
export function windowFor(place, date, sun) {
	const [y, m, d] = date.split('-').map(Number);
	const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();

	if (place.fixed) {
		if (place.fixed.date !== date) return { closed: 'not tonight' };
		return { open: place.fixed.start, close: place.fixed.end };
	}
	if (!inMonths(place.months, m)) return { closed: 'out of season' };
	if (place.weekly) {
		const w = place.weekly[weekday];
		return w ? { open: w[0], close: w[1] } : { closed: `closed ${DAY_ABBR[weekday]}` };
	}
	if (place.closedDays.includes(weekday)) return { closed: `closed ${DAY_ABBR[weekday]}` };

	const round5 = (n) => Math.round(n / 5) * 5;
	if (place.hours === 'daylight') return { open: round5(sun.sunrise), close: round5(sun.sunset) };
	if (place.hours === 'night') return { open: round5(sun.dusk + 30), close: 24 * 60 };
	if (!place.hours) return { open: 0, close: 24 * 60 };
	return { open: place.hours[0], close: place.hours[1] };
}

export function sunFor(date) {
	return sunTimes(date, INN_COORDINATES.latitude, INN_COORDINATES.longitude);
}
