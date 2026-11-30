// The map beside the timeline. It's an ordinary Leaflet map driven by props:
// it draws the day's route, numbers the stops, and makes the top suggestions
// stand out so you can click one to add it.

import { useCallback, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { INN_COORDINATES } from '../places/index.js';
import { FAMILIES } from './meta.js';

// Same basemap as the Berkshires page (InteractivePlaceMap.svelte).
const TILES =
	'https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=cb1_3trs_1_ebebfde2a859cbc82f20035d';
const ATTRIBUTION =
	'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

const INN = [INN_COORDINATES.latitude, INN_COORDINATES.longitude];
const at = (place) => [place.coords.latitude, place.coords.longitude];

function escapeHtml(text) {
	return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/**
 * @param {object} props
 * @param {Map<string, object>} props.places
 * @param {Array<{id: string}>} props.plan today's items, in order
 * @param {Array<{in: object|null, out: object|null}>} props.legs
 * @param {string[]} props.suggested place ids to make prominent
 * @param {Set<string>} props.off place ids that can't be added today
 * @param {string|null} props.hover
 * @param {string} props.fitKey changes when the map should reframe itself
 * @param {string[]|null} props.fitTo extra places to keep in view (search results)
 */
export function PlannerMap({
	places,
	plan,
	legs,
	suggested,
	off,
	hover,
	fitKey,
	fitTo,
	onHover,
	onAdd
}) {
	const el = useRef(null);
	const map = useRef(null);
	const markers = useRef(new Map());
	const route = useRef(null);
	const callbacks = useRef({ onHover, onAdd });
	callbacks.current = { onHover, onAdd };

	// Labels are only shown for the stops, the suggestions and whatever's under
	// the mouse, in that order of importance; one that would land on top of a
	// more important one is dropped (and put to the left of its pin first, to
	// see whether that helps). Two stops in the same spot are nudged apart.
	const labelOrder = useRef([]);
	const declutter = useCallback(() => {
		const m = map.current;
		if (!m) return;
		const inn = m.latLngToContainerPoint(INN);
		const taken = [{ x0: inn.x - 14, y0: inn.y - 12, x1: inn.x + 84, y1: inn.y + 12 }];
		const pins = [];
		const seen = new Set();
		for (const id of labelOrder.current) {
			if (seen.has(id)) continue;
			seen.add(id);
			const marker = markers.current.get(id);
			const pin = marker?.getElement()?.firstChild;
			if (!pin) continue;
			const p = m.latLngToContainerPoint(marker.getLatLng());

			let nudge = 0;
			if (pin.classList.contains('is-stop')) {
				while (pins.some((q) => Math.abs(q.x - (p.x + nudge)) < 20 && Math.abs(q.y - p.y) < 20))
					nudge += 22;
				pins.push({ x: p.x + nudge, y: p.y });
			}
			pin.style.marginLeft = nudge ? `${nudge}px` : '';

			const width = pin.lastChild.textContent.length * 6.6 + 8;
			const r = pin.classList.contains('is-stop') ? 13 : 8;
			const right = { x0: p.x + nudge + r, x1: p.x + nudge + r + width, y0: p.y - 8, y1: p.y + 8 };
			const left = { x0: p.x + nudge - r - width, x1: p.x + nudge - r, y0: p.y - 8, y1: p.y + 8 };
			const hit = (a) =>
				taken.some((b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0);
			const side = !hit(right) ? 'right' : !hit(left) ? 'left' : null;
			pin.classList.toggle('label-left', side === 'left');
			pin.classList.toggle('label-none', side === null);
			if (side) taken.push(side === 'right' ? right : left);
		}
	}, []);

	// Build the map and one marker per place, once.
	useEffect(() => {
		const m = L.map(el.current, {
			zoomControl: false,
			zoomSnap: 0.25,
			attributionControl: true
		});
		m.attributionControl.setPrefix(false);
		L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 18 }).addTo(m);
		map.current = m;
		route.current = L.layerGroup().addTo(m);

		for (const place of places.values()) {
			if (place.atInn) continue;
			const marker = L.marker(at(place), {
				icon: L.divIcon({
					className: 'plm-marker',
					html: `<div class="plm-pin" style="--c:${FAMILIES[place.family].color}"><b></b><span>${escapeHtml(place.name)}</span></div>`,
					iconSize: [0, 0]
				}),
				keyboard: false
			}).addTo(m);
			marker.on('click', () => callbacks.current.onAdd(place.id));
			marker.on('mouseover', () => callbacks.current.onHover(place.id));
			marker.on('mouseout', () => callbacks.current.onHover(null));
			markers.current.set(place.id, marker);
		}

		L.marker(INN, {
			icon: L.divIcon({
				className: 'plm-marker',
				html: '<div class="plm-inn"><b>★</b><span>Avaloch</span></div>',
				iconSize: [0, 0]
			}),
			interactive: false,
			zIndexOffset: 2000
		}).addTo(m);

		// To begin with: the hotel and everything within a short drive of it.
		const nearby = [...places.values()].filter((p) => !p.atInn && p.miles < 6.5).map(at);
		m.fitBounds(L.latLngBounds([INN, ...nearby]), { padding: [30, 30] });

		m.on('zoomend moveend', declutter);

		const observer = new ResizeObserver(() => m.invalidateSize());
		observer.observe(el.current);
		return () => {
			observer.disconnect();
			m.remove();
			markers.current.clear();
		};
	}, [places, declutter]);

	// Dress the markers for the current plan.
	useEffect(() => {
		const order = new Map(plan.filter((p) => !places.get(p.id).atInn).map((p, i) => [p.id, i + 1]));
		const suggestedSet = new Set(suggested);
		for (const [id, marker] of markers.current) {
			const pin = marker.getElement()?.firstChild;
			if (!pin) continue;
			const place = places.get(id);
			const stop = order.get(id);
			const visible = stop || place.kind !== 'utility' || suggestedSet.has(id);
			pin.className =
				'plm-pin' +
				(stop ? ' is-stop' : '') +
				(!stop && suggestedSet.has(id) ? ' is-suggested' : '') +
				(!stop && off.has(id) ? ' is-off' : '') +
				(hover === id ? ' is-hover' : '') +
				(visible ? '' : ' is-hidden');
			pin.style.marginLeft = '';
			pin.firstChild.textContent = stop ?? '';
			marker.setZIndexOffset(stop ? 1500 : hover === id ? 1800 : suggestedSet.has(id) ? 800 : 0);
		}
		labelOrder.current = [hover, ...order.keys(), ...suggested].filter(Boolean);
		declutter();
	}, [places, plan, suggested, off, hover, declutter]);

	// Draw the day's trips.
	useEffect(() => {
		const group = route.current;
		group.clearLayers();
		const point = (id) => (id === 'INN' ? INN : at(places.get(id)));
		for (const leg of legs) {
			for (const trip of [leg.in, leg.out]) {
				if (!trip || trip.mode === 'none') continue;
				L.polyline([point(trip.from), point(trip.to)], {
					className: 'plm-route',
					color: '#750f29',
					weight: trip.mode === 'walk' ? 2 : 3,
					opacity: 0.75,
					dashArray: trip.mode === 'walk' ? '2 6' : null,
					interactive: false
				}).addTo(group);
			}
		}
	}, [places, legs]);

	// Reframe when the plan (not a mere preview of it) goes somewhere new.
	useEffect(() => {
		const m = map.current;
		const stops = plan.map((p) => places.get(p.id)).filter((p) => !p.atInn);
		const found = (fitTo ?? []).map((id) => places.get(id));
		if (!stops.length && !found.length) return;
		const bounds = L.latLngBounds([INN, ...stops.map(at), ...found.map(at)]);
		const size = m.getSize();
		// A map with no size yet (still laying out, or in a hidden tab) can't
		// animate: Leaflet works out NaN coordinates and throws. Just jump.
		if (!size.x || !size.y) {
			m.fitBounds(bounds.pad(0.3), { maxZoom: 14, animate: false });
		} else if (!m.getBounds().pad(-0.12).contains(bounds)) {
			try {
				m.flyToBounds(bounds.pad(0.3), { maxZoom: 14, duration: 0.7 });
			} catch {
				m.fitBounds(bounds.pad(0.3), { maxZoom: 14, animate: false });
			}
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [fitKey]);

	return <div ref={el} className="plm" />;
}
