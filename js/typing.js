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
    this.typed = [];
    this.keys = {};          // { key: { hits, misses, ms } }
    this.correct = 0;        // correct keystrokes
    this.total = 0;          // all keystrokes (backspace not counted)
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
  press(ch) {
    if (this.done) return null;
    const t = this.now();
    if (!this.started) this.start = this.last = t;

    const expected = this.text[this.index];
    const ok = ch === expected;
    const k = statKey(expected);
    const s = this.keys[k] || (this.keys[k] = { hits: 0, misses: 0, ms: 0 });
    if (ok) { s.hits++; s.ms += t - this.last; this.correct++; }
    else s.misses++;
    this.total++;
    this.last = t;

    this.typed.push(ch);
    this.index++;
    if (this.index >= this.text.length) this.end = t;
    return { index: this.index, correct: ok };
  }

  backspace() {
    if (this.done || this.index === 0) return;
    this.index--;
    this.typed.pop();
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
