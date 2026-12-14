/* Name That Engine: game logic. All text comes from data/engines.json. */
(function () {
  'use strict';

  const audio = window.NTEAudio;
  const $ = (sel, root = document) => root.querySelector(sel);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('nte.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('nte.' + k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  };

  /** Tiny element builder: h('p', {class:'x'}, 'text', child) */
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : String(kid));
    return el;
  }

  const S = {
    data: null,
    engines: [],      // all engines from JSON, in display order
    playable: [],     // engines with at least one recording
    round: null
  };

  // ---------- helpers ----------
  const factText = (f) => (f && typeof f === 'object' ? f.text : (f || ''));
  function fact(f, tag = 'span', cls) {
    const el = h(tag, { class: cls }, factText(f));
    if (S.data.meta.showVerifyBadges && f && typeof f === 'object' && String(f.status).toUpperCase() === 'VERIFY') {
      el.append(' ', h('span', { class: 'verify', title: 'Unverified: check this fact, then set its status to "OK" in data/engines.json' }, 'VERIFY'));
    }
    return el;
  }
  const getPath = (obj, path) => path.split('.').reduce((o, k) => (o ? o[k] : undefined), obj);
  const engineById = (id) => S.engines.find((e) => e.id === id);
  const eraById = (id) => S.data.eras.find((e) => e.id === id);
  function shuffle(arr) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  function announce(msg) { const el = $('#sr-live'); el.textContent = ''; setTimeout(() => { el.textContent = msg; }, 30); }
  function learnRec(eng) { return eng.recordings.find((r) => r.role === 'learn') || eng.recordings[0]; }
  function licenseTag(rec) {
    const st = (rec.credit && rec.credit.status) || 'open';
    const label = (S.data.meta.licenseLabels || {})[st] || st;
    return h('span', { class: 'lic lic-' + st, title: factText((S.data.meta.licenseHelp || {})[st]) }, label);
  }

  // ---------- routing ----------
  const screens = ['home', 'learn', 'quiz', 'end', 'credits'];
  let firstShow = true;
  function show(name) {
    screens.forEach((s) => { $('#screen-' + s).hidden = s !== name; });
    document.querySelectorAll('.topnav a').forEach((a) => a.setAttribute('aria-current', a.getAttribute('href') === '#' + name ? 'page' : 'false'));
    // Move focus to the new screen's heading for keyboard/screen-reader users, but not on first load
    // (embedded/sandboxed frames refuse focus before the user has interacted).
    const title = $('#screen-' + name + ' h1');
    if (title && !firstShow) title.focus({ preventScroll: true });
    firstShow = false;
    window.scrollTo(0, 0);
  }
  function route() {
    audio.stop();
    const hash = (location.hash || '#home').slice(1);
    // Plain #name routes (e.g. #quiz-hard) so they survive hosts that only pass simple hashes.
    const dash = hash.indexOf('-');
    const name = dash > 0 ? hash.slice(0, dash) : hash;
    const arg = dash > 0 ? hash.slice(dash + 1) : '';
    if (name === 'learn') { renderLearn(); show('learn'); store.set('visitedLearn', true); updateHome(); }
    else if (name === 'quiz' && S.data.difficulties[arg]) { startRound(arg); show('quiz'); renderQuestion(); }
    else if (name === 'end' && S.round && S.round.finished) { renderEnd(); show('end'); }
    else if (name === 'credits') { renderCredits(); show('credits'); }
    else { updateHome(); show('home'); }
  }

  // ---------- home ----------
  function updateHome() {
    const visited = store.get('visitedLearn', false);
    $('#learn-kicker').textContent = visited ? 'Refresh your ears' : 'Start here';
    $('#learn-cta').classList.toggle('pulse', !visited);
    $('#home-note').textContent = factText(S.data.meta.homeNote);
  }

  // ---------- learn ----------
  let learnBuilt = false;
  function renderLearn() {
    if (learnBuilt) return;
    learnBuilt = true;
    const L = S.data.learn || {};
    const labels = S.data.meta.listenLabels || {};

    const gl = $('#learn-glossary');
    gl.textContent = '';
    if (L.glossary) {
      gl.append(h('summary', null, factText(L.glossary.title)),
        h('dl', { class: 'glossary' }, (L.glossary.items || []).flatMap((it) => [h('dt', null, it.term), h('dd', null, fact(it.plain))])));
    }

    const wrap = $('#engine-cards');
    wrap.textContent = '';
    S.playable.forEach((eng, i) => {
      const rec = learnRec(eng);
      const lf = eng.listenFor || {};
      const ph = eng.photo;
      const card = h('article', { class: 'card engine-card', 'aria-labelledby': `card-${eng.id}` },
        ph ? h('figure', { class: 'engine-photo' },
          h('img', { src: ph.file, alt: factText(ph.alt), loading: 'lazy', width: '640', height: '480' }),
          h('figcaption', null, factText(ph.caption))) : null,
        h('div', { class: 'card-top' },
          h('div', { class: 'card-badge', 'aria-hidden': 'true' }, eng.shortName),
          h('div', null, h('h2', { id: `card-${eng.id}`, class: 'card-title' }, eng.name), h('p', { class: 'card-years' }, eng.years || ''))),
        fact(eng.oneLiner, 'p', 'card-oneliner'),
        h('div', { class: 'card-play' },
          h('button', { type: 'button', class: 'btn btn-play-sm', 'data-rec': rec.id, 'aria-label': `Play ${eng.name}` }, '▶ Play'),
          h('div', { class: 'meter', 'aria-hidden': 'true' }, h('div', { class: 'meter-fill', 'data-meter': rec.id }))),
        h('p', { class: 'fineprint heard-line' }, 'You hear: ', `${rec.car} (${rec.year})`),
        eng.inOneLine ? h('p', { class: 'one-line' }, h('span', { class: 'one-line-label' }, 'In one line: '), h('q', null, factText(eng.inOneLine))) : null,
        h('h3', { class: 'listen-title' }, 'What to listen for'),
        h('dl', { class: 'listen-list' },
          ['pitch', 'smoothness', 'revRange', 'turbo'].filter((k) => lf[k]).flatMap((k) => [h('dt', null, labels[k] || k), h('dd', null, fact(lf[k]))])),
        eng.cardNote ? fact(eng.cardNote, 'p', 'card-note') : null
      );
      card.style.setProperty('--i', i);
      wrap.append(card);
    });

    // Go deeper: optional topics, all collapsed so the page stays calm
    const deep = $('#learn-deeper');
    deep.textContent = '';
    (L.deeper || []).forEach((sec) => {
      const body = [];
      if (sec.intro) body.push(fact(sec.intro, 'p', 'lede'));
      if (sec.columns) body.push(h('div', { class: 'turbo-grid' }, sec.columns.map((c) =>
        h('div', { class: 'turbo-col' }, h('h3', null, c.heading), h('ul', null, (c.points || []).map((pt) => h('li', null, fact(pt))))))));
      if (sec.steps) body.push(h('ol', { class: 'timeline' }, sec.steps.map((st) =>
        h('li', { class: 'tl-step' + (st.inGame ? ' in-game' : '') },
          h('span', { class: 'tl-year' }, st.year),
          h('div', null, h('p', { class: 'tl-change' }, factText(st.change)), fact(st.why, 'p', 'tl-why'))))));
      if (sec.table) body.push(h('div', { class: 'scroll' }, h('table', { class: 'pitch-table' },
        h('thead', null, h('tr', null, sec.table.head.map((c) => h('th', { scope: 'col' }, c)))),
        h('tbody', null, sec.table.rows.map((r) => h('tr', null, r.map((c) => h('td', null, c))))))));
      if (sec.points) body.push(h('ul', { class: 'mismatch-list' }, sec.points.map((pt) => h('li', null, fact(pt)))));
      if (sec.outro) body.push(fact(sec.outro, 'p', 'fineprint'));
      deep.append(h('details', { class: 'panel deeper-item', id: 'deeper-' + sec.id }, h('summary', null, factText(sec.title)), ...body));
    });

    const a = $('#cmp-a'), b = $('#cmp-b');
    [a, b].forEach((sel) => { sel.textContent = ''; S.playable.forEach((e) => sel.append(h('option', { value: e.id }, e.name))); });
    a.value = S.playable[0] ? S.playable[0].id : '';
    b.value = S.playable[1] ? S.playable[1].id : (S.playable[0] ? S.playable[0].id : '');
  }

  function setLearnNow(text) { $('#learn-now').textContent = text; }
  function markPlaying(recId) {
    document.querySelectorAll('[data-rec]').forEach((btn) => {
      const on = btn.getAttribute('data-rec') === recId;
      btn.classList.toggle('is-playing', on);
      btn.textContent = on ? '■ Stop' : '▶ Play';
    });
  }

  async function playRec(rec, opts) {
    markPlaying(rec.id);
    activeMeter = rec.id;
    const r = await audio.play(rec.file, opts);
    if (activeMeter === rec.id) activeMeter = null;
    markPlaying(null);
    return r;
  }

  let seqToken = 0;
  async function playSequence(list, labelFn) {
    const token = ++seqToken;
    for (let i = 0; i < list.length; i++) {
      if (token !== seqToken) return;
      const { eng, rec, dur } = list[i];
      setLearnNow(labelFn(eng, i));
      const reason = await playRec(rec, { offset: rec.highlight || 0, duration: dur });
      if (reason === 'stopped' || token !== seqToken) return;
      await new Promise((r) => setTimeout(r, 350));
    }
    if (token === seqToken) setLearnNow('');
  }

  // ---------- quiz ----------
  // Recordings available to a level: "regular" leaves out the off-era trick recordings.
  function poolFor(eng, diff) {
    const recs = eng.recordings.filter((r) => diff.pool !== 'regular' || !r.offEra);
    return recs;
  }
  // Order a pool for drawing: different sources first; Medium prefers cars not in Learn; Hard prefers off-era ones.
  function orderPool(recs, diff) {
    const score = (r) => Math.random()
      + (diff.preferQuiz && r.role !== 'learn' ? 1 : 0)
      + (diff.offEraBoost && r.offEra ? diff.offEraBoost : 0);
    const sorted = recs.map((r) => ({ r, s: score(r) })).sort((a, b) => b.s - a.s).map((x) => x.r);
    const seen = new Set(), first = [], later = [];
    sorted.forEach((r) => { const src = r.source || r.id; (seen.has(src) ? later : first).push(r); seen.add(src); });
    return first.concat(later);
  }

  function startRound(diffKey) {
    const diff = S.data.difficulties[diffKey];
    const engs = S.playable;
    const pools = engs.map((e) => orderPool(poolFor(e, diff), diff));
    const total = pools.reduce((s, p) => s + p.length, 0);
    const n = Math.min(S.data.meta.questionsPerRound || 10, total);
    // Spread questions across engines by weight, never more than an engine has distinct recordings (no repeats).
    const w = engs.map((e) => (diff.weights && diff.weights[e.id]) || 1);
    const counts = engs.map(() => 0);
    for (let q = 0; q < n; q++) {
      let best = -1, bestScore = -1;
      engs.forEach((e, k) => {
        if (counts[k] >= pools[k].length) return;
        const sc = w[k] / (counts[k] + 1) + Math.random() * 1e-3;
        if (sc > bestScore) { bestScore = sc; best = k; }
      });
      counts[best]++;
    }
    let qs = [];
    engs.forEach((eng, k) => { for (let j = 0; j < counts[k]; j++) qs.push({ engineId: eng.id, rec: pools[k][j], r: Math.random() }); });
    for (let tries = 0; tries < 60; tries++) {
      qs = shuffle(qs);
      if (!qs.some((q, i) => i > 1 && q.engineId === qs[i - 1].engineId && q.engineId === qs[i - 2].engineId)) break;
    }
    S.round = { diffKey, diff, questions: qs, idx: 0, score: 0, max: qs.length * (diff.pickEra ? 2 : 1), answers: [], stage: 'engine', pending: null, finished: false, playsLeft: null, factsUsed: {} };
    audio.unlock();
    preloadAll();
  }

  function clipFor(q) {
    const d = S.round.diff;
    const full = audio.duration(q.rec.file);
    if (!d.clipSeconds) return { offset: 0, duration: undefined };
    const len = d.clipSeconds;
    // Short slices come from the clip's loud, engine-dominated part (recording.active), never from silence.
    const [a, b] = Array.isArray(q.rec.active) ? q.rec.active : [0.15, Math.max(0.15, full - 0.15)];
    const start = Math.max(0, Math.min(a, full - len));
    if (!d.randomOffset || !full) return { offset: start, duration: len };
    if (b - a < len) return { offset: Math.max(0, Math.min(full - len, (a + b) / 2 - len / 2)), duration: len };
    const lo = start, hi = Math.max(lo, Math.min(b, full) - len);
    return { offset: lo + q.r * (hi - lo), duration: len };
  }

  function playLabel() {
    const R = S.round;
    const first = R.stage !== 'feedback' && R.playsLeft === R.diff.maxPlays;
    const base = first ? 'Play sound' : 'Replay';
    if (R.stage === 'feedback' || !R.diff.maxPlays) return base;
    return R.playsLeft > 0 ? `${base} (${R.playsLeft} left)` : 'No plays left';
  }
  function updatePlayButton() {
    const R = S.round;
    const btn = $('#quiz-play');
    const out = R.diff.maxPlays && R.stage !== 'feedback' && R.playsLeft <= 0 && !audio.playing;
    btn.disabled = !!out;
    if (!audio.playing) { $('#quiz-play-label').textContent = playLabel(); $('#quiz-play .play-icon').textContent = '▶'; }
  }

  function renderQuestion() {
    const R = S.round;
    const q = R.questions[R.idx];
    R.stage = 'engine';
    R.pending = null;
    R.playsLeft = R.diff.maxPlays || null;
    $('#quiz-diff').textContent = R.diff.label;
    $('#quiz-num').textContent = R.idx + 1;
    $('#quiz-total').textContent = R.questions.length;
    $('#quiz-score').textContent = R.score;
    $('#quiz-progress').style.width = `${(R.idx / R.questions.length) * 100}%`;
    const len = R.diff.clipSeconds ? `${R.diff.clipSeconds}-second clip` : 'Full clip';
    const plays = R.diff.maxPlays ? `you can play it ${R.diff.maxPlays} times` : 'replay as often as you like';
    $('#quiz-play-hint').textContent = `${len}; ${plays}.`;
    $('#quiz-newcar').hidden = !(q.rec.role !== 'learn' && R.diffKey !== 'easy');
    $('#feedback').hidden = true;
    $('#feedback').textContent = '';
    renderEngineChoices();
    updatePlayButton();
    const nEra = R.diff.pickEra ? S.data.eras.length : 0;
    $('#keys-hint').textContent = `Keys: P = play · 1–${Math.max(S.playable.length, nEra)} = answer · N = next`;
  }

  function renderEngineChoices() {
    const grid = $('#answer-buttons');
    grid.textContent = '';
    $('#answers-q').textContent = 'Which engine is this?';
    S.playable.forEach((eng, i) => {
      grid.append(h('button', { type: 'button', class: 'btn btn-answer', 'data-engine': eng.id, onclick: () => chooseEngine(eng.id) },
        h('span', { class: 'key', 'aria-hidden': 'true' }, String(i + 1)), h('span', null, eng.name)));
    });
  }

  function renderEraChoices() {
    const grid = $('#answer-buttons');
    grid.textContent = '';
    $('#answers-q').textContent = 'And which rule era?';
    S.data.eras.forEach((era, i) => {
      grid.append(h('button', { type: 'button', class: 'btn btn-answer btn-era', 'data-era': era.id, onclick: () => chooseEra(era.id) },
        h('span', { class: 'key', 'aria-hidden': 'true' }, String(i + 1)),
        h('span', null, era.label, h('small', { class: 'era-sub' }, era.sub || ''))));
    });
    grid.querySelector('button').focus();
    announce('Now pick the era.');
  }

  function chooseEngine(id) {
    const R = S.round;
    if (R.stage !== 'engine') return;
    R.pending = { engineId: id };
    if (R.diff.pickEra) { R.stage = 'era'; renderEraChoices(); }
    else finishQuestion();
  }
  function chooseEra(id) {
    const R = S.round;
    if (R.stage !== 'era') return;
    R.pending.eraId = id;
    finishQuestion();
  }

  // A different fun fact / fan detail each time an engine comes up in a round.
  function nextFrom(eng, key) {
    const R = S.round;
    const pool = eng[key] || [];
    if (!pool.length) return null;
    const used = R.factsUsed[eng.id + key] || (R.factsUsed[eng.id + key] = shuffle(pool.map((_, i) => i)));
    const i = used.shift();
    if (!used.length) R.factsUsed[eng.id + key] = shuffle(pool.map((_, j) => j));
    return pool[i];
  }

  function finishQuestion() {
    const R = S.round;
    const q = R.questions[R.idx];
    const eng = engineById(q.engineId);
    const engineOk = R.pending.engineId === q.engineId;
    const eraOk = R.diff.pickEra ? R.pending.eraId === q.rec.eraId : null;
    // One point for the engine; on Hard, one more point for the era (partial credit, out of 20).
    const pts = (engineOk ? 1 : 0) + (eraOk ? 1 : 0);
    const full = R.diff.pickEra ? 2 : 1;
    const point = pts === full;
    R.score += pts;
    R.answers.push({ engineId: q.engineId, chosen: R.pending.engineId, engineOk, eraOk, eraChosen: R.pending.eraId });
    R.stage = 'feedback';
    $('#quiz-score').textContent = R.score;
    $('#quiz-progress').style.width = `${((R.idx + 1) / R.questions.length) * 100}%`;
    updatePlayButton();

    const grid = $('#answer-buttons');
    grid.textContent = '';
    $('#answers-q').textContent = point ? 'Correct!' : (pts > 0 ? 'Half right.' : 'Not quite.');
    S.playable.forEach((e) => {
      const cls = e.id === q.engineId ? ' is-correct' : (e.id === R.pending.engineId ? ' is-wrong' : '');
      grid.append(h('button', { type: 'button', class: 'btn btn-answer' + cls, disabled: true }, h('span', null, e.name), cls === ' is-correct' ? h('span', { class: 'mark' }, ' ✓') : (cls ? h('span', { class: 'mark' }, ' ✗') : null)));
    });

    const fb = $('#feedback');
    fb.textContent = '';
    fb.className = 'feedback ' + (point ? 'ok' : (pts > 0 ? 'partial' : 'bad'));
    const era = eraById(q.rec.eraId);
    const verdict = engineOk
      ? `Yes, that was a ${eng.name}.`
      : `It was a ${eng.name}. You picked ${engineById(R.pending.engineId).name}.`;
    const eraVerdict = R.diff.pickEra
      ? (eraOk ? ` Era ${era.label}: correct.` : ` Era: this one is from ${era.label}; you said ${eraById(R.pending.eraId).label}.`)
      : '';
    const funFact = nextFrom(eng, 'facts');
    const fanFact = nextFrom(eng, 'fans');
    fb.append(
      h('p', { class: 'fb-verdict' }, h('span', { class: 'fb-icon', 'aria-hidden': 'true' }, point ? '✓' : (pts > 0 ? '½' : '✗')),
        h('span', null, verdict + eraVerdict + ' ', h('span', { class: 'fb-points' }, pts === 0 ? '0 points' : (pts === 1 ? '+1 point' : `+${pts} points`)))),
      h('article', { class: 'info-card' },
        h('section', { class: 'heard' },
          h('h3', null, 'What you just heard'),
          fact(q.rec.heard, 'p', 'heard-text'),
          q.rec.about ? fact(q.rec.about, 'p', 'about-car') : null,
          q.rec.offEra ? h('p', { class: 'offera-note' }, h('strong', null, 'Off-era engine: '), factText(q.rec.offEraNote)) : null,
          !engineOk ? h('button', { type: 'button', class: 'btn btn-ghost btn-diff-play', id: 'hear-diff', onclick: () => hearDifference(engineById(R.pending.engineId), q) },
            `▶ Hear the difference: ${engineById(R.pending.engineId).shortName} (your pick), then this ${eng.shortName}`) : null),
        h('header', { class: 'info-head' },
          h('div', { class: 'card-badge', 'aria-hidden': 'true' }, eng.shortName),
          h('h2', null, `About the ${eng.name}`)),
        fact(eng.eraText, 'p', 'card-era'),
        fact(eng.hook, 'p', 'info-hook'),
        h('dl', { class: 'info-list' },
          h('dt', null, 'Recognise it next time'), h('dd', null, fact(eng.recognise)),
          h('dt', null, 'Why F1 moved on'), h('dd', null, fact(eng.whyChanged)),
          funFact ? [h('dt', null, 'Fun fact'), h('dd', null, fact(funFact))] : null,
          h('dt', null, 'Other famous cars'), h('dd', null, fact(eng.famousCars))),
        fanFact ? h('details', { class: 'fans' }, h('summary', null, 'For the fans'), fact(fanFact, 'p')) : null
      ),
      h('div', { class: 'fb-actions' },
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => replay() }, '↻ Hear it again'),
        h('button', { type: 'button', class: 'btn btn-primary', id: 'next-btn', onclick: () => next() }, R.idx + 1 < R.questions.length ? 'Next question →' : 'See results →'))
    );
    fb.hidden = false;
    announce(verdict + eraVerdict);
    $('#next-btn').focus({ preventScroll: false });
    fb.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  // Contrastive listening after a mistake: the engine you picked (its Learn clip), then the clip you just heard.
  let diffToken = 0;
  async function hearDifference(picked, q) {
    const btn = $('#hear-diff');
    if (btn.dataset.playing === '1') { diffToken++; audio.stop(); return; } // the button is a Stop while its own comparison plays
    audio.stop();                                                          // anything else playing is replaced
    try { audio.unlock(); } catch (e) { showError(e); return; }
    const token = ++diffToken;
    const label = btn.textContent;
    btn.dataset.playing = '1';
    try {
      activeMeter = 'quiz';
      const a = learnRec(picked);
      btn.textContent = `■ Now: ${picked.shortName} (your pick)`;
      if (await audio.play(a.file, { offset: a.highlight || 0, duration: 3.5, gain: a.gain }) === 'stopped' || token !== diffToken) return;
      await new Promise((r) => setTimeout(r, 350));
      if (token !== diffToken) return;
      btn.textContent = `■ Now: ${engineById(q.engineId).shortName} (the answer)`;
      await audio.play(q.rec.file, { offset: q.rec.highlight || 0, duration: 3.5, gain: q.rec.gain });
    } catch (err) { showError(err); }
    finally { if (token === diffToken || btn.dataset.playing === '1') { activeMeter = null; btn.dataset.playing = '0'; btn.textContent = label; } }
  }

  function next() {
    const R = S.round;
    audio.stop();
    if (R.idx + 1 < R.questions.length) { R.idx++; renderQuestion(); $('#quiz-title').focus(); window.scrollTo(0, 0); }
    else { R.finished = true; location.hash = '#end'; }
  }

  async function replay() {
    const R = S.round;
    const q = R.questions[R.idx];
    if (audio.playing) { audio.stop(); return; }
    const limited = R.diff.maxPlays && R.stage !== 'feedback';
    if (limited && R.playsLeft <= 0) return;
    try { audio.unlock(); } catch (e) { showError(e); return; } // inside the tap/click itself, before any await
    try {
      await audio.load(q.rec.file);
      const clip = clipFor(q);
      if (limited) R.playsLeft--;
      $('#quiz-play-label').textContent = 'Stop';
      $('#quiz-play .play-icon').textContent = '■';
      $('#quiz-play').disabled = false;
      activeMeter = 'quiz';
      await audio.play(q.rec.file, { ...clip, gain: q.rec.gain });
    } catch (err) { showError(err); }
    finally { activeMeter = null; updatePlayButton(); }
  }

  // ---------- end ----------
  function renderEnd() {
    const R = S.round;
    const pct = Math.round((R.score / R.max) * 100);
    $('#end-score').textContent = R.score;
    $('#end-max').textContent = R.max;
    const rank = S.data.ranks.slice().sort((a, b) => b.minPercent - a.minPercent).find((r) => pct >= r.minPercent);
    $('#end-rank').textContent = `${rank.title} · ${pct}%`;
    $('#end-line').textContent = rank.line;
    const tb = $('#end-breakdown');
    tb.textContent = '';
    S.playable.forEach((eng) => {
      const asked = R.answers.filter((a) => a.engineId === eng.id);
      if (!asked.length) return;
      const right = asked.filter((a) => a.engineOk).length;
      const wrongs = {};
      asked.filter((a) => !a.engineOk).forEach((a) => { wrongs[a.chosen] = (wrongs[a.chosen] || 0) + 1; });
      const top = Object.entries(wrongs).sort((a, b) => b[1] - a[1])[0];
      tb.append(h('tr', null, h('th', { scope: 'row' }, eng.name), h('td', null, `${right} / ${asked.length}`), h('td', null, top ? `${engineById(top[0]).name} (${top[1]}×)` : '—')));
    });
    const eraNote = $('#end-era');
    if (R.diff.pickEra) {
      const eraRight = R.answers.filter((a) => a.eraOk).length;
      const engRight = R.answers.filter((a) => a.engineOk).length;
      eraNote.textContent = `Engines: ${engRight}/${R.answers.length} points. Eras: ${eraRight}/${R.answers.length} points.`;
    } else eraNote.textContent = '';
    $('#end-again').setAttribute('href', '#quiz-' + R.diffKey);
  }

  // ---------- credits ----------
  let creditsBuilt = false;
  function renderCredits() {
    if (creditsBuilt) return;
    creditsBuilt = true;
    const C = S.data.credits;
    const why = $('#credits-why');
    why.textContent = '';
    why.append(h('h2', null, factText(C.whyTitle)), ...(C.why || []).map((p) => fact(p, 'p')));
    const tbody = $('#credit-rows');
    tbody.textContent = '';
    const counts = {};
    S.engines.forEach((eng) => eng.recordings.forEach((rec) => {
      const c = rec.credit;
      counts[c.status] = (counts[c.status] || 0) + 1;
      tbody.append(h('tr', null,
        h('td', { 'data-l': 'Engine' }, eng.shortName),
        h('td', { 'data-l': 'What you hear' }, `${rec.car} (${rec.year})`, h('br'), h('small', null, eraById(rec.eraId).label + (rec.offEra ? ' · off-era' : ''))),
        h('td', { 'data-l': 'Source' }, h('a', { href: c.sourceUrl, target: '_blank', rel: 'noopener' }, c.title), h('br'), h('small', null, 'by ', c.authorUrl ? h('a', { href: c.authorUrl, target: '_blank', rel: 'noopener' }, c.author) : c.author)),
        h('td', { 'data-l': 'License' }, c.licenseUrl ? h('a', { href: c.licenseUrl, target: '_blank', rel: 'noopener' }, c.license) : c.license, h('br'), licenseTag(rec))));
    }));
    const prow = $('#photo-rows');
    prow.textContent = '';
    S.engines.forEach((eng) => {
      const ph = eng.photo; if (!ph) return; const c = ph.credit;
      prow.append(h('tr', null,
        h('td', { 'data-l': 'Engine' }, eng.shortName),
        h('td', { 'data-l': 'Photo' }, factText(ph.caption)),
        h('td', { 'data-l': 'Source' }, h('a', { href: c.sourceUrl, target: '_blank', rel: 'noopener' }, c.title), h('br'), h('small', null, 'by ', c.authorUrl ? h('a', { href: c.authorUrl, target: '_blank', rel: 'noopener' }, c.author) : c.author)),
        h('td', { 'data-l': 'License' }, c.licenseUrl ? h('a', { href: c.licenseUrl, target: '_blank', rel: 'noopener' }, c.license) : c.license)));
    });
    const labels = S.data.meta.licenseLabels || {};
    $('#credit-summary').textContent = Object.entries(counts).map(([k, v]) => `${v} ${labels[k] || k}`).join(' · ');
  }

  // ---------- meters & tach ----------
  let activeMeter = null;
  function buildTachTicks() {
    const g = $('.tach-ticks');
    if (!g) return;
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (1 - i / 10);
      const r1 = 68, r2 = i % 2 ? 62 : 56;
      const x1 = 100 + r1 * Math.cos(a), y1 = 110 - r1 * Math.sin(a);
      const x2 = 100 + r2 * Math.cos(a), y2 = 110 - r2 * Math.sin(a);
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', x1.toFixed(1)); line.setAttribute('y1', y1.toFixed(1));
      line.setAttribute('x2', x2.toFixed(1)); line.setAttribute('y2', y2.toFixed(1));
      g.append(line);
    }
  }
  let smooth = 0;
  audio.on((ev) => {
    if (ev.type !== 'level') return;
    smooth = smooth * 0.7 + ev.level * 0.3;
    if (activeMeter === 'quiz') {
      const deg = -90 + smooth * 180;
      $('#tach-needle').style.transform = `rotate(${deg.toFixed(1)}deg)`;
    } else if (activeMeter) {
      const el = document.querySelector(`[data-meter="${activeMeter}"]`);
      if (el) el.style.transform = `scaleX(${smooth.toFixed(3)})`;
    }
    if (ev.level === 0 && !audio.playing) {
      $('#tach-needle').style.transform = 'rotate(-90deg)';
      document.querySelectorAll('[data-meter]').forEach((el) => { el.style.transform = 'scaleX(0)'; });
    }
  });

  // ---------- loading ----------
  let preloaded = false;
  function preloadAll() {
    if (preloaded) return;
    preloaded = true;
    S.playable.forEach((e) => e.recordings.forEach((r) => audio.load(r.file).catch(showError)));
  }
  function showError(err) {
    console.error(err);
    const box = $('#load-error');
    box.hidden = false;
    box.textContent = location.protocol === 'file:'
      ? 'This game has to be opened through a web server, not as a file. In this folder run:  python3 -m http.server  and open http://localhost:8000'
      : `Something went wrong loading audio: ${err && err.message ? err.message : err}`;
  }

  // ---------- events ----------
  function wireEvents() {
    window.addEventListener('hashchange', route);

    $('#quiz-play').addEventListener('click', () => replay());

    $('#engine-cards').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-rec]');
      if (!btn) return;
      audio.unlock(); preloadAll();
      const id = btn.getAttribute('data-rec');
      if (btn.classList.contains('is-playing')) { seqToken++; audio.stop(); return; }
      seqToken++;
      const eng = S.engines.find((x) => x.recordings.some((r) => r.id === id));
      const rec = eng.recordings.find((r) => r.id === id);
      setLearnNow('');
      playRec(rec).catch(showError);
    });

    $('#cmp-swap').addEventListener('click', () => { const a = $('#cmp-a'), b = $('#cmp-b'); [a.value, b.value] = [b.value, a.value]; });
    $('#cmp-play').addEventListener('click', () => {
      audio.unlock(); preloadAll();
      const ea = engineById($('#cmp-a').value), eb = engineById($('#cmp-b').value);
      if (!ea || !eb) return;
      playSequence([{ eng: ea, rec: learnRec(ea), dur: 4 }, { eng: eb, rec: learnRec(eb), dur: 4 }],
        (eng, i) => `Now playing ${i ? 'B' : 'A'}: ${eng.name}`).catch(showError);
    });
    $('#play-ladder').addEventListener('click', () => {
      audio.unlock(); preloadAll();
      playSequence(S.playable.map((eng) => ({ eng, rec: learnRec(eng), dur: 3.5 })),
        (eng, i) => `${i + 1} of ${S.playable.length}: ${eng.name}`).catch(showError);
    });
    $('#learn-stop').addEventListener('click', () => { seqToken++; audio.stop(); setLearnNow(''); });

    const unlockOnce = () => { try { audio.unlock(); } catch (e) { showError(e); } };
    // touchend/click/keydown count as a user gesture on iPhone; pointerdown from a finger does not.
    ['touchend', 'click', 'keydown'].forEach((ev) => window.addEventListener(ev, unlockOnce, { once: true, capture: true }));

    document.addEventListener('keydown', (e) => {
      if ($('#screen-quiz').hidden || !S.round || e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'SELECT' || tag === 'INPUT' || tag === 'TEXTAREA') return;
      const R = S.round;
      const k = e.key.toLowerCase();
      if (k === 'p') { e.preventDefault(); replay(); }
      else if (/^[1-9]$/.test(k)) {
        const i = Number(k) - 1;
        if (R.stage === 'engine' && S.playable[i]) { e.preventDefault(); chooseEngine(S.playable[i].id); }
        else if (R.stage === 'era' && S.data.eras[i]) { e.preventDefault(); chooseEra(S.data.eras[i].id); }
      } else if (k === 'n' && R.stage === 'feedback') { e.preventDefault(); next(); }
    });
  }

  // ---------- boot ----------
  async function boot() {
    try {
      const res = await fetch('data/engines.json', { cache: 'no-cache' });
      if (!res.ok) throw new Error(`data/engines.json: HTTP ${res.status}`);
      S.data = await res.json();
    } catch (err) {
      showError(err);
      $('#screen-home').hidden = false;
      return;
    }
    S.engines = S.data.engines;
    S.playable = S.engines.filter((e) => e.recordings && e.recordings.length);

    document.querySelectorAll('[data-text]').forEach((el) => { el.textContent = factText(getPath(S.data, el.getAttribute('data-text'))); });
    const ol = $('#how-to-play');
    S.data.meta.howToPlay.forEach((line) => ol.append(h('li', null, line)));
    document.title = S.data.meta.title;
    buildTachTicks();
    wireEvents();
    route();
  }

  // Read-only hook for automated tests: the recording ids in the current round.
  window.__nteRound = () => (S.round ? S.round.questions.map((q) => q.rec.id) : []);

  boot();
})();
