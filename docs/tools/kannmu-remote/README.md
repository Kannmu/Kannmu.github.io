# Kannmu Remote

This standalone tool page is a **development preview**, not a controller or a distribution endpoint. The canonical routes are `/tools/kannmu-remote/` (English), `/tools/kannmu-remote/zh/` (Simplified Chinese), and `/tools/kannmu-remote/llms.txt` (plain-text context). The **Check host downloads** link jumps to the real availability status on the same page. Until a verified installer is publicly published, the page must not fetch a release feed, offer a package URL, or start a download. There are no session inputs, release feeds, or WebMCP actions.

## Ownership and update workflow

- Public routes use the shared `standalone-tool` layout, the shared guide, and one [bilingual content include](../../../src/render/static-tools/shells/kannmu-remote.js). Update test status in [the tool data](../../../src/data/site/kannmu_remote.yml); the facts are used by both routes and the machine context. Register directory copy in [the tools manifest](../../../src/data/site/tools.json) and actions the visitor can actually take in [the guide](../../../src/data/site/tool_guides.yml).
- The current private Rust host, browser controller, signaling Worker, protocol and validation ledger live together at `local/tools/kannmu-remote/` in the **primary** KannmuSite worktree. This is a separate, ignored Git checkout, not a submodule or Astro input. In an isolated worktree, set `KANNMU_LOCAL_ROOT` to the primary worktree's `local/` rather than copying the development tree. Follow the private project's own README for local hardware development.
- Build the site normally with Astro. This app uses a maintained Astro shell: do not send its private Vite dev bundle, native programs, signing keys, traces or installation files to `docs/`. Do not deploy the private Worker from the static site task.
- The directory cover is a capture of the real preview's work area at the time of this publication; it is not a screenshot of a remote session. Refresh it from the real page if the work area changes, and register bilingual alt text in [the cover manifest](../../../src/data/site/directory_covers.json).

## Acceptance

Follow the [shared tool checks](../../../scripts/tools/README.md#校验与上线), then run `python -B scripts/tools/kannmu-remote/smoke.py --site <built-site>`. Both languages and both themes must be readable at desktop and 360 px widths; the shared guide must be keyboard operable; the content must be readable without JavaScript. Until real end-to-end gates pass, the built shell must neither perform a connection nor ship any controller or distribution artifacts.
