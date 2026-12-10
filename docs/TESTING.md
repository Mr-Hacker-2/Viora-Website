# Testing Viora

Two separate suites, one per repository. Neither suite calls a live AI provider, a live search provider or a real
Backblaze bucket. See [ARCHITECTURE](./ARCHITECTURE.md) and [API](./API.md) for the code these tests cover.

## 1. Commands

| Goal | Command |
| --- | --- |
| Frontend suite | `cd Viora-Website && npm test` (runs `node --test tests/*.test.mjs`) |
| One frontend file | `cd Viora-Website && node --test tests/test-route.test.mjs` |
| One frontend test by name | `cd Viora-Website && node --test --test-name-pattern "Smart Response" tests/*.test.mjs` |
| Backend suite | `cd Viora-auth && npm install` once, then `npm test` (runs `node --test tests/*.test.mjs tests/*.test.js`) |
| One backend file | `cd Viora-auth && node --test tests/response-level-api.test.mjs` |
| Routing eval | `cd Viora-Website && npm run eval` |
| Live model eval | `cd Viora-Website && npm run eval:ai` (needs the variables in section 6) |

Node 20 or newer is required (`"engines": { "node": ">=20" }` in `Viora-auth/package.json`). The frontend has no
dependencies; the backend has one (`@simplewebauthn/server`), so run `npm install` in `Viora-auth` first.

## 2. Current results

Measured on 2026-12-10 with Node 24 in this workspace:

| Suite | Files | Tests | Pass | Skipped | Fail |
| --- | --- | --- | --- | --- | --- |
| Frontend | 56 | 500 | 500 | 0 | 0 |
| Backend | 45 | 454 | 449 | 5 | 0 |

The five skipped backend tests need `ffmpeg`, which this workspace does not have: two in `tests/voice-api.test.mjs`
and three in `tests/voice-transcribe.test.mjs`. `tests/passkeys.test.mjs` also skips its lifecycle test when
`@simplewebauthn/server` is missing; with the dependency installed it runs.

## 3. What the frontend suite covers

All files are `Viora-Website/tests/*.test.mjs`. Most of them read a page or module as text and assert on its
structure; a smaller number import the module and call it.

| Area | Example files | What is checked |
| --- | --- | --- |
| Chat page wiring | `app-script.test.mjs`, `router.test.mjs`, `smart-response.test.mjs` | The inline module parses, the four Smart Response levels are wired, `responseLevel` is sent twice (main request and continuation), research mode is sent |
| Routing and capabilities | `router.test.mjs`, `caps.test.mjs` | Assistant choice, fallbacks, health breaker, attachment capability rules |
| Home and extension view | `home-views.test.mjs`, `landing.test.mjs` | Landing home, scoped styles, prompt handoff, marketing page behind Viora Extension |
| `/test/app` page | `test-route.test.mjs` | `/test/app` is a thin copy of `app.html`: four allowed head lines, no lost lines, identical inline module, no redirect to production |
| Humanizer | `humanize-prompt.test.mjs`, `humanize-post.test.mjs`, `humanize-chunks.test.mjs`, `humanize-stats.test.mjs`, `humanize-analysis.test.mjs` | Prompt controls, cleanup, chunking, fact checking, writing analysis, no detector claims |
| Research and sources | `research-static.test.mjs`, `sources.test.mjs` | Endpoints used, safe link rendering, citation index checks |
| Planner and notebooks | `planner-*.test.mjs`, `notebooks-*.test.mjs` | Pages, persistence calls, deletion confirmation, auto-save |
| Voice and media | `voice-*.test.mjs`, `media.test.mjs` | Recording flow, limits, WAV/MP3 handling, attachment validation |
| Layout and accessibility | `sidebar-layout.test.mjs`, `viora-orb.test.mjs` | Rail width, focus order, reduced motion, control sizes |
| Admin UI | `admin-*.test.mjs`, `labs-cms-ui.test.mjs` | Pages call the admin routes and render real data only |

## 4. What the backend suite covers

All files are `Viora-auth/tests/*.test.mjs` (plus `stream-completion.test.js`). Most start `server.js` as a child
process with a local mock AI provider, then call the HTTP API; storage-dependent tests use local fakes instead of a
real bucket.

