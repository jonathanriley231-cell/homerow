// Homerow app: wires the typing engine, text, keyboard and saved stats to the page.
import { load, save, mergeKeyStats, weakestKeys } from './stats.js';
import { smartText, sentenceText } from './generator.js';
import { Session } from './typing.js';
import { LESSONS, PASS, passed, keysUpTo, lessonText } from './lessons.js';
import { createKeyboard } from './keyboard.js';
import { renderStats, setupBackup } from './statspage.js';

const $ = id => document.getElementById(id);
const SMART_MIN_SESSIONS = 3;
const DAY = 86400000;

let data = load();
lessonState(data);
let session = null;
let spans = [];        // one span per character of the text
let focus = [];        // weak keys this test is aimed at
let ticker = null;
let finished = false;
const kb = createKeyboard($('keyboard'));
$('keyboard').classList.add('fingers');

// Lesson progress: at = lesson being practiced, unlocked = furthest one opened.
function lessonState(d) {
  d.lessons = { at: 0, unlocked: 0, ...d.lessons };
  return d.lessons;
}

// ---------- settings ----------

function parseLength(len) {
  const n = parseInt(len, 10);
  return len.endsWith('s') ? { ms: n * 1000 } : { words: n };
}

function paintSettings() {
  for (const seg of document.querySelectorAll('.seg')) {
    const v = data.settings[seg.dataset.setting];
    for (const b of seg.querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === v);
  }
  kb.setHintMode(data.settings.hints);
  applyTheme();
}

function applyTheme() {
  const t = data.settings.theme;
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
  $('theme').textContent = { auto: 'Auto', light: 'Light', dark: 'Dark' }[t];
}

for (const seg of document.querySelectorAll('.seg')) {
  seg.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    data.settings[seg.dataset.setting] = b.dataset.v;
    save(data);
    paintSettings();
    b.blur();
    if (seg.dataset.setting !== 'hints') newTest();
  });
}

$('theme').addEventListener('click', e => {
  const order = ['auto', 'light', 'dark'];
  data.settings.theme = order[(order.indexOf(data.settings.theme) + 1) % 3];
  save(data);
  applyTheme();
  e.currentTarget.blur();
});

// ---------- views ----------

function showView(name) {
  for (const t of document.querySelectorAll('.tab')) t.classList.toggle('on', t.dataset.view === name);
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== name;
  if (name === 'practice') newTest();
  else { stopTest(); renderStats(data); }
}

for (const t of document.querySelectorAll('.tab')) {
  t.addEventListener('click', e => { showView(t.dataset.view); e.currentTarget.blur(); });
}

// ---------- text ----------

function makeWords(count) {
  if (data.settings.mode === 'lessons') return lessonText(data.lessons.at, count);
  return data.settings.mode === 'sentences'
    ? sentenceText(count)
    : smartText(focus, count);
}

// Add characters to the text box, grouped into words so lines only break between words.
function appendChars(text) {
  const box = $('text');
  let word = box.lastElementChild;
  if (word && word.lastChild && word.lastChild.textContent === ' ') word = null;
  for (const ch of text) {
    if (!word) {
      word = document.createElement('span');
      word.className = 'w';
      box.appendChild(word);
    }
    const s = document.createElement('span');
    s.className = 'c';
    s.textContent = ch;
    word.appendChild(s);
    spans.push(s);
    if (ch === ' ') word = null;   // a space ends the word
  }
}

function renderText(text) {
  $('text').innerHTML = '';
  $('text').style.transform = '';
  spans = [];
  appendChars(text);
}

// Time tests get more words as you near the end, so the text never runs out.
function extendText() {
  if (!session || session.limitMs === 0) return;
  if (session.text.length - session.index > 80) return;
  const more = ' ' + makeWords(40).join(' ');
  session.text += more;
  appendChars(more);
}

function moveCaret(from, to) {
  if (spans[from]) spans[from].classList.remove('cur');
  if (spans[to]) {
    spans[to].classList.add('cur');
    // Keep the current line as the 2nd of 3 visible lines.
    const line = parseFloat(getComputedStyle($('text')).lineHeight);
    const row = Math.floor(spans[to].offsetTop / line);
    const shift = Math.max(0, row - 1) * line;
    $('text').style.transform = `translateY(${-shift}px)`;
    kb.showNext(session.text[to]);
  } else {
    kb.showNext(null);
  }
}

