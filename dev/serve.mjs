/* global console */
// Serves the dev pages without reloading them when a file changes, so a script that takes pictures is not cut short.
import { createServer } from 'vite';

const server = await createServer({ server: { port: 4720, strictPort: true, hmr: false } });
await server.listen();
console.log('http://localhost:4720/dev/scene.html');
