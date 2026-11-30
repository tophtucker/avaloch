import { Temporal } from '@js-temporal/polyfill';
import { sanity } from '$lib/sanity.js';
import { TIME_ZONE } from '$lib/index.js';

// `hours`, `duration`, `firmStart` and `firmEnd` don't exist on places yet (see placeType.ts in
// avaloch-studio); until they're filled in, src/lib/planner/meta.js guesses.
const PLACES_QUERY = `*[_type == "place" && defined(coordinates.latitude)] | order(name asc) {
  _id,
  name,
  address,
  gmaps,
  website,
  coordinates,
  description,
  tags,
  hours,
  duration,
  firmStart,
  firmEnd
}`;

const RESTAURANTS_QUERY = `*[_type == "restaurant"] { name, hours }`;

const PERFORMANCES_QUERY = `*[_type == "performance" && startTime >= $from && startTime < $to] | order(startTime asc) {
  _id,
  startTime,
  endTime,
  noTime,
  note,
  "act": act->name
}`;

export async function load() {
	const now = Temporal.Now.zonedDateTimeISO(TIME_ZONE);
	const today = now.toPlainDate();
	const from = today.toZonedDateTime(TIME_ZONE).toInstant().toString();
	const to = today.add({ days: 21 }).toZonedDateTime(TIME_ZONE).toInstant().toString();

	const [places, restaurants, performances] = await Promise.all([
		sanity.fetch(PLACES_QUERY),
		sanity.fetch(RESTAURANTS_QUERY),
		sanity.fetch(PERFORMANCES_QUERY, { from, to })
	]);

	// Times of day as minutes after midnight at the hotel, which is all the
	// planner works in.
	const minutes = (iso) => {
		const z = Temporal.Instant.from(iso).toZonedDateTimeISO(TIME_ZONE);
		return { date: z.toPlainDate().toString(), min: z.hour * 60 + z.minute };
	};

	return {
		today: today.toString(),
		places,
		restaurants,
		performances: performances.map((p) => {
			const start = minutes(p.startTime);
			const end = p.endTime ? minutes(p.endTime) : null;
			const endMin =
				end && end.date === start.date && end.min > start.min ? end.min : start.min + 120;
			return {
				_id: p._id,
				act: p.act ?? null,
				note: p.note ?? null,
				noTime: !!p.noTime,
				date: start.date,
				start: start.min,
				end: Math.min(endMin, 24 * 60)
			};
		})
	};
}
