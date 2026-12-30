# Travel MCP Cloudflare Worker

Run a Cloudflare Worker locally to search flights, hotels and stays through MCP or JSON endpoints.

## Local setup

Use Bun 1.3.14 and Node.js 22. From the repository root, install the locked dependencies, check the TypeScript sources and run the offline entity-decoding test.

```bash
bun install --frozen-lockfile
bun run typecheck
bun run test
bun run dev
```

Keep the local server running. In another terminal, check `http://127.0.0.1:8787/health`. The MCP endpoint is `http://127.0.0.1:8787/mcp`. Searches can send requests to third-party services even when the Worker runs locally.

## Connect a client

```bash
codex mcp add travel --url http://127.0.0.1:8787/mcp
codex mcp get travel
```

For a client that uses a JSON configuration, set the server URL as follows.

```json
{
  "mcpServers": {
    "travel": {
      "url": "http://127.0.0.1:8787/mcp"
    }
  }
}
```

## Tools

- `health` - reports source availability.
- `search_hotels` - searches Google Travel hotel results.
- `search_flights` - searches Google Travel flight results.
- `search_airbnbs` - searches Airbnb stays in a map bounding box.
- `get_airbnb_details` - fetches details for an Airbnb `room_id`.
- `plan_trip` - combines flight and hotel search into a basic trip estimate.
- `resolve_location` - resolves city/airport text into known coordinates and airports.
- `process_dates` - normalizes trip start dates and durations.

Airbnb IDs must stay strings. They are larger than JavaScript's safe integer range, so clients should pass `"room_id":"879073972873372346"` rather than a JSON number.

## Quick MCP Smoke Test

Initialize:

```bash
curl -sS -X POST http://127.0.0.1:8787/mcp \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"curl","version":"0.1.0"}}}'
```

List tools:

```bash
curl -sS -X POST http://127.0.0.1:8787/mcp \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}'
```

## REST Endpoints

The Worker also keeps direct JSON endpoints for simple testing and integrations:

- `POST /hotels/search`
- `POST /flights/search`
- `POST /trip/plan`
- `POST /airbnbs/search`
- `POST /airbnbs/details`
- `POST /resolve/location`
- `POST /process/dates`
- `GET /health`
- `GET /health/extended`

## Data Sources

- Flights and hotels use Google Travel scrape queries.
- Airbnb search and listing details use Airbnb web payload parsing.
- No paid API keys are required.
- `/itinerary` is intentionally unsupported until there is a real free source. It does not return synthetic fallback data.

## Build and deployment

To bundle locally without publishing, run `bunx --no-install wrangler deploy --dry-run`. The entry point is [src/index.ts](src/index.ts). Review [wrangler.toml](wrangler.toml) before using the separate `bun run deploy` command, which publishes to your Cloudflare account. For a remote client, use the URL of your own deployment with the `/mcp` path.
