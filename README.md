# Mohamed's Website

Five-page static GitHub Pages site: portfolio/about, Gemini-based AI assistant, NYC Schools Forum, games collection and YouTube browser.

## Deploy the update

1. Back up or commit the existing repository before replacing files.
2. Extract this archive and upload the **contents** (not the enclosing folder) to the root of the existing GitHub Pages repository.
3. Replace the five existing HTML files and add the complete `assets/` directory. Preserve any other files not included in your original backup.
4. Commit, let GitHub Pages deploy, then reload the site. A hard reload can clear stale CSS/JS from the old deployment.
5. Test each page, particularly the AI assistant, forum settings and posting, and YouTube search/player/comments on the published GitHub Pages origin.

No build system or new API secret is required. This is still a static site.

## Structure

- `index.html`, `ai.html`, `forum.html`, `games.html`, `youtube.html`: page content and accessibility markup.
- `assets/css/style.css`: shared design tokens, header/nav, layout, cards, dialog shell, cursor and responsive rules.
- `assets/css/{ai,forum,youtube}.css`: specialized UI styling loaded only by its page; home and games use the common sheet only.
- `assets/js/main.js`: shared header, active navigation, visual-effects preference and demand-driven custom cursor.
- `assets/js/{ai,forum,games,youtube}.js`: page-specific behavior loaded only when required.
- `tests/smoke-test.cjs`: deterministic offline checks using lightweight DOM stubs. Run `node tests/smoke-test.cjs` from this directory. This is not a full browser or network integration test.

### Making changes

- Add or rename navigation links in the `navItems` array in `assets/js/main.js`. Each page's `data-page` attribute marks its active navigation item.
- Change shared colors, typography, radius and spacing in the `:root` section of `assets/css/style.css`.
- Change AI settings and backend URL in `assets/js/ai.js`.
- Change the forum connection in `assets/js/forum.js`. The existing client-side Supabase configuration was retained; database security still depends on Supabase row-level security policies.
- Change the YouTube Worker URL in `assets/js/youtube.js` (look for `API_BASE`). The supplied URL is configured as `https://youtube-api.mappinggerman04.workers.dev`. HTTPS is normalized if the scheme is accidentally omitted. Keep the API key as a Cloudflare Worker secret, not in this repository.

### Visual effects

Full mode preserves the rainbow header and cyan cursor. Low mode pauses the RGB animation, uses the native cursor, and reduces nonessential animations. The preference is saved locally and shared across all pages. Reduced-motion preferences and touch input are respected; normal scrolling and browser text controls remain available.

## Validation

JavaScript syntax checked with Node; HTML checked for duplicate IDs, local stylesheet/script links, and a single shared header. Offline interaction checks cover navigation on all pages, the persistent low-effects toggle, cursor settling, mocked YouTube search/watch/comments, and the game confirmation dialog. No actual backend requests or Chromebook performance measurements were performed. Test production API calls on your deployed domain.