function showFocus() {
  const el = $('focus');
  el.classList.toggle('lesson', data.settings.mode === 'lessons');
  if (data.settings.mode === 'lessons') {
    const { at, unlocked } = data.lessons;
    const l = LESSONS[at];
    const keys = [...l.keys].map(k => `<kbd>${k}</kbd>`).join(' ');
    const track = LESSONS.map((x, i) => {
      const cls = i === at ? 'here' : i < unlocked ? 'done' : i === unlocked ? 'open' : '';
      return `<button class="step ${cls}" data-at="${i}" title="Lesson ${i + 1}: ${x.keys[0]} and ${x.keys[1]}" ${i > unlocked ? 'disabled' : ''}></button>`;
    }).join('');
    el.innerHTML = `<div class="track">${track}</div>`
      + `<p><b>Lesson ${at + 1} of ${LESSONS.length}</b> ${keys} <span class="tip">${l.tip}</span></p>`;
    return;
  }
  if (data.settings.mode !== 'smart') { el.textContent = ''; return; }
  if (data.sessions.length < SMART_MIN_SESSIONS) {
    const left = SMART_MIN_SESSIONS - data.sessions.length;
    el.textContent = `Warming up: smart practice starts after ${left} more test${left === 1 ? '' : 's'}`;
  } else if (focus.length) {
    el.innerHTML = 'Focusing on ' + focus.map(k => `<kbd>${k}</kbd>`).join(' ');
  } else {
    el.textContent = 'No weak keys yet. Nice.';
  }
}

$('focus').addEventListener('click', e => {
  const b = e.target.closest('.step');
  if (!b || b.disabled) return;
  data.lessons.at = Number(b.dataset.at);
  save(data);
  newTest();
});

// ---------- test lifecycle ----------

function newTest() {
  stopTest();
  finished = false;
  focus = data.sessions.length >= SMART_MIN_SESSIONS ? weakestKeys(data.keys, 3) : [];
  const len = parseLength(data.settings.length);
  const words = makeWords(len.words || 120);
  // Sentence mode may overshoot the word count; trim to the exact count.
  const text = (len.words ? words.slice(0, len.words) : words).join(' ');
  session = new Session(text, { limitMs: len.ms || 0 });
  renderText(text);
  moveCaret(-1, 0);
  showFocus();
  kb.setActive(data.settings.mode === 'lessons' ? keysUpTo(data.lessons.at) : null);
  $('result').hidden = true;
  $('run').hidden = false;
  setBar(0);
  $('live-time').textContent = len.ms ? len.ms / 1000 : 0;
  $('live-time-unit').textContent = len.ms ? 's' : ` / ${len.words}`;
  $('live-wpm').textContent = '0';
  $('live-acc').textContent = '100';
  document.body.classList.remove('typing');
}

// Thin line under the text: how far through the test you are (0 to 1).
function setBar(part) {
  $('bar').style.transform = `scaleX(${Math.min(1, Math.max(0, part))})`;
}

function stopTest() {
  clearInterval(ticker);
  ticker = null;
  document.body.classList.remove('typing');
}

function tick() {
  if (!session || !session.started) return;
  if (session.done) { finish(); return; }
  const r = session.result();
  const len = parseLength(data.settings.length);
  if (len.ms) {
    $('live-time').textContent = Math.max(0, Math.ceil((len.ms - r.ms) / 1000));
    setBar(r.ms / len.ms);
  }
  $('live-wpm').textContent = r.wpm;
  $('live-acc').textContent = r.acc;
}

function updateWordCount() {
  const len = parseLength(data.settings.length);
  if (!len.words) return;
  const doneWords = session.text.slice(0, session.index).split(' ').length - 1;
  $('live-time').textContent = doneWords;
  setBar(session.index / session.text.length);
}

// Lessons are slower on purpose, so lessons and normal tests are compared separately.
function sameKind() {
  const lessons = data.settings.mode === 'lessons';
  return data.sessions.filter(s => (s.mode === 'lessons') === lessons);
}

function average7(before) {
  const recent = sameKind().filter(s => s.at >= before - 7 * DAY && s.at < before);
  if (!recent.length) return null;
  return Math.round(recent.reduce((a, s) => a + s.wpm, 0) / recent.length);
}