| Area | Example files | What is checked |
| --- | --- | --- |
| Auth and sessions | `auth-flow.test.mjs`, `password-auth.test.mjs`, `auth-integration.test.mjs`, `account-security.test.mjs` | Google mock, password hashing, recovery, session version, suspended accounts |
| Passkeys | `passkeys.test.mjs` | Options and verification with `@simplewebauthn/server` |
| Chat reliability | `chat-reliability.test.mjs`, `chat-storage-outage.test.mjs`, `stream-completion.test.js` | Model fallback, empty streams, reasoning-only streams, storage outage behaviour |
| Think Mode | `think.test.mjs`, `think-api.test.mjs` | Plan, guide, budget, reasoning removed from the stream, review and repair |
| Smart Response levels | `response-level.test.mjs`, `response-level-api.test.mjs` | Budget table, wait, review only at Max/Ultra, continuation never reviewed, event reports the budget sent |
| Humanizer | `humanize-api.test.mjs`, `humanize-control.test.mjs` | Draft extraction, limits, fact preservation, retries |
| Research | `web-search.test.mjs`, `research.test.mjs`, `deep-research.test.mjs` | Provider fallback, deduplication, relevance, job lifecycle, cancellation |
| Plugins | `plugins.test.mjs`, `github-agent.test.mjs` | Catalogue, OAuth state, confirmations, new read-only GitHub actions |
| Credits | `credits-api.test.mjs`, `credits-service.test.mjs`, `premium-credits.test.mjs` | Charging, refunds, duplicate request ids, rolling window |
| Motion, voice, planner, labs, storage | `motion.test.mjs`, `voice-*.test.mjs`, `planner-api.test.mjs`, `labs-cms.test.mjs`, `b2-*.test.mjs`, `backup.test.mjs` | Feature routes, provider fallback, limits, admin storage behaviour |

## 5. `/test` guard

`tests/test-route.test.mjs` is the rule that keeps the test page honest:

- `/test` must keep every line that `app.html` has.
- It may add only four lines: `<base href="/">`, the test title, `noindex`, and `/test/new-look.css`.
- The inline chat module must be identical in both pages.
- `/test` must not redirect to production.

A change made only in `/test` therefore fails the suite until it is copied to `app.html`, or the rule is changed
deliberately.

## 6. Evals

| Runner | Command | What it needs | Output |
| --- | --- | --- | --- |
| Routing eval | `npm run eval` | Nothing | Compares `evals/cases.json` against the current router and the legacy router, saves `evals/results/latest.json`, exits 1 if accuracy drops under the previous run with the same case set |
| Live model eval | `npm run eval:ai` | `VIORA_EVAL_URL`, `VIORA_EVAL_TOKEN`, optional `VIORA_EVAL_TIMEOUT_MS` | JSON report to stdout; exits 1 if a case does not complete or fails its checks |

`evals/ai.mjs` sends fixed synthetic prompts to a deployed `/api/chat`. It checks completion, required terms,
source presence and whether citation numbers point at a real returned source. It does not judge whether a citation
supports its claim. The URL and token are read from the environment and never printed.

`evals/quality.mjs` is the deterministic part of the quality evaluation. It runs 27 scenarios across 13 behaviour
areas (routing, search decision, follow-up, writing, Humanizer, memory, tool selection, chat titles, streaming,
suggestions), states a measurable goal per case, writes `evals/results/quality.json`, and exits 1 on a failed case or
a regression against the previous run of the same case set. `tests/quality-evals.test.mjs` runs the same suite inside
`npm test`, so a scenario cannot start failing unnoticed. It scores behaviour rules, not answer prose: prose quality
needs the live runner and human review. Run it with `npm run eval:quality`.

## 7. Limits of this testing

- No live provider call. Every backend test uses a local mock server, so a provider change can still break production
  without a test failing.
- Many frontend tests assert on source text (regular expressions over HTML/JS). They catch drift and missing wiring,
  not visual defects or runtime errors.
- No browser, layout, screen-reader or real-device test is part of either suite. Accessibility claims in the tests are
  static checks.
- The five `ffmpeg` tests do not run here; the NVIDIA voice fallback is therefore untested in this workspace.
- The suites do not test deploy configuration (Render variables, bucket permissions) or real Backblaze access.
- `npm run eval` is tuned to its own case file. Treat it as a regression guard, not proof of general routing quality.
