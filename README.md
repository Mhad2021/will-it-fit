# Will it fit?

Tell your own AI what you are moving, and watch a 3D truck pack itself.

**[Open it](https://mhad2021.github.io/will-it-fit/)** and press *Watch it load* for a one minute replay with no AI account, or connect your own ChatGPT, Claude or Gemini and talk to it.

![A moving truck loading itself while a visitor talks to their AI](docs/demo.gif)

You say "I'm moving a 2 bedroom from Dallas to Austin, king bed, a sectional, an upright piano, about 34 boxes". Your AI calls the page's tools, the furniture flies off the curb into the truck, and the bill fills in. Ask "will my motorcycle fit?" and it stands there in green outline. Ask how it looks, and your AI gets a picture of the truck. Ask for 10% off, and a dispatcher has to agree on a phone. Hold the truck, and its curtain shuts with the answer on it.

It is built on [AI Connect](https://github.com/tensorpass/aiconnect), the SDK of TensorPass, which runs a site's AI on the account each visitor already has. The mover holds no AI key and pays for no answer, so the bill carries it as a line of its own: *AI cost to this site, $0.00*.

The mover is made up and its rates are examples.

## What it uses of AI Connect

| In the page | In the SDK | Where |
| --- | --- | --- |
| The AI loads the truck, measures, writes the trip | A `ToolSource` that runs in the page | [`src/tools/pageTools.ts`](src/tools/pageTools.ts) |
| The AI looks at the truck, and you see the picture it got | Images in tool results | [`src/tools/pageTools.ts`](src/tools/pageTools.ts), [`src/app/lens.ts`](src/app/lens.ts) |
| Booking waits for your click | `approval`, effect `ask` | [`src/tools/approval.ts`](src/tools/approval.ts) |
| A discount waits for the dispatcher | `approval`, effect `cosign`, and approval tokens on the server | [`src/desk`](src/desk), [`server/app.ts`](server/app.ts) |
| A photo of a room becomes a list of furniture | `attachments` | [`src/app/Chat.tsx`](src/app/Chat.tsx) |
| With the server, Claude and ChatGPT can price a move without opening the page | An MCP server that `discoverMcpServer` finds | [`server/mcp.ts`](server/mcp.ts) |
| The replay with no AI account | The SDK's own chat and tool loop, on a `ProviderSession` that follows a script | [`src/app/replayClient.ts`](src/app/replayClient.ts) |

## Three ideas behind it

**The visitor's AI is trusted exactly as much as the visitor.** The model runs on their account, so they can make it say anything. It may ask for whatever it likes, and it can never set a price. The server takes only what is moved and where, packs it again with the same engine, prices it and signs the quote. A booking is refused when its price is not the signed one, and a discount exists only against a one time token the dispatcher's approval issued. [`server/app.test.ts`](server/app.test.ts) holds the attempts to get around that.

**A visitor who comes from an AI assistant most likely has an account there.** The page reads which one sent them, from [`ai-referrer-list`](https://www.npmjs.com/package/ai-referrer-list), a small open list I maintain. Someone who arrives from ChatGPT reads "ChatGPT sent you. Keep going with it here" ([try it](https://mhad2021.github.io/will-it-fit/?utm_source=chatgpt.com)). These are the visitors most likely to connect their AI to a site, and most sites greet them like anyone else.

**The replay cannot lie.** Only the model is a script. The chat, the tool loop, the approval cards, the packer and the prices are the real ones, and each scripted answer reads its numbers from the load. It says that it is a recording, on the chat and on the bill.

## How it packs

The packer is written for this page, in [`src/engine`](src/engine), with no library. It loads the way a crew does: from the cab wall to the door, heavy and wide things on the floor, boxes on top of them, mattresses on edge along the wall. An item goes down only where 70% of its base rests on something, and only if every item below it can carry the weight. It tries up to 32 sequences and keeps the shortest load in the smallest truck that takes everything.

- 68 kinds of things with typical sizes and weights, 8 sets such as a king bed, and four trucks. Anything else gets a crate of the size you give.
- A two bedroom home of 75 things fills 62% of a 20 ft truck. The limit is what a sofa or a dresser may carry on top, not the search.
- 95% of 400 random homes took under 120 ms on a shared machine with two cores.
- The same home always packs the same way, whatever order you name it in. That is what lets the server pack it again and come to the same price.

Each of the 68 things is drawn in code, with no model files and no images, and stretched to fill exactly the space the packer gave it.

![66 of the 68 things the page can draw](docs/furniture.jpg)

## Run it

Node.js 22.18 or later.

```bash
npm install
npm run dev        # http://localhost:4710, with the mover's server in the same process
```

The replay needs no account. To talk to your own AI, add [AI Wallet](https://tensorpass.app) to Chrome and connect an account in it.

```bash
npm test           # the packer, the prices, the desk and the server
npm run e2e        # the page in Chromium, with a played wallet (npx playwright install chromium)
npm run lint && npm run typecheck && npm run build
```

`node film/film.mjs` films the replay above, frame by frame. `node dev/serve.mjs` serves the truck on its own at `/dev/scene.html`, and `node dev/check.mjs` checks what the scene promises the page. The scripts take Playwright's browser, or the one `CHROMIUM` names.

## Put it online

**GitHub Pages.** Set Pages to "GitHub Actions" in the repository's settings and push. No server runs there, so the page plays the mover's desk itself, under the same rules, and says so. It shows how the desk behaves and protects nothing.

**Cloudflare.** `npm run build && npx wrangler deploy` puts the page, the desk and the MCP server on one Worker with one Durable Object. Nothing has to be created first. `npx wrangler secret put DESK_PIN` closes the dispatcher's desk to anyone without the PIN.

**Site key.** With a free [TensorPass site key](https://plan.tensorpass.app) in `VITE_TENSORPASS_SITE_KEY` at build time, a visitor with no AI account gets a few free answers. For GitHub Pages, put it in the repository variable `TENSORPASS_SITE_KEY`.

## What it is not

- A mover. Nothing is charged and no truck comes. The rates are made up, in the range US movers charge ([`rateCard.ts`](src/engine/rateCard.ts)).
- Exact on the road. The miles are estimated from the coordinates of 150 cities, within 10% on 8 of the 9 routes in the tests. A road through the Rockies runs longer.
- Ready for the public internet as a real desk. Without a PIN you play the dispatcher for your own requests, and there is no rate limit.

## Notes from building on AI Connect 0.1.26

- When `requestCosign` throws, the model reads only that the request could not be sent, so it cannot put right a mistake such as asking for 40%. A rule with `when` that sends a mistaken call to the tool instead gives the model the reason ([`approval.ts`](src/tools/approval.ts)).
- `@tensorpass/aiconnect/approval-token` runs on Cloudflare Workers with `nodejs_compat`. I did not find that in the README.
- A page can hand `AiChatInline` a scripted `ProviderSession`, which made an honest replay possible: the approval cards and the tool loop in it are the SDK's own.

## Credits

Built with [Claude](https://claude.com/claude-code), which wrote most of the code. [three.js](https://threejs.org) draws the truck (MIT). The typefaces are Big Shoulders Display, Archivo and Courier Prime (SIL Open Font License) and Permanent Marker (Apache License 2.0), served by [Fontsource](https://fontsource.org).

Apache License 2.0. See [LICENSE](LICENSE).
