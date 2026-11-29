# Demo video shot list (target 90 seconds, 1080p screen recording + voice-over)

Setup: Chrome, window ~420px wide (phone feel) or a real Android phone via `BIND_ADDRESS=0.0.0.0`. System volume up so TTS is audible. Run `docker compose up --build` once; reset with the in-app **Reset** before recording. Wispr Flow running with its hotkey ready. Optional: a real almirah/blue folder for a 2-second B-roll.

| # | Time | Shot | Action | Voice-over / on-screen text |
|---|---|---|---|---|
| 1 | 0:00–0:07 | B-roll: hand opening an almirah full of folders (or a still photo) | — | "Kamla ji is 72. Her important papers are somewhere in this almirah." |
| 2 | 0:07–0:12 | App empty state, offline banner visible | Point the cursor at the banner | "KaagazBolo runs with no API key. This is the offline mode the judges get." |
| 3 | 0:12–0:20 | Tap **Demo Data Load Karein** | 4 cards appear; zoom on the red LIC card | "Renewals are computed, not guessed. LIC is due in 12 days." |
| 4 | 0:20–0:26 | Tap **Sunein** in *Jaldi renew karein* | TTS plays | (Let the audio play.) |
| 5 | 0:26–0:40 | Wispr Flow dictation | Hold hotkey: "SBI Form 15H almirah ke top shelf pe blue folder mein rakha hai", then Enter | Caption: "Spoken in Hinglish with Wispr Flow." TTS reads back the location; zoom on the label-maker badge and the aliases. |
| 6 | 0:40–0:46 | Undo bar | Show the countdown; optionally tap Undo, then re-log via chip | "Wrong entry? One tap within 10 seconds." |
| 7 | 0:46–0:58 | Dictate the query | "Papa ke tax ke kagaz kahan hain?" | Caption: "Never said '15H'." Highlighted alias, "Mila!" stamp, TTS answer. |
| 8 | 0:58–1:10 | Tap chip **Mummy ke kagaz kahan hain?** | Disambiguation question spoken; tap **Yahi wala** on LIC | "When two papers match, it asks instead of guessing." |
| 9 | 1:10–1:18 | Self-correction chip (ration card) | Show "Kitchen › Drawer › Blue folder" | "Red nahi blue: it understands self-corrections." |
| 10 | 1:18–1:25 | Tap **A+** twice; show the 360px layout | — | "Big text, 7:1 contrast, 72px buttons for shaky hands." |
| 11 | 1:25–1:30 | End card: logo + `docker compose up` | — | "KaagazBolo. Independence for elders. Bas boliye." |

Tips: record TTS through system audio (OBS "Desktop audio"). If no hi-IN voice is installed, Windows: Settings > Time & language > Speech > add Hindi voice.
