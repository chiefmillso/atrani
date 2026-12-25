import { defineConfig } from 'vite';
// Every build stamps the front page with its own date; the page then shows it in the visitor's time zone.
const now = new Date(), stamp = { name: 'build-stamp', transformIndexHtml: (html) => html.replaceAll('%BUILD_ISO%', now.toISOString()).replaceAll('%BUILD_TEXT%', now.toISOString().slice(0, 16).replace('T', ' ') + ' UTC') };
// Relative base so the build works at https://<user>.github.io/atrani/ or any other path.
export default defineConfig({ base: './', plugins: [stamp], build: { target: 'es2022', chunkSizeWarningLimit: 1500 } });
