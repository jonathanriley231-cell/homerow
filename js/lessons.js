// Homerow lessons: learn touch typing a few keys at a time, starting on the home row.
import { WORDS } from './words.js';

// Each lesson adds two keys (one per hand) and says which finger to use.
export const LESSONS = [
  { keys: 'fj', tip: 'Rest your fingers on the home row: left on A S D F, right on J K L ;. Feel the bumps on F and J. Index fingers type F and J.' },
  { keys: 'dk', tip: 'Middle fingers type D and K.' },
  { keys: 'sl', tip: 'Ring fingers type S and L. They feel weak at first. That goes away.' },
  { keys: 'a;', tip: 'Pinkies type A and ;.' },
  { keys: 'gh', tip: 'Index fingers reach in for G and H, then come back to F and J.' },
  { keys: 'ei', tip: 'Middle fingers reach up for E and I.' },
  { keys: 'ru', tip: 'Index fingers reach up for R and U.' },
  { keys: 'ty', tip: 'Index fingers reach up and in for T and Y.' },
  { keys: 'wo', tip: 'Ring fingers reach up for W and O.' },
  { keys: 'qp', tip: 'Pinkies reach up for Q and P.' },
  { keys: 'vm', tip: 'Index fingers reach down for V and M.' },
  { keys: 'c,', tip: 'Middle fingers reach down for C and the comma.' },
  { keys: 'bn', tip: 'Index fingers reach down and in for B and N.' },
  { keys: 'x.', tip: 'Ring fingers reach down for X and the period.' },
  { keys: 'z/', tip: 'Pinkies reach down for Z and /.' },
];

// What it takes to unlock the next lesson. Accuracy first: speed comes later.
export const PASS = { acc: 95, wpm: 12 };

export function passed(result) {
  return result.acc >= PASS.acc && result.wpm >= PASS.wpm;
}

// Every key learned up to and including lesson i.
export function keysUpTo(i) {
  return LESSONS.slice(0, i + 1).map(l => l.keys).join('');
}

function pick(list, rand) {
  return list[Math.floor(rand() * list.length)];
}

// A made-up drill "word" of 2 to 4 keys, about half of them the new keys.
function drill(known, fresh, rand) {
  const len = 2 + Math.floor(rand() * 3);
  let w = '';
  for (let i = 0; i < len; i++) w += rand() < 0.5 ? pick(fresh, rand) : pick(known, rand);
  return w;
}

// count words for lesson i: real words that use only learned keys (once there
// are enough of them) mixed with short drills that lean on the new keys.
export function lessonText(i, count, rand = Math.random) {
  const known = [...keysUpTo(i)];
  const fresh = [...LESSONS[i].keys];
  const allowed = new Set(known);
  const real = WORDS.filter(w => w.length >= 2 && [...w].every(ch => allowed.has(ch)));
  const withNew = real.filter(w => fresh.some(ch => w.includes(ch)));
  // Few real words early on (only F and J), more as the lessons go.
  const realShare = Math.min(0.7, real.length / 60);
  const marks = fresh.filter(ch => ch === ',' || ch === '.');

  const out = [];
  while (out.length < count) {
    let w;
    if (real.length && rand() < realShare) {
      w = withNew.length && rand() < 0.6 ? pick(withNew, rand) : pick(real, rand);
      if (marks.length && rand() < 0.3) w += pick(marks, rand);
    } else {
      w = drill(known, fresh, rand);
    }
    if (w !== out[out.length - 1]) out.push(w);
  }
  return out;
}
