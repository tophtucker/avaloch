// The day planner: a timeline and a stack of suggestions (one Dragology
// surface, see draggable.jsx) beside a map (Map.jsx).
//
// This is a small React island inside a SvelteKit site, because Dragology is
// a React library. It's mounted by src/routes/activities/planner/+page.svelte.

import {
	Component,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState
} from 'react';
import { DraggableRenderer } from 'dragology';
import { buildPlaces, FAMILIES } from './meta.js';
import { makeEnv, computeLegs, rankPlaces, autoPlace, DAY_START, DAY_END } from './schedule.js';
import {
	makeDraggable,
	makeLayout,
	settle,
	maxScroll,
	stackHeight,
	planWeek
} from './draggable.jsx';
import { PlannerMap } from './Map.jsx';
import './planner.css';

const STORAGE_KEY = 'avaloch-day-planner-v1';

function loadState(today, places) {
	const fresh = { date: today, plan: [], query: '', recent: null };
	try {
		const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
		const week = planWeek(today).map((d) => d.date);
		if (!saved || !week.includes(saved.date) || !Array.isArray(saved.plan)) return fresh;
		const plan = saved.plan
			.filter(
				(p) =>
					places.has(p.id) &&
					Number.isFinite(p.start) &&
					Number.isFinite(p.dur) &&
					p.start >= DAY_START &&
					p.start + p.dur <= DAY_END
			)
			.map(({ id, start, dur }) => ({ id, start, dur }))
			.sort((a, b) => a.start - b.start);
		return { ...fresh, date: saved.date, plan };
	} catch {
		return fresh;
	}
}

// If a drag ever hits a state Dragology can't draw, don't leave a hole in the
// page: log it and put the board back as it was.
class Recover extends Component {
	componentDidCatch(error) {
		console.error('[planner]', error);
		this.props.onError();
	}
	static getDerivedStateFromError() {
		return null;
	}
	render() {
		return this.props.children;
	}
}

