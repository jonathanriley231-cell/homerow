// Homerow typing engine: one test from first keystroke to result.
import { wpm, accuracy } from './stats.js';

// Stats are kept per key on the keyboard, so 'A' counts toward 'a'.
function statKey(ch) {
  return /[A-Z]/.test(ch) ? ch.toLowerCase() : ch;
}

export class Session {
  // text: what to type. limitMs: time limit (time tests). now: clock, for tests.
  constructor(text, { limitMs = 0, now = () => performance.now() } = {}) {
    this.text = text;
    this.limitMs = limitMs;
    this.now = now;
    this.index = 0;
    this.stuck = false;      // true after a wrong key, until the right one
    this.typed = [];
    this.keys = {};          // { key: { hits, misses, ms } }
    this.correct = 0;        // letters typed right
    this.total = 0;          // letters typed right + letters missed (one miss max per letter)
    this.start = null;
    this.last = null;        // time of the previous keystroke
    this.end = null;
  }

  get started() {
    return this.start !== null;
  }

  get done() {
    if (this.end !== null) return true;
    if (!this.started) return false;
    if (this.limitMs && this.now() - this.start >= this.limitMs) {
      this.end = this.start + this.limitMs;
      return true;
    }
    return false;
  }

  // One printable character. Returns { index, correct } or null if the test is over.
  // A wrong key keeps the cursor on the same letter. Extra wrong keys on that
  // letter don't count again, so one slip is one mistake.
  press(ch) {
    if (this.done) return null;
    const t = this.now();
    if (!this.started) this.start = this.last = t;

    const expected = this.text[this.index];
    const ok = ch === expected;
    const k = statKey(expected);
    const s = this.keys[k] || (this.keys[k] = { hits: 0, misses: 0, ms: 0 });
    if (!ok) {
      if (!this.stuck) { s.misses++; this.total++; }
      this.stuck = true;
      this.last = t;
      return { index: this.index, correct: false };
    }
    s.hits++;
    s.ms += t - this.last;
    this.correct++;
    this.total++;
    this.last = t;
    this.stuck = false;

    this.typed.push(ch);
    this.index++;
    if (this.index >= this.text.length) this.end = t;
    return { index: this.index, correct: true };
  }

  result() {
    if (!this.started) return { wpm: 0, acc: 100, ms: 0, keys: {} };
    this.done; // sets end if the time ran out
    const endAt = this.end ?? this.now();
    const ms = Math.round(endAt - this.start);
    const correctChars = this.typed.filter((c, i) => c === this.text[i]).length;
    return {
      wpm: wpm(correctChars, ms),
      acc: accuracy(this.correct, this.total),
      ms,
      keys: this.keys,
    };
  }
}
