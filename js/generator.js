// Homerow text generator: smart practice (weak-key words) and sentences.
import { WORDS, SENTENCES } from './words.js';

// Share of words drawn from the "uses a focus letter" pool. The rest come from
// the whole list so the text still reads like normal English.
const FOCUS_SHARE = 0.6;

function pick(list, rand) {
  return list[Math.floor(rand() * list.length)];
}

// Pick from items using weights (same length arrays).
function pickWeighted(items, weights, total, rand) {
  let r = rand() * total;
  for (let i = 0; i < items.length; i++) {
    r -= weights[i];
    if (r < 0) return items[i];
  }
  return items[items.length - 1];
}

// count words, leaning toward words that contain the focus letters.
// Words with more focus letters are picked more often.
export function smartText(focus, count, rand = Math.random) {
  const letters = (focus || []).filter(Boolean);
  const pool = [], weights = [];
  for (const w of WORDS) {
    const n = letters.filter(ch => w.includes(ch)).length;
    if (n) { pool.push(w); weights.push(n); }
  }
  const total = weights.reduce((a, b) => a + b, 0);

  const out = [];
  while (out.length < count) {
    const w = pool.length && rand() < FOCUS_SHARE
      ? pickWeighted(pool, weights, total, rand)
      : pick(WORDS, rand);
    if (w !== out[out.length - 1]) out.push(w);
  }
  return out;
}

// Whole sentences until there are at least count words.
export function sentenceText(count, rand = Math.random) {
  const out = [];
  let last = null;
  while (out.length < count) {
    const s = pick(SENTENCES, rand);
    if (s === last) continue;
    last = s;
    out.push(...s.split(' '));
  }
  return out;
}
