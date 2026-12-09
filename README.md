# Name That Engine

A browser game that **teaches you to recognise Formula 1 engines by ear, then quizzes you.**
Learn mode first (what to listen for, compare engines back to back), then Easy / Medium / Hard quizzes with an info card after every answer.

**Play:** https://francisco-aramburu.github.io/name-that-engine/ (once GitHub Pages is on; see below)

Engines in the game:

| Engine | Era | Recordings |
|---|---|---|
| V10 | 1995–2005 | Williams FW18 (1996), Red Bull RB1 (2005) |
| V8 | 2006–2013 | Ferrari F60, Brawn BGP 001, Red Bull RB5, Williams FW32, McLaren MP4-23 |
| V6 turbo hybrid | 2014–2025 | 2021 Turkish GP, trackside |
| V12 | 1989–1995 | **none yet:** no freely licensed, verifiable F1 V12 recording was found, so V12 has a Learn card but is not in the quiz |

## How it works

- **Learn:** one card per engine with its clip, what to listen for (pitch, smoothness, rev range, turbo whistle) and a one-line explanation. *Compare A then B* and *Play all, high to low* let you hear the differences back to back.
- **Easy:** full clips of the same cars you heard in Learn.
- **Medium:** 5-second slices from cars you have *not* heard in Learn, with more V10-vs-V8 questions (the closest pair).
- **Hard:** 3-second slices from any car, plus the era. The era follows from the engine type, so that point tests whether you learned the timeline, not your ear; the game says so.
- **Accessibility:** everything works by keyboard (P play, 1–4 answer, N next). *Text mode* shows a written description of every sound for players who can't hear the audio.

## Editing the content

All text lives in [`data/engines.json`](data/engines.json): engine facts, listening tips, hooks, "For the fans" details, rank titles, difficulty settings and credits. Every fact is stored as

```json
{ "text": "The Ferrari F2004 won 15 of the 18 races in 2004.", "status": "VERIFY" }
```

and shows a small **VERIFY** badge in the game until you check it and change `status` to `"OK"` (or set `meta.showVerifyBadges` to `false`).

To add an engine recording (e.g. a V12), put an 8–10 s MP3 in `sounds/`, then add an entry to that engine's `recordings` list with its credit. An engine joins the quiz automatically once it has a recording, and the number of answer choices grows to match.

## Run locally

It's a static site with no build step and no dependencies. Because it loads `data/engines.json` it needs a web server rather than opening `index.html` directly:

```bash
python3 -m http.server 8000
```

then open http://localhost:8000

## Turning on GitHub Pages

Settings → Pages → *Build and deployment* → Source: **Deploy from a branch**, Branch: **main** / **(root)** → Save. On a free GitHub account the repository must be public first (Settings → General → Danger Zone → Change visibility).

## Sounds and licenses

All recordings come from Wikimedia Commons; authors, links and licenses are listed in the in-game **Credits** screen and in [`sounds/SOURCES.md`](sounds/SOURCES.md).
The game clips are trimmed, loudness-normalised (EBU R128, −16 LUFS) and re-encoded to MP3 by [`tools/process.sh`](tools/process.sh); as adaptations of CC BY-SA works they are licensed **CC BY-SA** like their sources.
The original audio tracks are kept on the `raw-audio` branch, fetched by `.github/workflows/fetch-sounds.yml`.

All graphics are original CSS/SVG: no team logos, liveries or trademarks. Formula 1 and F1 are trademarks of Formula One Licensing B.V.; this is an unofficial educational project.

Code: [MIT](LICENSE).
