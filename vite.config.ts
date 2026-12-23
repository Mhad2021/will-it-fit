// The build of the page. Its addresses are relative, so the same files work on a domain of their own, under a folder
// of GitHub Pages and behind the Cloudflare Worker in `server`. A build that knows the TensorPass site key also
// publishes it where TensorPass looks for it, which proves the domain is the mover's.

import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import type { Plugin } from 'vite';
import { deskServer } from './server/vitePlugin.ts';

function siteKeyFile(key: string | undefined): Plugin {
  return {
    name: 'tensorpass-site-key',
    apply: 'build',
    generateBundle() {
      if (key) {
        this.emitFile({ type: 'asset', fileName: '.well-known/tensorpass-site.txt', source: `tensorpass-key=${key}\n` });
      }
    },
  };
}

// Where the page will be, with a slash at its end, for the picture of a link preview: the sites that show one take a
// whole address only.
process.env.VITE_SITE_URL ??= './';

// Names the mover's MCP server in the page, where the TensorPass app and other browsers look for it. A build for a host
// without the server, whose `VITE_API_BASE` is empty, names none.
function mcpLink(api: string): Plugin {
  const link = { tag: 'link', attrs: { rel: 'mcp', href: `${api}/mcp/server-card` }, injectTo: 'head' as const };
  return { name: 'mcp-link', transformIndexHtml: () => (api ? [link] : []) };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    base: './',
    plugins: [react(), deskServer(), mcpLink(env.VITE_API_BASE ?? '/api'), siteKeyFile(env.VITE_TENSORPASS_SITE_KEY)],
    // The largest chunk is the SDK's PDF reader, which loads only when a visitor attaches a PDF.
    build: { target: 'es2022', chunkSizeWarningLimit: 1200 },
  };
});
