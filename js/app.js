// Homerow app: wires the typing engine, text, keyboard and saved stats to the page.
import { load, save, mergeKeyStats, weakestKeys } from './stats.js';
import { smartText, sentenceText } from './generator.js';
import { Session } from './typing.js';
import { createKeyboard } from './keyboard.js';
import { renderStats, setupBackup } from './statspage.js';

const $ = id => document.getElementById(id);
const SMART_MIN_SESSIONS = 3;
const DAY = 86400000;

let data = load();
let session = null;
let spans = [];        // one span per character of the text
let focus = [];        // weak keys this test is aimed at
let ticker = null;
let finished = false;
const kb = createKeyboard($('keyboard'));
$('keyboard').classList.add('fingers');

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
  $('result').hidden = true;
  $('textbox').hidden = false;
  $('live-time').textContent = len.ms ? len.ms / 1000 : 0;
  $('live-time-unit').textContent = len.ms ? 's' : ` / ${len.words}`;
  $('live-wpm').textContent = '0';
  $('live-acc').textContent = '100';
  document.body.classList.remove('typing');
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
  if (len.ms) $('live-time').textContent = Math.max(0, Math.ceil((len.ms - r.ms) / 1000));
  $('live-wpm').textContent = r.wpm;
  $('live-acc').textContent = r.acc;
}

function updateWordCount() {
  const len = parseLength(data.settings.length);
  if (!len.words) return;
  const doneWords = session.text.slice(0, session.index).split(' ').length - 1;
  $('live-time').textContent = doneWords;
}

function average7(before) {
  const recent = data.sessions.filter(s => s.at >= before - 7 * DAY && s.at < before);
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

  // Skip empty tests (nothing typed right).
  if (r.wpm > 0) {
    data.sessions.push({
      at, mode: data.settings.mode, length: data.settings.length,
      wpm: r.wpm, acc: r.acc, ms: r.ms, keys: r.keys,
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
  $('r-compare').textContent = avg === null
    ? 'Your first test this week.'
    : r.wpm >= avg
      ? `${r.wpm - avg} above your 7-day average of ${avg}.`
      : `${avg - r.wpm} below your 7-day average of ${avg}.`;
  const missed = Object.entries(r.keys)
    .filter(([, s]) => s.misses > 0)
    .sort((a, b) => b[1].misses - a[1].misses)
    .slice(0, 3)
    .map(([k]) => `<kbd>${k === ' ' ? 'space' : k.replace('<', '&lt;')}</kbd>`);
  $('r-weak').innerHTML = missed.length ? 'Most missed: ' + missed.join(' ') : 'No missed keys. Clean run.';
  $('textbox').hidden = true;
  $('result').hidden = false;
  kb.showNext(null);
}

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
    const from = session.index;
    session.backspace();
    if (session.index !== from) {
      spans[session.index].classList.remove('ok', 'bad');
      moveCaret(from, session.index);
      updateWordCount();
    }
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
  spans[from].classList.add(res.correct ? 'ok' : 'bad');
  if (res.correct) kb.press(e.key);
  else kb.flashError(e.key, expected);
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
  save(data);
  paintSettings();
  renderStats(data);
});

paintSettings();
newTest();

// For debugging in the console.
window.__hr = { get data() { return data; }, get session() { return session; }, newTest };
