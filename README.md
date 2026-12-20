# Flyer Studio — Open Agentic Web Challenge entry (MVP)

An open agentic website for a real small-business service: flyer design for
neighborhood shops. A visitor (or their agent) describes the shop in plain
words; the front agent drafts a flyer with live preview, revises it, quotes
printing from a published price list, and — after explicit confirmation —
hands the job to the partner Neighborhood Print Shop agent network.
A free conformance checker for other entrants is bundled as a community tool.

## What's here
- `index.html` / `styles.css` / `app.js` — page, live preview, chat UI, BYOK settings.
- `agent-manifest.json` — public index of the agent network (spec-required).
- `flyer_studio.network.json` — resolved, data-only network definition (JSON form of HOCON).
- `flyer_studio.hocon` — authoring source, kept in sync with the JSON.
- `site-actions.js` — the site's operations as agent actions
  (`get_studio_state`, `draft_flyer`, `revise_flyer`, `quote_print`,
  `place_print_order` = irreversible, always confirmed in a dialog).
- `runtime/runtime.js` — minimal browser runtime written for this entry:
  loads + validates manifest/network, offers actions as `website_*` tools,
  runs the front agent on the visitor's own LLM key (OpenAI-compatible,
  default Mozilla Otari). **No key → deterministic demo mode** running the
  same actions, so judges see the full flow without an account.
- `print-partner/` — partner print shop network (manifest + network JSON).
- `checker.html` / `checker.js` — conformance checker community tool.
- `bridge/`, `.well-known/`, `agent-mcp.json`, `links.json` — discovery/bridge files.
- `tools/self_check.mjs` — local conformance self-check + demo-flow test.

## Local preview
```shell
cd open-agentic-web
python3 -m http.server 8080   # then open http://127.0.0.1:8080/
node tools/self_check.mjs     # 20 checks: files, validator, checker score, demo flow
```
Click the sample buttons, or type a brief. To try real LLM chat, open
"⚙ AI model settings", paste your own Otari/OpenRouter key (tab-only, never stored).

## Deploy (GitHub Pages)
Push this folder to a public repo (e.g. `paxlhu/flyer-studio`), enable
Settings → Pages → deploy from branch. Note: GitHub Pages does not send
`Access-Control-Allow-Origin` on all files in every setup — verify CORS on
`agent-manifest.json` after deploy; if missing, use a host that allows
headers (Netlify/Cloudflare Pages with a `_headers` file:
`/*  Access-Control-Allow-Origin: *`).

## Conformance status (2026-12-20, official scripts run with user approval)
- Own self-check: **20/20 pass**; checker tool scores this site **100/100**;
  demo flow brief → revise → quote ($78 for 500×A5 double-sided) → print
  handoff verified headlessly and over local HTTP.
- Official `build_network.mjs --check`: **PASS** (exit 0, no warnings).
  Fixes made: `flyer_studio.hocon` was a stub — rewritten as the full
  JSON-form source mirroring the network (incl. `metadata.sample_queries`
  matching the manifest and a `cruse` block); then ran the official build
  to regenerate `flyer_studio.network.json`, `agent-mcp.json`,
  `.well-known/nsdeploy*.json`, `bridge/action-bridge.html` and
  `bridge/agent-manifest.json`. Note the build ran against the official
  runtime dir (`--runtime`); our own `runtime/runtime.js` is unchanged.
- Official `conformance/check_site.mjs` (local serve via official
  `serve_site.mjs`): **all 21 file checks PASS** (S1–R1; only WARN is
  S2 http-on-localhost, expected pre-deploy). R1 confirms the reference
  runtime loads the network and starts at the front agent.
- Page check (P1–P6) **could not run in this environment**: headless
  Chrome refuses to start here (check-side error, exit 2 — not a site
  failure). Prepared for it: `data-agent-check` marks on chat input/send
  and API-key field, `<link rel="agent-manifest">`, OpenAI-format model
  requests carrying the published instructions + `website_*` tools, and
  a native `confirm()` gate on the irreversible print order. Re-run the
  full check (no `--files-only`) against the deployed HTTPS URL from a
  machine with working Chrome before submitting; judges run the same
  script. Real-model request was skipped (no Otari key set).

## Still missing before submission (target 2027-01-08, deadline 2027-01-12 00:00 Beijing)
1. ~~User: claim free Mozilla Otari credits~~ voucher fully redeemed
   (2026-12-20); Otari is optional — submit without the Otari email field,
   demo mode + BYOK cover judging.
2. Deploy to a public HTTPS URL — BLOCKED 2026-12-20: GitHub connector
   (account paxlhu) cannot create repositories (403, integration limit) and
   has no Pages-enable tool. User must create a public empty repo
   `flyer-studio-agentic`, grant the Muse GitHub App access to it, and
   enable Settings → Pages → deploy from branch `main` / root. Then Noor
   pushes this folder, verifies the live URL + CORS, and re-runs checks.
3. ~~Official conformance check~~ file checks all PASS 2026-12-20; still
   re-run the full check incl. page check on the deployed HTTPS URL
   (Chrome unavailable in the build environment, see above).
4. Screenshots (≥1) of the live site.
5. English submission text (Noor drafts).
6. <2 min YouTube video narrated by the entrant personally (Noor writes the
   simple English script; user records and uploads).
7. Fill the Devpost submission form; user confirms before submitting.