export function Planner({ data }) {
	const places = useMemo(() => buildPlaces(data), [data]);
	const [state, setState] = useState(() => loadState(data.today, places));
	const [preview, setPreview] = useState(null);
	const [dragging, setDragging] = useState(false);
	const [hover, setHover] = useState(null);
	const [size, setSize] = useState(null);
	const [generation, setGeneration] = useState(0);
	const [scroll, setScroll] = useState(0);
	const board = useRef(null);
	const input = useRef(null);
	const lastError = useRef(0);

	// Redraw the board after an error. If it fails again straight away, the
	// saved plan itself is what can't be drawn, so start the day over.
	const recover = useCallback(() => {
		const now = Date.now();
		if (now - lastError.current < 3000) {
			setState((s) => ({ date: s.date, plan: [], query: '', recent: null }));
		}
		lastError.current = now;
		setGeneration((g) => g + 1);
	}, []);

	useLayoutEffect(() => {
		const measure = () => {
			const { width, height } = board.current.getBoundingClientRect();
			setSize((s) =>
				s && s.width === Math.round(width) && s.height === Math.round(height)
					? s
					: { width: Math.round(width), height: Math.round(height) }
			);
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(board.current);
		return () => observer.disconnect();
	}, []);

	useEffect(() => {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify({ date: state.date, plan: state.plan }));
		} catch {
			// private browsing; the plan just won't be remembered
		}
	}, [state.date, state.plan]);

	// One env per date, shared by the board and the map.
	const envFor = useMemo(() => {
		const cache = new Map();
		return (date) => {
			let env = cache.get(date);
			if (!env) cache.set(date, (env = makeEnv(places, date)));
			return env;
		};
	}, [places]);

	const layout = useMemo(() => size && makeLayout(size.width, size.height), [size]);
	const draggable = useMemo(
		() =>
			layout &&
			makeDraggable({ places, L: layout, envFor, onHover: setHover, today: data.today, scroll }),
		[places, layout, envFor, data.today, scroll]
	);

	// Typing anywhere filters the stack; there's no need to aim for the box.
	useEffect(() => {
		const onKey = (e) => {
			if (e.key === 'Escape') {
				setState((s) => (s.query ? { ...s, query: '' } : s));
				input.current?.blur();
			} else if (
				e.key.length === 1 &&
				!e.metaKey &&
				!e.ctrlKey &&
				!e.altKey &&
				document.activeElement !== input.current &&
				!/^(input|textarea|select)$/i.test(document.activeElement?.tagName ?? '')
			) {
				input.current?.focus();
			}
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, []);

	const onDragStatus = useCallback((status) => {
		const now = status.type === 'dragging';
		setDragging(now);
		if (!now) setPreview(null);
	}, []);

	// While something's being dragged, the map shows where it would land.
	const live = dragging && preview ? preview : state;
	const env = envFor(live.date);
	const shown = live.plan;
	const legs = useMemo(() => computeLegs(env, shown), [env, shown]);
	const ranked = useMemo(() => rankPlaces(env, shown, state.query), [env, shown, state.query]);
	const suggested = useMemo(
		() =>
			ranked
				.filter((c) => !c.off && !places.get(c.id).atInn)
				.slice(0, state.query ? 14 : 7)
				.map((c) => c.id),
		[ranked, places, state.query]
	);
	const off = useMemo(() => new Set(ranked.filter((c) => c.off).map((c) => c.id)), [ranked]);
	// Reframe the map when the plan goes somewhere new, or when a search turns
	// up a handful of places you might want to see.
	const fitKey =
		state.plan.map((p) => p.id).join(' ') + (state.query ? `?${suggested.join(' ')}` : '');

	const onAdd = useCallback(
		(id) => {
			setState((s) => {
				if (s.plan.some((p) => p.id === id)) return s;
				const env = envFor(s.date);
				const next = autoPlace(env, s.plan, id);
				return next ? settle(env, { ...s, plan: next, recent: null }) : s;
			});
		},
		[envFor]
	);

	// The stack scrolls with the wheel (or trackpad). Its scroll position isn't
	// part of the plan, so it lives outside Dragology's state and just redraws
	// the board, with no animation.
	const scrollLimit = useMemo(() => {
		if (!layout) return 0;
		const ranked = rankPlaces(envFor(state.date), state.plan, state.query);
		return maxScroll(
			layout,
			stackHeight(
				layout,
				ranked.map((c) => places.get(c.id))
			)
		);
	}, [layout, envFor, places, state.date, state.plan, state.query]);
	useEffect(() => setScroll(0), [state.query, state.date]);
	useEffect(() => setScroll((s) => Math.min(s, scrollLimit)), [scrollLimit]);
	const wheel = useRef({});
	wheel.current = { layout, dragging, scrollLimit };
	useEffect(() => {
		const el = board.current;
		const onWheel = (e) => {
			const { layout, dragging, scrollLimit } = wheel.current;
			if (!layout || dragging) return;
			const x = e.clientX - el.getBoundingClientRect().left;
			if (x < layout.stackX - 10) return;
			e.preventDefault();
			setScroll((s) => Math.max(0, Math.min(scrollLimit, s + e.deltaY)));
		};
		el.addEventListener('wheel', onWheel, { passive: false });
		return () => el.removeEventListener('wheel', onWheel);
	}, []);

	const hoverCss = hover ? `#${CSS.escape(`item-${hover}`)} .pl-glow { opacity: 1; }` : '';

	return (
		<div className="pl">
			<div className="pl-board" ref={board}>
				{hoverCss && <style>{hoverCss}</style>}
				<svg className="pl-defs" aria-hidden="true">
					<defs>
						{Object.entries(FAMILIES).map(([key, family]) => (
							<linearGradient key={key} id={`pl-glow-${key}`} x1="0" y1="0" x2="1" y2="0">
								<stop offset="0" stopColor={family.color} stopOpacity="0.16" />
								<stop offset="1" stopColor={family.color} stopOpacity="0" />
							</linearGradient>
						))}
					</defs>
				</svg>
				{layout && (
					<Recover key={generation} onError={recover}>
						<DraggableRenderer
							draggable={draggable}
							state={state}
							onDropState={setState}
							onDragState={setPreview}
							onDragStatus={onDragStatus}
							width={layout.width}
							height={layout.height}
						/>
					</Recover>
				)}
				{layout && (
					<input
						ref={input}
						className="pl-filter"
						style={{ left: layout.stackX, top: layout.stackY - 38, width: layout.cardW }}
						type="text"
						value={state.query}
						placeholder="type to filter — lunch, hike, Lenox…"
						aria-label="Filter things to do"
						spellCheck={false}
						autoComplete="off"
						onChange={(e) => setState((s) => ({ ...s, query: e.target.value, recent: null }))}
					/>
				)}
			</div>
			<div className="pl-map">
				<PlannerMap
					places={places}
					plan={shown}
					legs={legs}
					suggested={suggested}
					off={off}
					hover={hover}
					fitKey={fitKey}
					fitTo={state.query ? suggested : null}
					onHover={setHover}
					onAdd={onAdd}
				/>
			</div>
		</div>
	);
}
