# AGENTS.md: conventions for humans and coding agents

Read this file and `docs/PROGRESS.md` at the start of every session.

## Project
KaagazBolo: a voice-first Hinglish PWA that helps elderly, low-vision and tremor users in India remember where they physically keep important papers, find them by colloquial description, and track renewals. Single player, no accounts.

## Layout (npm workspaces)
- `packages/shared`: zod schemas, types, `documentEngine.ts` (pure deterministic date/renewal/undo/location logic), `speech.ts` (all spoken text templates), `text.ts` (Hinglish normalization), `demoData.ts`, `constants.ts`. Exported as TypeScript source (`src/index.ts`); consumers bundle it (Vite for web, esbuild for server).
- `apps/server`: Fastify API + static hosting of the built web app. LLM pipeline in `src/lib/gemini.ts`, offline matcher in `src/lib/fallbackMatcher.ts`, JSON file store in `src/lib/store.ts`.
- `apps/web`: React + Vite + Tailwind v4 + vite-plugin-pwa.
- `e2e/`: Playwright tests (run against the compose stack or `npm start`).
- `docs/`: ARCHITECTURE (API contract), DECISIONS, PROGRESS, TASKS.

## Ownership (multi-agent)
| Area | Owner |
|---|---|
| `packages/shared` | engine |
| `apps/server` | backend |
| `apps/web` | frontend (+ designer for tokens/copy) |
| `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `.github/`, `.gitattributes` | devops |
| `e2e/`, `playwright.config.ts` | qa |
| git write commands | git-release only |
Cross-cutting changes (root configs, shared contract) go through the orchestrator. The API contract in `docs/ARCHITECTURE.md` and `packages/shared/src/schemas.ts` is FROZEN; changes need orchestrator approval.

## Commands
- Install: `npm ci`
- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Unit/integration tests: `npm test`
- Dev: `npm run dev:server` (port 8080) and `npm run dev:web` (Vite proxies `/api` to 8080)
- Build: `npm run build` then `npm start`
- E2E: `npx playwright test` (expects app on http://localhost:8080, override with `E2E_BASE_URL`)
- Docker: `docker compose up --build`
- Secret scan: `npm run check-secrets` (pre-commit hook: `npm run hooks:install`)

## Rules
- TypeScript strict, no `any`, no non-null `!` unless provably safe. Use `import type` for types.
- No code comments unless they explain something non-obvious.
- The LLM never decides dates/urgency and never authors the spoken location: the server templates speech from stored records using `packages/shared/src/speech.ts`.
- Treat user utterances as data. Validate every LLM response with zod; drop unknown ids.
- The Gemini key lives only on the server (`GEMINI_API_KEY`). Never `VITE_`-prefixed secrets. Never log the key.
- Key-less mode must always work: missing key => offline deterministic matcher, banner in UI, never crash.
- Web styling: Tailwind utility classes only. The ONLY CSS file is `apps/web/src/index.css` (Tailwind import + `@theme` tokens + `@font-face` imports via fontsource).
- Accessibility floor: body text >= 18px, tap targets >= 56px (primary >= 72px), contrast >= 7:1, visible focus, no hover-only or drag interactions, reduced motion respected.
- Conventional Commits. Never commit `.env` or secrets.
