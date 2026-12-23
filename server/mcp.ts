// The mover as an MCP server, so ChatGPT, Claude or any other client can price a move without opening the page. It is
// stateless: each POST gets a server and a transport of its own. Both tools only read. They pack and price with the
// page's own engine, and a price in the arguments is refused like any other word they do not know.

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import {
  WebStandardStreamableHTTPServerTransport,
} from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { CATALOG, SETS } from '../src/engine/catalog.ts';
import type { CatalogEntry } from '../src/engine/catalog.ts';
import { roomLeft } from '../src/engine/fit.ts';
import { packLoad } from '../src/engine/pack.ts';
import { dollars, priceLoad } from '../src/engine/quote.ts';
import { readOrder, TRIP_SCHEMA, tripOf } from '../src/engine/trip.ts';
import { countOf, itemsFor, MOST_ITEMS, refuseOthers, WANTED_SCHEMA } from '../src/engine/wanted.ts';

const READS = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const ORDER_SCHEMA = { ...WANTED_SCHEMA, ...TRIP_SCHEMA };

const TOOLS: Tool[] = [
  {
    name: 'estimate_move',
    title: 'Estimate a move',
    description: 'Pack a home into the smallest of four moving trucks and price the move, with the example rates of a '
      + 'made up mover. Send everything in one call. With both cities the price is for the whole move, and without '
      + 'them for the loading alone.',
    annotations: READS,
    inputSchema: { type: 'object', properties: ORDER_SCHEMA, additionalProperties: false },
  },
  {
    name: 'list_items',
    title: 'List the known items',
    description: 'List every thing `estimate_move` knows by name, with its size in inches and its weight in pounds.',
    annotations: READS,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
];

function listItems(): string {
  const catalog = Object.entries(CATALOG as Record<string, CatalogEntry>);
  const items = catalog.map(([name, { label, size: { l, w, h }, weight }]) => (
    `${name}: ${label}, ${l} x ${w} x ${h} in, ${weight} lb`
  ));
  const sets = Object.entries(SETS).map(([name, { label, parts }]) => (
    `${name}: ${label}, loaded as ${parts.map(([part, count]) => `${count} ${part}`).join(', ')}`
  ));
  return [...items, ...sets].join('\n');
}

const named = (labels: string[]) => [...new Set(labels)].map((label) => (
  `${labels.filter((other) => other === label).length} × ${label}`
)).join(', ');

function estimateMove(args: Record<string, unknown>, now: number, site: string): string {
  refuseOthers(args, Object.keys(ORDER_SCHEMA), '`estimate_move`');
  const { order, unknown, notes } = readOrder(args, now);
  const count = countOf(order);
  if (unknown.length > 0 || count === 0 || count > MOST_ITEMS) {
    throw new Error(unknown.length > 0 ? unknown.join('. ')
      : `One move takes 1 to ${MOST_ITEMS} things, and this has ${count}.`);
  }
  let made = 0;
  const plan = packLoad(itemsFor(order, () => {
    made += 1;
    return `thing-${made}`;
  }));
  const { truck, fill, leftOut } = plan;
  const { lines, totalCents, miles } = priceLoad(plan, tripOf(order));
  const alone = miles === null ? ' for the loading alone. Give both cities to price the trip' : '';
  const left = named(leftOut.map(({ label }) => label));
  return [
    ...notes,
    `${truck.name}, ${Math.round(fill * 100)}% full, with room for about ${roomLeft(plan)} more medium boxes.`,
    ...(leftOut.length > 0 ? [`It does not take everything. Left out: ${left}.`] : []),
    ...lines.map(({ label, detail, cents }) => `${label}, ${detail}: ${dollars(cents)}`),
    `Total ${dollars(totalCents)}${alone}.`,
    `An example price of a made up mover. See a truck pack itself at ${site}`,
  ].join('\n');
}

function moverServer(now: () => number, site: string): Server {
  const server = new Server({ name: 'will-it-fit', version: '0.1.0' }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params: { name, arguments: args = {} } }) => {
    const text = (words: string, isError = false) => ({ content: [{ type: 'text' as const, text: words }], isError });
    try {
      if (name === 'list_items') {
        refuseOthers(args, [], '`list_items`');
        return text(listItems());
      }
      return name === 'estimate_move' ? text(estimateMove(args, now(), site)) : text(`There is no tool ${name}.`, true);
    } catch (error) {
      return text(error instanceof Error ? error.message : String(error), true);
    }
  });
  return server;
}

export async function answerMcp(request: Request, now: () => number): Promise<Response> {
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  await moverServer(now, `${new URL(request.url).origin}/`).connect(transport);
  return transport.handleRequest(request);
}

export const MCP_PATH = '/api/mcp';
export const CARD_PATH = `${MCP_PATH}/server-card`;
export const CATALOG_PATH = '/.well-known/ai-catalog.json';
const CARD_TYPE = 'application/mcp-server-card+json';

// How a client finds the server before it connects: the site's AI Catalog names the Server Card, and the card names the
// address (https://modelcontextprotocol.io/seps/2127-mcp-server-cards).
export function discoveryDocument(url: URL): { type: string; body: unknown } | null {
  const { origin, hostname, pathname } = url;
  const title = 'Will it fit?';
  if (pathname === CATALOG_PATH) {
    const identifier = `urn:air:${hostname}:mcp:will-it-fit`;
    const entry = { identifier, displayName: title, type: CARD_TYPE, url: `${origin}${CARD_PATH}` };
    return { type: 'application/ai-catalog+json', body: { specVersion: '1.0', entries: [entry] } };
  }
  return pathname !== CARD_PATH ? null : {
    type: CARD_TYPE,
    body: {
      $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
      name: `${hostname}/will-it-fit`,
      version: '0.1.0',
      title,
      description: 'Packs a home into a moving truck and prices the move, with a made up mover\'s rates.',
      websiteUrl: `${origin}/`,
      remotes: [{ type: 'streamable-http', url: `${origin}${MCP_PATH}` }],
    },
  };
}
