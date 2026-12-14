# Name That Engine

A browser game that **teaches you to recognise Formula 1 engines by ear, then quizzes you.**
Learn mode first (what to listen for, compare engines back to back), then Easy / Medium / Hard quizzes with an info card after every answer.

**Play:** https://francisco-aramburu.github.io/name-that-engine/

Engines in the game:

| Engine | Era | Recordings |
|---|---|---|
| V10 | 1995–2005 | Williams FW18 (1996), Red Bull RB1 (2005), Ferrari F2003-GA and McLaren MP4-17D at Suzuka (2003) |
| V8 | 2006–2013 | Williams FW32, Ferrari F60, Brawn BGP 001, Red Bull RB5, McLaren MP4-23 |
| V6 turbo hybrid | 2014–2025 | 2021 Turkish Grand Prix, trackside |

There is no V12: the game only uses licensed recordings, and no freely licensed recording of a 1989–1995 F1 V12 could be found (details in [`sounds/SOURCES.md`](sounds/SOURCES.md)).

## How it works

- **Learn:** one card per engine with its clip and what to listen for, plus plain-language explainers: six engine words, how to tell a turbo by ear, and why F1 kept changing engines (1989–2026). *Compare A then B* and *Play all, high to low* let you hear the differences back to back.
- **Easy:** full clips of the same cars you heard in Learn.
- **Medium:** 5-second slices from cars you have *not* heard in Learn, with more V10-vs-V8 questions (the closest pair).
- **Hard:** 3-second slices from any car; name the engine and its era. One point per question (both must be right), ten questions on every level.
- **Accessibility:** everything works by keyboard (P play, 1–3 answer, N next). *Text mode* shows a written description of every sound for players who can't hear the audio.

## Editing the content

All text lives in [`data/engines.json`](data/engines.json): engine facts, listening tips, the Learn explainers, rank titles, difficulty settings and credits. Every fact was checked against sources and is stored as `{ "text": ..., "status": "OK" }`; set `meta.showVerifyBadges` to `true` to flag any fact you mark `"VERIFY"`.

To add a recording (for example a V12, if a licensed one turns up), put the MP3 in `sounds/` and add an entry to that engine's `recordings` list with its credit. An engine joins Learn and the quiz automatically once it has a recording.

## Run locally

It's a static site with no build step and no dependencies. Because it loads `data/engines.json` it needs a web server rather than opening `index.html` directly:

```bash
python3 -m http.server 8000
```

then open http://localhost:8000

## Sounds and licenses

Recordings come from Wikimedia Commons and Freesound; authors, links and licenses are listed in the in-game **Credits** screen and in [`sounds/SOURCES.md`](sounds/SOURCES.md).
The game clips are trimmed, loudness-normalised (EBU R128, −16 LUFS) and re-encoded to MP3 by [`tools/process.sh`](tools/process.sh); clips adapted from CC BY-SA works are licensed **CC BY-SA** like their sources, and the CC0 ones are public domain.
The original audio tracks are kept on the `raw-audio` branch, fetched by `.github/workflows/fetch-sounds.yml`.

All graphics are original CSS/SVG: no team logos, liveries or trademarks. Formula 1 and F1 are trademarks of Formula One Licensing B.V.

Code: [MIT](LICENSE).
