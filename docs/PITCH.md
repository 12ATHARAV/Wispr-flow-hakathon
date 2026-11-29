# KaagazBolo pitch deck outline (6 slides, ~3 minutes)

## 1. Title
**KaagazBolo · कागज़ बोलो**: "Kagaz kahan rakha hai? Bas boliye."
Track: Everyday access. One line: a voice-first Hinglish memory for the papers elders keep in almirahs.

## 2. The problem (one person, one moment)
- Kamla ji, 72, Lucknow. Her pension office wants Form 15H by Friday.
- The paper is "somewhere in the almirah". Her son, who filed it, lives in Pune.
- 140M+ Indians are over 60. Many have low vision or tremor, and typing English into tiny search boxes fails them.
- Critical papers (tax, insurance, ID/welfare cards, bills) are physical, and renewals are missed silently.

## 3. The solution (demo GIF/screens)
- **Say where you kept it:** "SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai." It reads the location back.
- **Ask in your own words:** "Papa ke tax ke kagaz kahan hain?" It finds Form 15H via an alias generated when the paper was logged, and speaks the location.
- **Never guesses:** two matches, so it asks "Kaunsa chahiye?"
- **Renewals:** red at ≤ 30 days, distinct expired state, read aloud.
- **Undo** within 10 seconds, with a visible countdown.

## 4. Why voice, why Hinglish, why Wispr Flow
- Elders speak code-mixed Hinglish and self-correct mid-sentence ("red nahi blue folder"); KaagazBolo resolves it.
- Wispr Flow dictates straight into the auto-focused box. The in-app mic is a fallback.
- Every answer is spoken, so low-vision users never need to read.

## 5. How it works (trust by design)
- One Gemini call per utterance with a strict JSON schema; utterances are treated as data and validated with zod.
- Aliases are generated at write time so colloquial search works later.
- The LLM never decides dates or authors locations: the deterministic engine computes renewals (Asia/Kolkata) and the server templates the spoken location from the stored record.
- **Works with zero keys:** an offline Hinglish matcher keeps the app fully usable (which is what judges run).
- Accessibility: 7:1 contrast (axe AAA, zero violations), 56/72px targets, Atkinson Hyperlegible, a tap-only flow tested at 360px.

## 6. Impact and next steps
- Independence: elders no longer need a family member to find a paper.
- Next: Devanagari input/output voices, family "share location by voice note", reminder calls via IVR for renewals, pilots with senior-citizen associations and CSCs.
- Ask: feedback from accessibility orgs; pilot partners.
