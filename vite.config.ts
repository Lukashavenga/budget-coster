import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';

// `--mode demo` (npm run build:demo / dev:demo) builds the public demo: VITE_DEMO=1 from `.env.demo`,
// relative asset paths so it works from any sub-path (GitHub Pages), and its own output folder.
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  base: mode === 'demo' ? './' : '/',
  build: {
    target: 'es2020',
    outDir: mode === 'demo' ? 'build-demo' : 'build',
  },
  server: {
    port: 5173,
    strictPort: true,
  },
}));
