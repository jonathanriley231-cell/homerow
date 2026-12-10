// Homerow stats: speed/accuracy math, per-key scores, and saving to the browser.

export const KEY = 'homerow.v1';

// Words per minute: every 5 correct characters counts as one word.
export function wpm(correctChars, ms) {
  if (!ms) return 0;
  return Math.round((correctChars / 5) / (ms / 60000));
}

// Percent of keystrokes that were right, to 1 decimal.
export function accuracy(correct, total) {
  if (!total) return 100;
  return Math.round((correct / total) * 1000) / 10;
}

// KeyStats = { [key]: { hits, misses, ms } }, where ms = total time-to-press on hits.
export function mergeKeyStats(total, session) {
  const out = {};
  for (const src of [total, session]) {
    for (const [k, s] of Object.entries(src || {})) {
      const o = out[k] || (out[k] = { hits: 0, misses: 0, ms: 0 });
      o.hits += s.hits || 0;
      o.misses += s.misses || 0;
      o.ms += s.ms || 0;
    }
  }
  return out;
}

// Higher = weaker key. Not enough data (under 5 presses) = 0.
export function keyScore(s) {
  const n = (s.hits || 0) + (s.misses || 0);
  if (n < 5) return 0;
  const errorRate = s.misses / n;
  const avgMs = s.hits ? s.ms / s.hits : 1000;
  return errorRate * 2 + avgMs / 1000;
}

// The n weakest letters, weakest first.
export function weakestKeys(stats, n = 3) {
  return Object.entries(stats || {})
    .filter(([k]) => /^[a-z]$/.test(k))
    .map(([k, s]) => [k, keyScore(s)])
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k]) => k);
}

export function emptyData() {
  return {
    version: 1,
    sessions: [],
    keys: {},
    settings: { mode: 'smart', length: '30s', hints: 'next', theme: 'auto' },
  };
}

function isData(d) {
  return d && typeof d === 'object' && d.version === 1 &&
    Array.isArray(d.sessions) && d.keys && typeof d.keys === 'object' &&
    d.settings && typeof d.settings === 'object';
}

export function exportJSON(data) {
  return JSON.stringify(data, null, 2);
}

// Returns the data, or null if the text isn't a Homerow backup.
export function importJSON(text) {
  try {
    const d = JSON.parse(text);
    return isData(d) ? d : null;
  } catch {
    return null;
  }
}

export function load() {
  try {
    const d = importJSON(localStorage.getItem(KEY));
    if (!d) return emptyData();
    d.settings = { ...emptyData().settings, ...d.settings };
    return d;
  } catch {
    return emptyData();
  }
}

export function save(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}
