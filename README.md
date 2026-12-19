# Mohamed's Website 2.1

Six-page static GitHub Pages site: homepage, Gemini AI assistant, NYC Schools Forum, games collection, YouTube browser and central Settings.

## Deployment

1. Commit or back up the current repository.
2. Extract this ZIP and upload the **contents**, not the enclosing folder, to the repository root. Replace the five old HTML files, add `settings.html`, and replace the complete `assets/` directory. Existing unrelated files can stay.
3. Commit and wait for GitHub Pages deployment to complete. The asset URLs use `?v=2.1` to avoid stale cached CSS/JS. Hard refresh if needed.
4. Verify the following: all six header links, settings panels, switching effects modes, AI chats and preference changes, forum username editing/feedback, and YouTube search and playback.
5. No changes to either Cloudflare Worker or Supabase database are required.

## Structure

- `assets/css/style.css`: common design, transparent surfaces, RGB header and notifications, glowing quotes, game-case cards, responsive navigation, cursor and transitions.
- `assets/css/{ai,forum,youtube,settings}.css`: page-specific styling.
- `assets/js/main.js`: one shared header, active navigation, cursor, visual-effects and page appearance preferences.
- `assets/js/{ai,forum,games,youtube,settings}.js`: page-specific functionality.
- `assets/js/forum-account.js`: shared Supabase public client and profile/feedback actions, used by forum and settings.
- `tests/smoke-test.cjs`: offline tests, run `node tests/smoke-test.cjs`.

## Central settings

Settings controls appearance, custom cursor, homepage quotes, AI features and default thinking level, forum post ordering/account/feedback, game cover size and YouTube default sorting. Existing AI settings and forum session are preserved. Forum account management requires an existing profile; a new visitor should first choose a username on the forum. The settings page will not silently sign in new anonymous users. Backend profile and feedback changes go to the existing Supabase project; all ordinary preferences are saved locally. Existing database policies remain responsible for access control.

Full effects restores transparency, limited backdrop blur, glow and animation. Low effects keeps the content and navigation but pauses the header animation, uses the native cursor and reduces expensive effects. Reduced-motion preferences are respected. Cross-document page transitions require a browser that supports the View Transition API; others use straightforward navigation.

## Validation

Node syntax checks; HTML IDs and referenced files verified; mocked tests cover all six navigation states, cursor settling, preference persistence, sidebar, forum profile/feedback, YouTube watch/comment flow and game confirmation. Real-browser visual checks, live remote services and Chromebook performance are not verified here.
