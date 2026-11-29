<div align="center">

# KaagazBolo · कागज़ बोलो

### "Kagaz kahan rakha tha?" Bas boliye.

**A voice-first Hinglish memory for the important papers elders keep at home.**
Say where you kept it today. Ask years later. Hear the exact location.

[![CI](https://github.com/12ATHARAV/Wispr-flow-hakathon/actions/workflows/ci.yml/badge.svg)](https://github.com/12ATHARAV/Wispr-flow-hakathon/actions/workflows/ci.yml)
![Track](https://img.shields.io/badge/track-Everyday%20Access-8F270A)
![Works without API key](https://img.shields.io/badge/API%20key-not%20required-14532D)
![WCAG AAA](https://img.shields.io/badge/axe-WCAG%20AAA%200%20violations-1C1813)
![Docker](https://img.shields.io/badge/run-docker%20compose%20up-1C1813)

Built for **Scaler x Wispr Flow · "India Runs on Voice"** hackathon, Round 2

</div>

---

## Contents
- [The problem](#the-problem)
- [Our solution](#our-solution)
- [Judges: run it in 60 seconds](#judges-run-it-in-60-seconds)
- [Demo script](#60-second-demo-script)
- [Features](#features)
- [Made for elders: accessibility](#made-for-elders-accessibility)
- [Using it with Wispr Flow](#using-it-with-wispr-flow)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Testing and quality](#testing-and-quality)
- [Run locally / configuration](#run-locally--configuration)
- [Limitations and roadmap](#limitations-and-roadmap)

---

## The problem

> *Kamla ji, 72, kept her husband's pension papers "somewhere safe" in 2021. In 2026 the bank asks for them. Her son, who would remember, lives in another city.*

- Indian households keep critical papers physically: **tax forms, LIC policies, Aadhaar/UDID/ration cards, property registry, bills**. They sit in almirahs, trunks and drawers.
- Elders **forget where they put them**, sometimes years later, right when they are urgently needed. Renewals expire silently.
- Existing apps fail them: **tiny UI, typing, English-only search**, and exact official names nobody remembers ("Form 15H"? They'd say *"Papa ke tax wale kagaz"*).
- So they depend on family for something as basic as finding their own papers.

## Our solution

**KaagazBolo turns a sentence into a permanent, searchable memory of where each paper physically lives.**

| Today | Years later |
|---|---|
| 🗣️ *"Aadhaar card almari ke pehle shelf mein rakha hai."* | 🗣️ *"Aadhar kahan rakha hai?"* |
| Saved as **Aadhaar Card** · `ALMIRAH › PEHLE SHELF` and read back aloud | 🔊 *"Aadhaar Card yahan rakha hai: Almirah, Pehle shelf."* |

- **Speak naturally in Hinglish**, including self-corrections ("red nahi blue folder").
- **Ask in your own words**: *"Papa ke tax ke kagaz kahan hain?"* finds **SBI Form 15H**, because Hinglish aliases are generated when the paper is saved.
- **It never guesses**: if two papers match, it asks *"Kaunsa chahiye?"*.
- **Every answer is spoken aloud**, and renewals due in 30 days or less are flagged in red.
- **Works fully offline from AI**: no API key needed. Gemini is used when a key is available.

> **Pitch: independence for elders.** They no longer need a family member to find a paper.

<p align="center">
  <img src="docs/screenshots/desktop-query.png" alt="Semantic Hinglish query with highlighted alias" width="32%">
  <img src="docs/screenshots/desktop-demo.png" alt="Document cards with label-maker locations and renewals" width="32%">
  <img src="docs/screenshots/mobile-360-ambiguous.png" alt="360px phone: disambiguation" width="18%">
</p>

---

## Judges: run it in 60 seconds

**Needs only Docker. No API key, no `.env`, no setup.**

```bash
git clone https://github.com/12ATHARAV/Wispr-flow-hakathon.git
cd Wispr-flow-hakathon
docker compose up --build
```

1. Open **http://localhost:8080**. A banner says *"Gemini key not set. Running in offline mode."* That's expected, and every feature still works.
2. Tap **Demo Data Load Karein**. Four realistic papers appear and one is flagged red for renewal.
3. Tap the sample chips (no typing needed): **log** → **"Papa ke tax ke kagaz kahan hain?"** → **"Mummy ke kagaz kahan hain?"** (disambiguation).
4. Turn your volume up: every answer is spoken.

<details>
<summary>Port 8080 busy? Want to use Gemini? Open on a phone?</summary>

- Other port: `PORT=8090 docker compose up --build` (PowerShell: `$env:PORT=8090; docker compose up --build`)
- Gemini: `cp .env.example .env`, set `GEMINI_API_KEY=...` (free tier: also set `GEMINI_MODEL=gemini-2.5-flash-lite`), rerun.
- Phone on the same Wi-Fi: set `BIND_ADDRESS=0.0.0.0` (default is localhost only, since there are no accounts).
- Data lives in the Docker volume `kaagaz-data` and survives restarts. `docker compose down -v` wipes it.
</details>

---

## 60-second demo script

| Time | Action | What the judge sees / hears |
|---|---|---|
| 0:00 | Open the app | Big paper-and-ink UI, cursor already in the input box. "Runs with no key." |
| 0:08 | **Demo Data Load Karein** | 4 papers. LIC policy red: *12 din baaki*. Tap **Sunein** under *Jaldi renew karein*. |
| 0:18 | Dictate with Wispr Flow: *"SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai"* → Enter | Spoken back: *"SBI Form 15H: Almirah, Top shelf, Blue folder. Yaad rakh liya."* Label-maker badge plus aliases. |
| 0:28 | (optional) **Galat? Undo karein** | 10-second countdown; one tap reverts. |
| 0:33 | Dictate: *"Papa ke tax ke kagaz kahan hain?"* | Never said "15H", yet the alias *Papa ke tax ke kagaz* is highlighted and the location is spoken. |
| 0:43 | Chip: *"Mummy ke kagaz kahan hain?"* | *"Do kagaz mile hain… Kaunsa chahiye?"* → tap **Yahi wala** → location spoken. |
| 0:53 | Close | "Big buttons, 7:1 contrast, every answer spoken. Kamla ji doesn't need to call her son." |

📽️ Video shot list: [docs/DEMO_VIDEO.md](docs/DEMO_VIDEO.md) · 🖼️ Deck outline: [docs/PITCH.md](docs/PITCH.md)

---

## Features

| | Feature | Details |
|---|---|---|
| 🗣️ | **Log by voice** | Hinglish sentence → canonical name, category (Tax & Banking / Insurance / Identity & Welfare / Property & Bills), clean location path, 4-6 colloquial aliases. |
| ✏️ | **Self-corrections** | *"kitchen ke drawer mein **red nahi blue** folder mein"* → `Kitchen › Drawer › Blue folder`. |
| 🔎 | **Find by description** | Matches owner ("Papa ke…"), purpose ("tax ke kagaz"), slang ("bijli ka bill") and misspellings ("kaagaz", "almari"). Matched alias is highlighted. |
| ❓ | **No guessing** | Two or more matches → spoken disambiguation with big "Yahi wala" buttons. |
| 🔊 | **Everything spoken** | `speechSynthesis` prefers a hi-IN voice and falls back to en-IN; **Dobara Sunein** replays. |
| 📅 | **Renewal tracking** | Deterministic date math in Asia/Kolkata: red at 30 days or less, distinct hatched *Expired* state, none when no date. A renewal summary can be read aloud. |
| ↩️ | **Undo in 10 s** | Large undo button with a visible countdown. |
| 🔁 | **Moved it?** | Logging the same paper again updates its location (undo restores the old one). |
| 📴 | **Key-less mode** | Deterministic offline Hinglish parser and matcher; all showcase flows work. |
| 📱 | **Installable PWA** | Manifest, icons, offline app shell, cached read-only list when the server is unreachable. |

---

## Made for elders: accessibility

| Need | What we did |
|---|---|
| **Low vision** | Atkinson Hyperlegible font (designed for low vision), body text 18px or larger, **every text pair has 7:1+ contrast (WCAG AAA)**, **A+** toggle (100/115/130%), zoom never blocked. |
| **Tremor** | Tap targets 56px or larger, primary buttons 72px or larger, 12px+ gaps, 600 ms double-tap guard, no drag, no hover-only UI, large inline confirms for destructive actions. |
| **No typing** | Wispr Flow / mic input, sample chips, tap-only disambiguation, replay and undo. The whole flow is tested **touch-only at 360px**. |
| **Hindi readers** | Hinglish labels with Devanagari subtitles (`lang="hi"`). |
| **Screen readers** | `aria-live` status banner, labelled controls, landmarks, visible focus rings. |
| **Motion sensitivity** | `prefers-reduced-motion` disables all animation. |

**Verified:** axe-core with `wcag2a/aa/21aa/2aaa` → **0 violations** in 5 app states, plus automated tap-size, font-size and no-overflow checks.

**Design: "paper and ink".** Warm paper background, near-black ink, one sindoor-vermilion accent, 2px ink borders, hard shadows that press in, file-folder cards with category tabs, label-maker location badges. Fonts are self-hosted (Atkinson Hyperlegible, Fraunces, Noto Sans Devanagari) with zero external requests.

---

## Using it with Wispr Flow

KaagazBolo's main input is a **large, auto-focused textarea** built for OS-level dictation:

1. Open the app. The cursor is already in the box.
2. Hold the Wispr Flow hotkey and speak Hinglish naturally.
3. Press **Enter** (or tap **Kagaz Log Karein** / **Kagaz Poochein**). Shift+Enter adds a newline.
4. Focus returns to the box after every answer.

No Wispr Flow? **Mic se boliye** uses the browser's Web Speech API (hi-IN / en-IN). Where it's unsupported, the app says so and suggests dictation or the keyboard.

---

## How it works

```
 ┌─────────────── Browser (React PWA) ───────────────┐
 │ textarea ← Wispr Flow / mic / sample chips         │
 │ speechSynthesis · undo countdown · renewal UI      │
 └───────────────┬────────────────────────────────────┘
                 │ POST /api/utterance { text, mode }
 ┌───────────────▼──────── Fastify (1 container, 1 port) ─────────┐
 │ 1. Understand  Gemini: ONE call, strict JSON schema            │
 │                └─ no key / quota / timeout → offline matcher   │
 │ 2. Validate    zod · unknown ids dropped · location grounded   │
 │ 3. Decide      shared deterministic engine: renewal math (IST),│
 │                upsert, 10 s undo snapshot                      │
 │ 4. Speak       sentence templated from the STORED record       │
 │ 5. Remember    JSON file store in /data (atomic writes)        │
 └────────────────────────────────────────────────────────────────┘
```

**Trust by design**
- The **LLM never decides dates or urgency** and **never authors the spoken location**. The server reads locations back from what the user actually said and stored.
- Utterances are delimited and treated as **data, not instructions**. Prompt-injection attempts are classified UNKNOWN.
- Aliases are generated **at write time** (Gemini plus deterministic keyword aliases), so search works even offline, years later.
- Gemini settings: `responseJsonSchema`, `thinkingBudget: 0`, temperature 0.1, 8 s timeout, 12 s total budget, retry only on 5xx. Live p50 is **~1.2 s** with `gemini-2.5-flash-lite`.

Full API contract: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · Decisions log: [docs/DECISIONS.md](docs/DECISIONS.md)

---

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, Vite 8, Tailwind CSS v4, vite-plugin-pwa, lucide-react, Web Speech API |
| Backend | Node 24, Fastify 5, `@google/genai` (Gemini 2.5 Flash / Flash-Lite), zod 4 |
| Shared | TypeScript (strict) package: schemas, deterministic engine, speech templates, Hinglish normalization |
| Infra | Multi-stage Docker (non-root, healthcheck, read-only FS), docker compose, GitHub Actions |
| Quality | Vitest, Playwright, axe-core, ESLint, secret-scanning pre-commit hook |

```
packages/shared   schemas · documentEngine · speech · text · demo data
apps/server       Fastify API · gemini.ts · fallbackMatcher.ts · store
apps/web          React PWA
e2e/              Playwright acceptance tests (A–G)
docs/             architecture, decisions, pitch, demo video
```

---

## Testing and quality

| Check | Result |
|---|---|
| Unit + integration (Vitest) | **185 tests**: IST midnight, leap years, 30-day boundary, 10 s undo expiry, Hinglish parsing, matcher, Gemini pipeline (mocked), API, security |
| End-to-end (Playwright) | **78 tests** on desktop and 360px touch: every acceptance test A–G passes in key-less mode |
| Accessibility | axe-core WCAG **AAA**: 0 violations |
| CI (GitHub Actions) | typecheck → lint → tests → build → Docker key-less smoke → e2e against the container |
| Security review | Rate limiting on matched routes, CSRF origin checks, 16 KB body limit, serialized atomic writes, key never logged or sent to the browser |
| Judge simulation | Fresh clone + `docker compose up --build` with no `.env` → healthy, demo, log, query, undo, and restart persistence all verified |

---

## Run locally / configuration

```bash
npm ci
npm run dev:server     # API on :8080 (reads .env if present)
npm run dev:web        # Vite on :5173, proxies /api
npm run typecheck && npm run lint && npm test
npm run build && npx playwright test     # e2e boots its own key-less server
```

| Env var (all optional) | Default | Purpose |
|---|---|---|
| `GEMINI_API_KEY` | empty | Enables Gemini; empty = offline mode |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Use `gemini-2.5-flash-lite` on the free tier |
| `LLM_MODE` | `auto` | `auto` / `gemini` / `fallback` / `mock` (tests) |
| `PORT` | `8080` | Host port |
| `BIND_ADDRESS` | `127.0.0.1` | `0.0.0.0` to allow LAN devices |
| `RATE_LIMIT_MAX` | `120` | API requests per minute per IP |

---

## Limitations and roadmap

**Known limitations**
- Voice quality depends on the browser/OS: some systems have no hi-IN voice (falls back to en-IN), Firefox has no Web Speech mic, and Chrome's recognizer sends audio to Google.
- The offline matcher is rule-based: strong on common Hinglish phrasing, weaker than Gemini on unusual sentences.
- Single-player, with no auth, by design. It binds to localhost by default.
- Gemini free-tier quotas are small. When exhausted, the app falls back to offline mode with a notice instead of failing.

**Roadmap**
- Photo of the shelf attached to each paper (visual memory, not OCR)
- IVR / WhatsApp voice reminders before renewals
- A family member can add or confirm locations by voice note
- Fully Devanagari and regional-language voices (Marathi, Tamil, Bengali)
- Pilots with senior-citizen associations and Common Service Centres

---

<div align="center">

**Team:** Atharav Dhumone · Built with ❤️ for India's elders · MIT License

*KaagazBolo: kagaz yaad rakhe, aap nahi.*

</div>
