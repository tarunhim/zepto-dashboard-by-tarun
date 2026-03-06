# Zepto Days Dashboard

Next.js dashboard for exploring Zepto order history from a live session or raw JSON import.

## Features

- Login with a full Zepto order cURL copied from DevTools
- Minimal login with only `accessToken` as the required field
- Optional compact cookie-header login
- Signed HTTP-only session cookie in the app
- Server-side fetch against Zepto's order gateway with pagination until historical end
- Fallback raw JSON import when private APIs move
- Spend analytics by day, week, month, and year
- Searchable order history and top-item views

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

## Environment variables

- `SESSION_SECRET`
- `ZEPTO_ORDER_API_URL`
- `ZEPTO_ORDER_MAX_PAGES` default `500`
- `ZEPTO_APP_VERSION`
- `NEXT_PUBLIC_DATA_MODE`

## Recommended login flow

1. Open Zepto while logged in.
2. In DevTools Network, open the order-history request.
3. Use `Copy as cURL (bash)`.
4. Paste that cURL into the app.

If you want the reduced form instead, paste only `accessToken` into the minimal-fields tab.

## Terminal probe

Probe the gateway with a copied cURL:

```bash
ZEPTO_ORDER_CURL="curl 'https://bff-gateway.zepto.com/api/v2/order/?page_number=1' ..." node scripts/probe-zepto-session.mjs
```

Or probe with only an access token:

```bash
ZEPTO_ACCESS_TOKEN='...' node scripts/probe-zepto-session.mjs
```

## Notes

- Zepto's order APIs are private and can change.
- Pagination stops only when `endOfList: true`, no new orders appear, or the safety cap is reached.
- If the live gateway path stops working, use the JSON import tab.
- No database is used.
