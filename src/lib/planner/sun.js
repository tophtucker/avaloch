// Sunrise / sunset for the inn, in minutes after local (Eastern) midnight.
// Standard almanac algorithm; good to within a minute or two, which is plenty
// for shading a timeline.

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const mod = (n, m) => ((n % m) + m) % m;

function dayOfYear(y, m, d) {
	return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 86400000);
}

// Minutes to add to UTC to get Eastern wall-clock time on the given date.
export function easternOffsetMinutes(date) {
	const [y, m, d] = date.split('-').map(Number);
	const noonUtc = new Date(Date.UTC(y, m - 1, d, 12));
	const hour = Number(
		new Intl.DateTimeFormat('en-US', {
			timeZone: 'America/New_York',
			hour: 'numeric',
			hourCycle: 'h23'
		}).format(noonUtc)
	);
	return (hour - 12) * 60;
}

function sunEvent(date, lat, lon, rising, zenith) {
	const [y, m, d] = date.split('-').map(Number);
	const N = dayOfYear(y, m, d);
	const lngHour = lon / 15;
	const t = N + ((rising ? 6 : 18) - lngHour) / 24;
	const M = 0.9856 * t - 3.289;
	const L = mod(M + 1.916 * Math.sin(rad(M)) + 0.02 * Math.sin(rad(2 * M)) + 282.634, 360);
	let RA = mod(deg(Math.atan(0.91764 * Math.tan(rad(L)))), 360);
	RA = (RA + Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90) / 15;
	const sinDec = 0.39782 * Math.sin(rad(L));
	const cosDec = Math.cos(Math.asin(sinDec));
	const cosH =
		(Math.cos(rad(zenith)) - sinDec * Math.sin(rad(lat))) / (cosDec * Math.cos(rad(lat)));
	if (cosH > 1 || cosH < -1) return null;
	const H = (rising ? 360 - deg(Math.acos(cosH)) : deg(Math.acos(cosH))) / 15;
	const T = H + RA - 0.06571 * t - 6.622;
	const utcMinutes = mod(T - lngHour, 24) * 60;
	return mod(utcMinutes + easternOffsetMinutes(date), 1440);
}

/**
 * @param {string} date ISO date, e.g. "2026-11-25"
 * @returns {{dawn: number, sunrise: number, sunset: number, dusk: number}}
 *   minutes after local midnight; dawn/dusk are civil twilight.
 */
export function sunTimes(date, lat, lon) {
	return {
		dawn: sunEvent(date, lat, lon, true, 96) ?? 0,
		sunrise: sunEvent(date, lat, lon, true, 90.833) ?? 0,
		sunset: sunEvent(date, lat, lon, false, 90.833) ?? 1440,
		dusk: sunEvent(date, lat, lon, false, 96) ?? 1440
	};
}
