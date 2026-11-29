# KaagazBolo · कागज़ बोलो

**"Kagaz kahan rakha hai?" Bas boliye.**

KaagazBolo is a voice-first Hinglish app for elderly, low-vision and tremor users in India. Say where you kept an important paper and it remembers. Ask in your own words, *"Papa ke tax ke kagaz kahan hain?"*, and it reads the location aloud. Renewals are tracked and urgent ones are flagged.

> **Independence for elders.** They no longer need to call a son or daughter to find the LIC policy or the pension form. The family's paper memory lives in one app that listens and talks back in the language they actually speak.

Built for the Scaler x Wispr Flow **"India Runs on Voice"** hackathon, Round 2, track **Everyday access**.

| Demo data loaded | Semantic Hinglish query | 360px phone, disambiguation |
|---|---|---|
| ![Demo](docs/screenshots/desktop-demo.png) | ![Query](docs/screenshots/desktop-query.png) | ![Ambiguous](docs/screenshots/mobile-360-ambiguous.png) |

---

## Run it in one command (no API key needed)

```bash
git clone https://github.com/12ATHARAV/Wispr-flow-hakathon.git
cd Wispr-flow-hakathon
docker compose up --build
```

Open **http://localhost:8080**, tap **"Demo Data Load Karein"**, then tap any sample chip. That's the whole demo, under 30 seconds.

- No `.env` needed. Without a Gemini key the app shows *"Gemini key not set. Running in offline mode."* and uses a deterministic Hinglish matcher. Every showcase flow works offline.
- Port 8080 busy? `PORT=8090 docker compose up --build` (PowerShell: `$env:PORT=8090; docker compose up --build`).
- Data persists in the named volume `kaagaz-data` across restarts. `docker compose down -v` wipes it.
- Optional Gemini: `cp .env.example .env`, set `GEMINI_API_KEY` (and ideally `GEMINI_MODEL=gemini-2.5-flash-lite` on the free tier), then rerun.

## What it does

| Job | How |
|---|---|
| **Log a paper by voice** | "SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai" becomes **SBI Form 15H**, *Tax & Banking*, location badge **ALMIRAH › TOP SHELF › BLUE FOLDER**, plus 4–6 Hinglish aliases. It is read back aloud. |
| **Self-corrections** | "...kitchen ke drawer mein **red nahi blue** folder mein..." is stored as **Kitchen › Drawer › Blue folder**. |
| **Find by colloquial description** | "Papa ke tax ke kagaz kahan hain?" finds Form 15H through the alias *"Papa ke tax ke kagaz"* (highlighted on screen) and speaks the location. |
| **Never guess** | "Mummy ke kagaz kahan hain?" matches two papers, so it asks *"Do kagaz mile hain... Kaunsa chahiye?"* and shows big "Yahi wala" buttons. |
| **Renewals** | Deterministic date math in Asia/Kolkata: red when ≤ 30 days, a distinct hatched "Expired" state, nothing when there's no date. "Jaldi renew karein" can be read aloud. |
| **Hear everything** | Every confirmation and answer uses `speechSynthesis` (prefers a hi-IN voice, falls back to en-IN). "Dobara Sunein" replays it. |
| **Undo within 10 s** | A big "Galat? Undo karein" button with a visible 10-second countdown. |

## Using it with Wispr Flow

The main input is a large, auto-focused textarea. Wispr Flow (OS-level dictation) types straight into whatever is focused:

1. Open the app. The cursor is already in the big box.
2. Hold your Wispr Flow hotkey and speak Hinglish: *"Ration card kitchen ke drawer mein red nahi blue folder mein rakha hai"*.
3. Press **Enter** (or tap **Kagaz Log Karein** / **Kagaz Poochein**). Shift+Enter adds a new line.
4. Focus returns to the box after every answer, ready for the next sentence.

No Wispr Flow? The **Mic se boliye** button uses the browser's Web Speech API (hi-IN / en-IN toggle). Where unsupported, it says so and suggests dictation or typing.

## Accessibility decisions

