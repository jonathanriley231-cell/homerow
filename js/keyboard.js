// Homerow on-screen keyboard (US QWERTY). Used on the practice page for hints
// and on the stats page as a heatmap.

// Each key: [base char, shifted char, width in units, finger].
// Fingers: lp lr lm li (left pinky..index), ri rm rr rp, th (thumb).
const ROWS = [
  [['`', '~', 1, 'lp'], ['1', '!', 1, 'lp'], ['2', '@', 1, 'lr'], ['3', '#', 1, 'lm'], ['4', '$', 1, 'li'],
   ['5', '%', 1, 'li'], ['6', '^', 1, 'ri'], ['7', '&', 1, 'ri'], ['8', '*', 1, 'rm'], ['9', '(', 1, 'rr'],
   ['0', ')', 1, 'rp'], ['-', '_', 1, 'rp'], ['=', '+', 1, 'rp'], ['backspace', 'delete', 2, 'rp']],
  [['tab', 'tab', 1.5, 'lp'], ['q', 'Q', 1, 'lp'], ['w', 'W', 1, 'lr'], ['e', 'E', 1, 'lm'], ['r', 'R', 1, 'li'],
   ['t', 'T', 1, 'li'], ['y', 'Y', 1, 'ri'], ['u', 'U', 1, 'ri'], ['i', 'I', 1, 'rm'], ['o', 'O', 1, 'rr'],
   ['p', 'P', 1, 'rp'], ['[', '{', 1, 'rp'], [']', '}', 1, 'rp'], ['\\', '|', 1.5, 'rp']],
  [['caps', 'caps', 1.75, 'lp'], ['a', 'A', 1, 'lp'], ['s', 'S', 1, 'lr'], ['d', 'D', 1, 'lm'], ['f', 'F', 1, 'li'],
   ['g', 'G', 1, 'li'], ['h', 'H', 1, 'ri'], ['j', 'J', 1, 'ri'], ['k', 'K', 1, 'rm'], ['l', 'L', 1, 'rr'],
   [';', ':', 1, 'rp'], ["'", '"', 1, 'rp'], ['return', 'return', 2.25, 'rp']],
  [['shift', 'shift', 2.25, 'lp'], ['z', 'Z', 1, 'lp'], ['x', 'X', 1, 'lr'], ['c', 'C', 1, 'lm'], ['v', 'V', 1, 'li'],
   ['b', 'B', 1, 'li'], ['n', 'N', 1, 'ri'], ['m', 'M', 1, 'ri'], [',', '<', 1, 'rm'], ['.', '>', 1, 'rr'],
   ['/', '?', 1, 'rp'], ['shift', 'shift', 2.75, 'rp']],
  [[' ', ' ', 6.25, 'th']],
];

const WORD_KEYS = new Set(['backspace', 'tab', 'caps', 'return', 'shift']);

// char -> { base, shift, hand }
const CHAR_MAP = {};
for (const row of ROWS) {
  for (const [base, shifted, , finger] of row) {
    if (WORD_KEYS.has(base)) continue;
    const hand = finger[0];
    CHAR_MAP[base] = { base, shift: false, hand };
    if (shifted !== base) CHAR_MAP[shifted] = { base, shift: true, hand };
  }
}

export function createKeyboard(el) {
  el.classList.add('kb');
  el.innerHTML = '';
  const byKey = {};
  let shiftCount = 0;

  for (const row of ROWS) {
    const r = document.createElement('div');
    r.className = 'kb-row';
    for (const [base, shifted, width, finger] of row) {
      const k = document.createElement('div');
      k.className = 'key f-' + finger;
      k.dataset.k = base;
      k.style.setProperty('--w', width);
      if (base === 'shift') k.classList.add(shiftCount++ ? 'shift-r' : 'shift-l');
      if (base === 'f' || base === 'j') k.classList.add('bump');
      if (WORD_KEYS.has(base)) {
        k.classList.add('word');
        k.textContent = base;
      } else if (base === ' ') {
        k.classList.add('space');
      } else if (/[a-z]/.test(base)) {
        k.textContent = base;
      } else {
        k.innerHTML = `<small>${shifted}</small><span>${base}</span>`;
      }
      r.appendChild(k);
      (byKey[base] || (byKey[base] = [])).push(k);
    }
    el.appendChild(r);
  }

  let mode = 'next';
  let target = null;
  let lit = [];

  function keysFor(ch) {
    const m = CHAR_MAP[ch];
    if (!m) return [];
    const out = [byKey[m.base][0]];
    // Shift with the opposite hand, the touch-typing way.
    if (m.shift) out.push(el.querySelector(m.hand === 'l' ? '.shift-r' : '.shift-l'));
    return out;
  }

  function paint() {
    for (const k of lit) k.classList.remove('next');
    lit = mode === 'next' && target !== null ? keysFor(target) : [];
    for (const k of lit) k.classList.add('next');
  }

  return {
    // The character the user should type next (null = none).
    showNext(ch) { target = ch; paint(); },

    // 'next' = glow next key + flash errors, 'errors' = flash errors only, 'off' = nothing.
    setHintMode(m) { mode = m; paint(); },

    flashError(pressed, expected) {
      if (mode === 'off') return;
      const wrong = keysFor(pressed).slice(0, 1);
      const should = keysFor(expected).slice(0, 1);
      for (const k of wrong) { k.classList.remove('wrong'); void k.offsetWidth; k.classList.add('wrong'); }
      for (const k of should) { k.classList.remove('should'); void k.offsetWidth; k.classList.add('should'); }
      setTimeout(() => {
        for (const k of wrong) k.classList.remove('wrong');
        for (const k of should) k.classList.remove('should');
      }, 250);
    },

    // Briefly sink the key for a typed character (answers each keystroke).
    press(ch) {
      const k = keysFor(ch)[0];
      if (!k) return;
      k.classList.add('down');
      setTimeout(() => k.classList.remove('down'), 90);
    },

    // Lessons: fade every letter/symbol key not in keys (a string). null = show all.
    setActive(keys) {
      for (const [base, list] of Object.entries(byKey)) {
        const off = keys !== null && !WORD_KEYS.has(base) && base !== ' ' && !keys.includes(base);
        for (const k of list) k.classList.toggle('dim', off);
      }
    },

    // Heatmap: colorFor(baseKey) returns a CSS color or null for no color.
    colorKeys(colorFor) {
      for (const [base, list] of Object.entries(byKey)) {
        const c = colorFor(base);
        for (const k of list) {
          if (c) k.style.setProperty('--heat', c);
          else k.style.removeProperty('--heat');
          k.classList.toggle('heat', !!c);
        }
      }
    },
  };
}
