# Route review • V3.1

Use Node 22. After `npm ci`, put the licensed browser key, its security code and the Web Service key in ignored `.env.local` (VITE_AMAP_KEY, VITE_AMAP_SECURITY_CODE, AMAP_WEB_SERVICE_KEY). Run `npm run candidate`, then open http://127.0.0.1:19031/. The candidate build disables dotenv and the usual VITE_ client prefix. Only the browser key is returned to the SDK. Never publish the loopback server.

The local server accepts only predefined synthetic pairs, three modes, same-origin GETs and a per-process cookie. It shares promises for 30 minutes in RAM, with up to 36 direction lookups per process including retries. Map configuration and SDK proxy calls share a separate 500-request ceiling with route requests. Restarting resets both. These are safeguards for local review, not a public service quota. No Google or model endpoints are served.

The scenario clock is December 5–6, 2026. Public transport requests use the next matching weekday and local time. Road and walking shapes are current queries. The replay of a 28 to 40 minute drive is synthetic. Dashed intercity links show itinerary relationships, not tracks. The public build has no route service or redistributed route archive. Normal account mode uses the existing route service.

With Playwright and Chrome installed, run `node tests/browser/real-route.cjs` locally while the candidate runs. Optionally set WAYLINE_PLAYWRIGHT_MODULE to Playwright's absolute module path and WAYLINE_SCREENSHOTS to an existing local directory. The test compares directed edges from actual AMap overlays with the response at six decimals, checks alternatives, interrupts one walking lookup and retries. It uses real provider quota. CI runs offline journeys against a separate Vite preview on port 4173, without any supplier credentials.

## Local GeoHUB comparison

For the light route views at `/?route=A` and `/?route=B`, set
`WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE` in the build process environment to
a published GeoHUB style ID (32 hexadecimal characters). This value is visible
in the browser. Never use an API key or security code for this setting.
The local build ignores dotenv files. Add `&basemap=stock` to compare the
original map and label density at the same bounds. An unset or malformed ID
keeps the original style. Night, the main workspace and public builds do not
opt in. After editing the style in GeoHUB, publish it there and verify a
fresh map load before comparing. Publishing a style does not deploy Wayline.