function finish() {
  if (finished) return;
  finished = true;
  stopTest();
  const r = session.result();
  const at = Date.now();
  const avg = average7(at);
  const before = sameKind();
  const best = before.length ? Math.max(...before.map(s => s.wpm)) : null;
  const lesson = data.settings.mode === 'lessons' ? data.lessons.at : null;

  // Skip empty tests (nothing typed right).
  if (r.wpm > 0) {
    data.sessions.push({
      at, mode: data.settings.mode, length: data.settings.length,
      wpm: r.wpm, acc: r.acc, ms: r.ms, keys: r.keys,
      ...(lesson === null ? {} : { lesson }),
    });
    data.keys = mergeKeyStats(data.keys, r.keys);
    save(data);
  }

  if (session.limitMs) $('live-time').textContent = 0;
  $('live-wpm').textContent = r.wpm;
  $('live-acc').textContent = r.acc;
  showFocus();
  $('r-wpm').textContent = r.wpm;
  $('r-acc').textContent = r.acc;
  const isBest = best !== null && r.wpm > best;
  $('result').classList.toggle('best', isBest);
  $('r-compare').textContent = isBest
    ? `New personal best. The old one was ${best} wpm.`
    : avg === null
    ? 'Your first test this week.'
    : r.wpm === avg
      ? `Right on your 7-day average of ${avg}.`
    : r.wpm > avg
      ? `${r.wpm - avg} above your 7-day average of ${avg}.`
      : `${avg - r.wpm} below your 7-day average of ${avg}.`;
  const missed = Object.entries(r.keys)
    .filter(([, s]) => s.misses > 0)
    .sort((a, b) => b[1].misses - a[1].misses)
    .slice(0, 3)
    .map(([k]) => `<kbd>${k === ' ' ? 'space' : k.replace('<', '&lt;')}</kbd>`);
  $('r-weak').innerHTML = missed.length ? 'Most missed: ' + missed.join(' ') : 'No missed keys. Clean run.';
  showLessonResult(lesson, r);
  $('run').hidden = true;
  $('result').hidden = false;
  setBar(1);
  kb.showNext(null);
}

// Lessons: unlock the next one after a good run, or say what's still needed.
function showLessonResult(lesson, r) {
  const el = $('r-lesson');
  el.hidden = lesson === null;
  $('r-again-label').textContent = 'Go again';
  if (lesson === null) return;
  const ok = passed(r);
  el.classList.toggle('pass', ok);
  const last = lesson === LESSONS.length - 1;
  if (ok && last) {
    el.textContent = 'Passed the last lesson. You know every key. Switch to Smart to build speed.';
  } else if (ok) {
    const l = data.lessons;
    l.unlocked = Math.max(l.unlocked, lesson + 1);
    l.at = lesson + 1;
    save(data);
    el.textContent = `Lesson ${lesson + 1} passed.`;
    $('r-again-label').textContent = `Start lesson ${lesson + 2}`;
  } else {
    el.textContent = `To pass: ${PASS.acc}% accuracy and ${PASS.wpm} wpm. Slow down and stay accurate.`;
  }
  showFocus();
}

$('r-again').addEventListener('click', e => { e.currentTarget.blur(); newTest(); });
$('s-start').addEventListener('click', e => { e.currentTarget.blur(); showView('practice'); });

// ---------- keys ----------

document.addEventListener('keydown', e => {
  if ($('practice').hidden) return;
  // Leave shortcuts like Cmd+R and Cmd+Tab alone.
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (e.key === 'Tab') { e.preventDefault(); newTest(); return; }
  if (e.key === 'Escape') { e.preventDefault(); newTest(); return; }
  if (finished) {
    if (e.key === 'Enter') { e.preventDefault(); newTest(); }
    return;
  }

  if (e.key === 'Backspace') {
    e.preventDefault();
    // Wrong letters never go in, so there is nothing to delete. Just clear the red.
    if (spans[session.index]) spans[session.index].classList.remove('bad');
    return;
  }

  if (e.key.length !== 1) return;   // Shift, arrows, F-keys, etc.
  e.preventDefault();

  if (!session.started) {
    document.body.classList.add('typing');
    ticker = setInterval(tick, 200);
  }
  const from = session.index;
  const expected = session.text[from];
  const res = session.press(e.key);
  if (!res) { finish(); return; }
  if (!res.correct) {
    // Stay on this letter until the right key is pressed.
    spans[from].classList.add('bad');
    kb.flashError(e.key, expected);
    return;
  }
  spans[from].classList.remove('bad');
  spans[from].classList.add('ok');
  kb.press(e.key);
  extendText();
  moveCaret(from, session.index);
  updateWordCount();
  if (session.done) finish();
});

// Leaving the tab mid-test throws the test away instead of saving half of it.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && session && session.started && !finished) newTest();
});

// Moving the mouse brings the faded controls back.
document.addEventListener('mousemove', () => document.body.classList.remove('typing'));

// ---------- start ----------

setupBackup(() => data, d => {
  data = d;
  lessonState(data);
  save(data);
  paintSettings();
  renderStats(data);
});

paintSettings();
newTest();

// For debugging in the console.
window.__hr = { get data() { return data; }, get session() { return session; }, newTest };
