# Sugumwah: Personal Internet

Clean flat-file repository ready to upload directly to GitHub.

## File Manifest

### New Files
- `WebsiteStudio.tsx`: Three-panel admin Website Studio (graphics library, custom image/SVG/GIF/WebP & font uploads, favorites, folders, presets, layers, background customization, typography & custom pixel cursors, visual effects, animation editor, CSS/HTML editors, live real-page preview, undo/redo, autosave drafts, keyboard shortcuts, context menu, publish/revert)
- `WebsiteStudio.css`: Coastal blue three-panel studio layout, toolbar, asset grid, preview stage, and context menu styles
- `PublicPagePreview.tsx`: Live preview renderer displaying the actual Sugumwah header, asymmetric Homepage, Gallery with published albums, Book & Quill Diary, and Messaging inside Website Studio
- `studioAssets.ts`: Built-in inline SVG and pixel-art graphics library (pixel art, glitter, 88x31 badges, retro icons, dividers, frames, seamless patterns, textures, Y2K chrome, and pixel cursors)
- `SiteOverlays.tsx`: Live published overlay renderer supporting custom backgrounds, texture overlays, `@font-face` typography, custom cursors, blend modes, clip shapes, animations, visual effects, and sandboxed `<iframe sandbox="">` isolation for custom HTML
- `studioSanitize.ts`: Shared browser/Express/Worker sanitizer for HTML, CSS, uploaded SVGs, URLs, Spotify embeds, effects, animations, backgrounds, typography, and studio configs
- `Diary.tsx`: Minecraft Book & Quill inspired diary UI (parchment spread, page turns, auto-pagination, entry index, save/edit/delete; quote: `"if only there was language that could express my love for you"`)
- `Diary.css`: Parchment, leather frame, pixel typography, and page-turn styles with coastal blue outer shell
- `Messenger.tsx`: Private two-account messaging (`sugupa` = Arlene cat PFP, `suguma` = Tiki dog PFP) with read receipts, presence, emoji picker, message delete, and image sharing
- `Messenger.css`: Coastal blue messenger card, bubble, presence dot, and emoji grid styles
- `PhotoStudio.tsx`: Browser-side Canvas studio (Polaroid Maker, Photo Editor, Scrapbook Maker, Photo Strips, PNG/JPG export)
- `PhotoStudio.css`: Coastal blue photo studio layout, stage, and controls styles
- `migration_001_diary.sql`: Non-destructive D1 migration for `diary_entries`
- `migration_002_messaging.sql`: Non-destructive D1 migration for `messaging_auth`, `chat_sessions`, `chat_messages`, and `chat_presence`
- `migration_003_studio.sql`: Non-destructive D1 migration for `site_studio_configs` and `site_studio_revisions`
- `migration_004_studio_assets.sql`: Non-destructive D1 migration for `studio_assets` and `studio_presets`

### Modified Files (compared to original backup)
- `App.tsx`: Coastal blue palette (`#00b4d8`, `#ade8f4`, `#023e8a`), asymmetric personal Homepage layout with 3 primary destinations (Gallery, Diary, Messaging), `sugumwah-site-root` wrapper, persistent Spotify player mounted across **all** routes including `/admin`, Arlene (`sugupa`'s cat) and Tiki (`suguma`'s dog) corner pets with exact popup quotes, published `SiteOverlays` on editable pages, preserved Gallery/Albums/Lightbox, and new routes
- `Admin.tsx`: Coastal blue Archive Manager and authenticated tab bar (`Archive Manager` | `Website Studio`) passing live published albums and Spotify embed URL into `WebsiteStudio`
- `api.ts`: Added Diary, Messaging, Website Studio, and studio asset/preset upload API client functions
- `index.html`: Loads `VT323` only (for the Book & Quill Diary and pet popup) and updated meta description
- `index.css`: Coastal blue CSS variables, preserved monospace font stack, dot-grid desk, zine card offset shadow, pixelated pet companion styles, and studio animation/effect keyframes respecting `prefers-reduced-motion`
- `metadata.json`: Updated app description
- `README.md`: Updated manifest, migration 004 command, Cloudflare preservation notes, and PBKDF2-SHA256 secret instructions
- `schema.sql`: Appended `CREATE TABLE IF NOT EXISTS` statements for Diary, Messaging, Website Studio, `studio_assets`, and `studio_presets` (existing `albums`, `photos`, `settings`, `admin_auth`, `sessions` untouched)
- `server.ts`: Added Diary, Messaging (salted PBKDF2-SHA256), Website Studio, `GET /api/public/studio/assets/:id` (with `nosniff` and SVG sandbox CSP), and admin-only CSRF-checked asset/preset CRUD routes (with SVG sanitization and font magic-byte verification)
- `tsconfig.json`: Added `"public"` to `"exclude"`
- `types.ts`: Added Diary, Messaging, Website Studio, effects, animation, background, typography, asset, and preset TypeScript types
- `urls.ts`: Added `isSafeChatImageUrl` validator
- `worker.ts`: Mirrored Express API routes for Cloudflare Workers + D1
- `wrangler.toml`: Added comments documenting `MESSAGING_PASSWORD_HASH` and `MESSAGING_PASSWORD` secrets (all bindings preserved; keep your live D1 `database_id`)
- `.env.example`: Added `MESSAGING_PASSWORD_HASH=` and `MESSAGING_PASSWORD=` placeholders

