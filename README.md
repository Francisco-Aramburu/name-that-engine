# Name That Engine

I built this browser game to **teach myself, and anyone else, to recognise Formula 1 engines by ear**. It's made first for people who know nothing about F1 engines, and second for fans who want to test their ear.
You start in Learn (what to listen for, engines compared back to back), then play Easy / Medium / Hard quizzes with an info card after every answer.

**Play:** https://francisco-aramburu.github.io/name-that-engine/

Engines in the game: **V12, V10, V8 and V6 turbo hybrid**, with 32 real recordings (full list, eras and licenses in [`sounds/SOURCES.md`](sounds/SOURCES.md)).

| Engine | Clips | Open license | Not licensed |
|---|---|---|---|
| V12 | 5 | 0 | 5 |
| V10 | 9 | 9 | 0 |
| V8 | 10 | 10 | 0 |
| V6 turbo hybrid | 8 | 8 | 0 |

The five V12 clips are **not licensed**: no freely licensed F1 V12 recording exists, so they come from a 1995 sound-effects CD, used for education and removable on request. See *Why licenses matter* on the in-game Credits page.

## How it works

- **Learn:** one card per engine with its clip and what to listen for, plus plain-language explainers: six engine words, how to tell a turbo by ear, and why F1 kept changing engines (1989–2026). *Compare A then B* and *Play all, high to low* let you hear the differences back to back.
- **Every round:** ten *different* recordings (no repeats), one point per question.
- **Easy:** full clips, unlimited replays.
- **Medium:** 5-second slices, 3 plays, more cars you haven't heard in Learn, more V10-vs-V8 questions, and some engines from unexpected years.
- **Hard:** 3-second slices, 2 plays; one point for the engine and one for the rule era (1989–94, 1995–2005, 2006–13, 2014–25), so a round is out of 20. Some engines raced outside their usual era (a 1992 V8, a 2006 V10), so the engine alone doesn't give away the era.
- **After a wrong answer:** *Hear the difference* plays the engine you picked, then the one you heard.
- **Learn → Go deeper:** turbo or not, what makes the pitch (and why a V8 can sound higher than a V10), from clutch pedal to paddles, why F1 kept changing engines, and engines that raced outside their era.
- **Keyboard:** everything works by keyboard (P play, 1–4 answer, N next).

## How I built it

- **My decisions:** the audience (non-fans first), teaching before testing, the three levels and what makes each one harder, the tone and humour of the descriptions, which engines and recordings to keep or cut, and how to handle licensing.
- **Claude Code** (Anthropic's AI coding assistant) helped me write the code, search for and process the recordings (trimming, loudness, clean-up), and fact-check the content. I checked every fact in the game against sources and played every level myself, changing the game after each round of play.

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

The hero car and icons are original CSS/SVG; the engine photos come from Wikimedia Commons (credited in-game and in [`sounds/SOURCES.md`](sounds/SOURCES.md)). Formula 1 and F1 are trademarks of Formula One Licensing B.V.
