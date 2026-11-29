# Progress

## Done
- M0: monorepo, shared contract (schemas, engine, speech, text, demo data), AGENTS.md, ARCHITECTURE.md, secret scanner + pre-commit hook, Docker/compose/CI. Tag v0.1.0.
- M1: Fastify API, JSON store (atomic, serialized mutations), offline Hinglish matcher, undo, health.
- M2: Gemini pipeline (`@google/genai` 3.6, v1beta, responseJsonSchema, thinkingBudget 0, 8 s/12 s budget, retry on 5xx only), mock mode, alias merge, ambiguity widening. Live-verified with gemini-2.5-flash-lite (p50 ~1.2 s).
- M3: Web app core flows: dictation textarea, mic, chips, log/query buttons, TTS + replay, undo countdown, disambiguation picks, renewal section, demo toggle, offline cache.
- M4: paper-and-ink design, PWA (manifest, icons, SW), accessibility: axe AAA zero violations, 56/72px targets, >= 18px text, 360px, reduced motion, tap-only flow.
- M5: security review fixes (rate-limit bypass, CSRF, races, timeouts, LOCAL bind, hardened compose), README, pitch, video shot list, Playwright e2e A-G (desktop + 360px), clean-clone Docker judge simulation.

## In progress
- None.

## Next (post-hackathon ideas)
- Devanagari voice output tuning, IVR renewal reminders, family sharing.

## Open questions
- None. Note: free-tier gemini-2.5-flash quota is ~20 req/day; use gemini-2.5-flash-lite locally.