- **Low vision:** Atkinson Hyperlegible body font (designed for low vision), body text ≥ 18px, every text/background pair ≥ **7:1** contrast (WCAG AAA), an **A+** toggle (100/115/130%), and zoom never blocked.
- **Tremor:** tap targets ≥ 56px, primary buttons ≥ 72px, ≥ 12px gaps, a double-tap guard (600 ms), no drag and no hover-only UI. Destructive actions use a large inline confirm.
- **Zero keyboard:** demo load, the sample chips, "Yahi wala", replay and undo all work by tap. The e2e suite runs this flow touch-only at 360px.
- **Screen readers:** an `aria-live` status banner, labelled controls, landmarks, Devanagari marked `lang="hi"`, and visible focus rings.
- **Motion:** `prefers-reduced-motion` turns off all animation.
- **Verified:** axe-core (wcag2a/aa/21aa/**2aaa**) reports zero violations in 5 app states; automated checks for target size, font size and 360px overflow.

Design direction is "paper and ink": warm paper background, near-black ink, one vermilion accent, 2px ink borders, hard offset shadows that press in, file-folder cards with category tabs, and label-maker location badges. Fonts are self-hosted, with no external requests.

## Architecture

```
React PWA (Vite, Tailwind v4)  ── POST /api/utterance {text, mode} ──►  Fastify (one container, one port)
  textarea / Wispr Flow / mic                                             1. Gemini: ONE call, strict JSON schema
  speechSynthesis readback                                                   (or offline matcher / mock)
  undo countdown, renewal UI                                              2. zod validation, unknown ids dropped
                                                                          3. shared engine: renewal math (IST),
                                                                             upsert, 10 s undo snapshot
                                                                          4. speech templated from STORED record
                                                                          5. JSON file store /data (atomic writes)
```

- `packages/shared`: zod schemas, a pure deterministic `documentEngine` (dates, urgency, undo, locations), speech templates, Hinglish normalization and demo data.
- `apps/server`: Fastify API, `gemini.ts` (`@google/genai`, `responseJsonSchema`, `thinkingBudget: 0`, temperature 0.1, 8 s timeout + 1 retry), `fallbackMatcher.ts` (regex + token/char-n-gram matching), mock LLM, store.
- `apps/web`: React 19 PWA (installable, offline app shell, cached read-only list).
- **The LLM never decides dates or urgency, and never authors the spoken location.** The server builds every spoken sentence from the stored record. Utterances are delimited and treated as data.
- Full API contract: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Decisions: [docs/DECISIONS.md](docs/DECISIONS.md).

## 60-second demo script

| Time | Do | Say / show |
|---|---|---|
| 0:00 | Open the app | "Meet Kamla ji, 72. Her papers live in an almirah, and only her son knows where." Point at the offline banner: runs with no key. |
| 0:08 | Tap **Demo Data Load Karein** | Four papers appear. The LIC card is red: "renewal in 12 days". Tap **Sunein** in *Jaldi renew karein*. |
| 0:18 | Dictate with Wispr Flow: *"SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai"*, then Enter | The app speaks the location back. Show the label-maker badge and the generated aliases. |
| 0:28 | Tap **Galat? Undo karein** while the countdown runs (optional) | "Mistakes are one tap away from fixed." |
| 0:33 | Dictate: *"Papa ke tax ke kagaz kahan hain?"* | It never said "15H", yet the alias *Papa ke tax ke kagaz* is highlighted and the location is spoken. |
| 0:43 | Tap chip **Mummy ke kagaz kahan hain?** | "It doesn't guess." It asks *"Kaunsa chahiye?"*; tap **Yahi wala** on the LIC policy and the location is spoken. |
| 0:53 | Close | "Big buttons, 7:1 contrast, every answer spoken. Kamla ji doesn't need to call her son anymore." |

More: [docs/DEMO_VIDEO.md](docs/DEMO_VIDEO.md) (shot list) and [docs/PITCH.md](docs/PITCH.md) (deck outline).

## Development

```bash
npm ci
npm run dev:server        # API on :8080 (reads .env if present)
npm run dev:web           # Vite on :5173, proxies /api
npm run typecheck && npm run lint && npm test
npm run build && npx playwright test   # e2e starts its own key-less server on :8090
```

| Check | Result |
|---|---|
| Unit + integration (vitest) | 170+ tests: engine (leap years, IST midnight, 30-day boundary, 10 s undo), matcher, pipeline, API, security |
| E2E (Playwright, desktop + 360px touch) | acceptance tests A–G, axe AAA, PWA, smoke |
| CI | typecheck, lint, tests, build, Docker key-less smoke, e2e |

Env vars (all optional): `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-2.5-flash`), `LLM_MODE` (`auto` / `gemini` / `fallback` / `mock`), `PORT`, `BIND_ADDRESS`, `RATE_LIMIT_MAX`. See [.env.example](.env.example).

## Known limitations

- Speech recognition and voices depend on the browser and OS. Chrome's Web Speech API sends audio to Google; Firefox has no mic support, so use Wispr Flow or the keyboard there. Some systems have no hi-IN voice and fall back to en-IN.
- The offline matcher is rule-based: great for common Hinglish phrasing and the showcase sentences, weaker on unusual phrasing than Gemini.
- Single-player, with no auth by design. Compose binds to `127.0.0.1`; don't expose it on untrusted networks.
- The Gemini free tier has small daily quotas. When the quota runs out, requests fall back to offline mode with a notice instead of failing.
- No OCR, scanning, reminders or cloud sync (deliberate non-goals).

## License

MIT
