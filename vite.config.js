import { sveltekit } from '@sveltejs/kit/vite';
import { enhancedImages } from '@sveltejs/enhanced-img';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [enhancedImages(), sveltekit()],
	// The day planner (src/lib/planner) is a small React island, because the
	// drag-and-drop library it's built on (Dragology) is React-only.
	esbuild: { jsx: 'automatic', jsxImportSource: 'react' }
});
