import { defineConfig } from 'vite';
// Relative base so the build works at https://<user>.github.io/atrani/ or any other path.
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 1500 } });
