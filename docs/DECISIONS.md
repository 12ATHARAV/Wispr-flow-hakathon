# Decisions

1. **Model**: `gemini-2.5-flash` verified available via the models list on 2026-11-29; kept as default (`GEMINI_MODEL` overrides).
2. **TypeScript 6.0.x, not 7.x**: `typescript-eslint` 8.74 peers `typescript <6.1`. Pinned `~6.0.3`.
3. **Shared package as TS source**: no separate build step; Vite and esbuild bundle it. Server is bundled by esbuild into `apps/server/dist/index.js` with npm deps external.
4. **Upsert on LOG**: logging a paper with the same (normalized) canonical name updates its location instead of creating a duplicate. Undo restores the previous location. Prevents duplicate-driven false disambiguation.
5. **Explicit intent buttons**: "Kagaz Log Karein" / "Kagaz Poochein" send `mode` LOG/QUERY; Enter and chips send `auto`. Robust for elders and for the offline classifier.
6. **Disambiguation follow-up is client-side**: tapping "Yahi wala" on a match speaks the templated location from the stored record; no second LLM round-trip.
7. **Showcase disambiguation** uses family-owner aliases ("Mummy ke kagaz" -> LIC policy and UDID card), which is how elders actually describe papers.
8. **npm audit**: 4 moderate advisories are in `workbox-build` (build-time dependency of vite-plugin-pwa 2.x). Not shipped in the runtime image. Accepted.
9. **Mock mode** (`LLM_MODE=mock`) runs canned LLM JSON through the same zod validation / id-dropping / templating path as Gemini, so tests cover the LLM pipeline without network.
