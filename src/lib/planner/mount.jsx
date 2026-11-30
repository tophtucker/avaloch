import { createRoot } from 'react-dom/client';
import { Planner } from './Planner.jsx';

/**
 * Mount the planner into a DOM node. Returns a function that unmounts it.
 * @param {HTMLElement} el
 * @param {object} data from src/routes/activities/planner/+page.server.js
 */
export function mount(el, data) {
	const root = createRoot(el);
	root.render(<Planner data={data} />);
	return () => root.unmount();
}