### Unchanged Preserved Files
- `.gitignore`
- `main.tsx`
- `package.json`
- `vite.config.ts`

### Required Image Assets (only files kept in `public/assets/aistudio/`)
- `public/assets/aistudio/pixel_cat_32945147.png` (Arlene, `sugupa`'s cat)
- `public/assets/aistudio/pixel_dog_5996eda2.png` (Tiki, `suguma`'s dog)

## Cloudflare Configuration To Preserve

**Important:** The original uploaded backup's `wrangler.toml` had `database_id = "REPLACE_WITH_YOUR_D1_DATABASE_ID"`. Do **not** overwrite your live project's `wrangler.toml` with that placeholder. Keep these values from your live Cloudflare project:
- `[[d1_databases]]`: `binding = "DB"`, `database_name = "sugumwah-db"`, and your real **`database_id`**
- `[assets]`: `directory = "./dist"`, `binding = "ASSETS"`, `not_found_handling = "single-page-application"`
- `[vars]`: `ADMIN_USERNAME` (default `"sugumwah"`)
- Existing Cloudflare Secrets: `ADMIN_PASSWORD`, `SESSION_SECRET`

## Applying D1 Migrations (Non-Destructive)

Back up first, then run these four additive migrations (no `DROP`, `DELETE`, `ALTER`, or `TRUNCATE` statements):

```bash
npx wrangler d1 export sugumwah-db --remote --output=backup.sql
npx wrangler d1 execute sugumwah-db --remote --file=./migration_001_diary.sql
npx wrangler d1 execute sugumwah-db --remote --file=./migration_002_messaging.sql
npx wrangler d1 execute sugumwah-db --remote --file=./migration_003_studio.sql
npx wrangler d1 execute sugumwah-db --remote --file=./migration_004_studio_assets.sql
```

## Messaging Password Secret (Salted PBKDF2-SHA256)

Option A (pre-hashed, preferred):

```bash
node -e '
const crypto = require("node:crypto");
const pw = process.argv[1];
if (!pw || pw.length < 6) throw new Error("Provide a password (6+ chars)");
const salt = crypto.randomBytes(16).toString("hex");
crypto.pbkdf2(pw, Buffer.from(salt, "hex"), 100000, 32, "sha256", (err, key) => {
  if (err) throw err;
  console.log(`pbkdf2-sha256$100000$${salt}$${key.toString("hex")}`);
});
' "your-shared-password"
```

```bash
npx wrangler secret put MESSAGING_PASSWORD_HASH
```

Option B (compatible fallback): `npx wrangler secret put MESSAGING_PASSWORD` automatically derives and stores a random-salted PBKDF2-SHA256 hash inside `messaging_auth` (and re-hashes automatically if rotated).

## Build & Deploy

```bash
npm install
npm run build
npx wrangler deploy
```

## Local Development

```bash
npm install
npm run dev
```
