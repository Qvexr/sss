# Sugumwah — URL-Based Photography Archive

Flat-file repository (no nested source folders so files can be uploaded directly to GitHub).

## Files

- `index.html` — Entry HTML
- `main.tsx` — React root mount
- `index.css` — Minimal Tailwind v4 styles
- `App.tsx` — Public archive homepage, album pages (`DIGICAM` / `PHONE`), lightbox viewer (keyboard + swipe), fixed Spotify embed bar
- `Admin.tsx` — Private admin login / first-run setup and full dashboard (albums, photos, bulk URLs, reordering, publish toggle, preview mode, Spotify URL)
- `api.ts` — Frontend API client (`credentials: 'include'`, `X-Requested-With: sugumwah`)
- `types.ts` — Shared TypeScript interfaces
- `urls.ts` — Image URL validator (blocks unsafe schemes, warns on non-direct links) and Spotify playlist embed parser
- `schema.sql` — Cloudflare D1 / SQLite database schema
- `worker.ts` — Cloudflare Workers production backend (D1 + Web Crypto PBKDF2-SHA256 + revocable session cookies)
- `wrangler.toml` — Cloudflare Workers + D1 binding config
- `server.ts` — Local / Node.js Express server using `node:sqlite` with the exact same `schema.sql` and API contract
- `package.json`, `tsconfig.json`, `vite.config.ts`, `metadata.json`, `.env.example`, `.gitignore`

## Cloudflare D1 + Workers Deployment

1. Install Wrangler CLI and log in:
   ```bash
   npm install -D wrangler
   npx wrangler login
   ```
2. Create the D1 database:
   ```bash
   npx wrangler d1 create sugumwah-db
   ```
   Copy the returned `database_id` into `wrangler.toml`.
3. Apply the schema:
   ```bash
   npx wrangler d1 execute sugumwah-db --remote --file=./schema.sql
   ```
4. Set required secrets (never commit passwords to GitHub):
   ```bash
   npx wrangler secret put ADMIN_PASSWORD
   npx wrangler secret put SESSION_SECRET
   ```
5. Build the frontend and deploy the Worker:
   ```bash
   npm run build
   npx wrangler deploy
   ```

## Local Development

```bash
npm install
npm run dev
```

Set `ADMIN_PASSWORD` in `.env` (see `.env.example`) or leave it empty on first run to claim the password for username `sugumwah` at `/admin`.
