// Homerow stats page: cards, charts, heatmap, tables, backup/restore.
import { keyScore, exportJSON, importJSON } from './stats.js';
import { lineChart } from './charts.js';
import { createKeyboard } from './keyboard.js';

const $ = id => document.getElementById(id);
let heatKb = null;

const LENGTH_LABEL = { '15s': '15s', '30s': '30s', '60s': '60s', '25w': '25 words', '50w': '50 words' };

function avg(list) {
  return list.length ? list.reduce((a, b) => a + b, 0) / list.length : 0;
}

function keyLabel(k) {
  return k === ' ' ? 'space' : k.replace('&', '&amp;').replace('<', '&lt;');
}

// Green (strong) to red (weak), by where the score sits between the best and worst key.
function heatColor(score, lo, hi) {
  const t = hi > lo ? (score - lo) / (hi - lo) : 0;
  return `color-mix(in srgb, var(--bad) ${Math.round(t * 75)}%, var(--good))`;
}

export function renderStats(data) {
  const sessions = data.sessions;
  $('s-empty').hidden = sessions.length > 0;
  $('s-body').hidden = sessions.length === 0;
  if (!heatKb) heatKb = createKeyboard($('s-heat'));
  heatKb.setHintMode('off');
  if (!sessions.length) return;

  const last10 = sessions.slice(-10);
  $('s-best').textContent = Math.max(...sessions.map(s => s.wpm));
  $('s-avg').textContent = Math.round(avg(last10.map(s => s.wpm)));
  $('s-acc').textContent = (Math.round(avg(last10.map(s => s.acc)) * 10) / 10) + '%';
  $('s-tests').textContent = sessions.length;
  const mins = Math.round(sessions.reduce((a, s) => a + (s.ms || 0), 0) / 60000);
  $('s-time').textContent = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;

  lineChart($('s-wpm-chart'), sessions.map(s => ({ at: s.at, y: s.wpm })), { avg: true, unit: ' wpm' });
  lineChart($('s-acc-chart'), sessions.map(s => ({ at: s.at, y: s.acc })), { unit: '%', max: 100 });

  // Heatmap: only keys with enough presses get a color.
  const scored = Object.entries(data.keys)
    .map(([k, s]) => [k, keyScore(s)])
    .filter(([, sc]) => sc > 0);
  const scores = scored.map(([, sc]) => sc);
  const lo = Math.min(...scores), hi = Math.max(...scores);
  const byKey = Object.fromEntries(scored);
  heatKb.colorKeys(k => (k in byKey ? heatColor(byKey[k], lo, hi) : null));

  // Weakest 5 keys (any key with enough data, letters and symbols).
  const weak = scored.sort((a, b) => b[1] - a[1]).slice(0, 5);
  $('s-weak').innerHTML = weak.length
    ? '<tr><th>Key</th><th>Missed</th><th>Avg time</th></tr>' + weak.map(([k]) => {
        const s = data.keys[k];
        const miss = Math.round((s.misses / (s.hits + s.misses)) * 100);
        const ms = s.hits ? Math.round(s.ms / s.hits) : 0;
        return `<tr><td><kbd>${keyLabel(k)}</kbd></td><td>${miss}%</td><td>${ms} ms</td></tr>`;
      }).join('')
    : '<tr><td class="muted">Not enough data yet. A few more tests will fill this in.</td></tr>';

  // Last 10 tests, newest first.
  $('s-recent').innerHTML = '<tr><th>When</th><th>Mode</th><th>WPM</th><th>Acc</th></tr>' +
    sessions.slice(-10).reverse().map(s => {
      const when = new Date(s.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      const mode = ({ smart: 'Smart', sentences: 'Sentences', lessons: 'Lesson' }[s.mode] || s.mode) + ', ' + (LENGTH_LABEL[s.length] || s.length);
      return `<tr><td>${when}</td><td>${mode}</td><td><b>${s.wpm}</b></td><td>${s.acc}%</td></tr>`;
    }).join('');
}

// Backup buttons. getData() returns current data; setData(d) replaces it.
export function setupBackup(getData, setData) {
  const msg = text => { $('s-msg').textContent = text; };

  $('s-export').addEventListener('click', () => {
    const blob = new Blob([exportJSON(getData())], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `homerow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    msg('Backup saved to your Downloads folder.');
  });

  $('s-import').addEventListener('change', async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const d = importJSON(await file.text());
    if (!d) { msg("Couldn't read that file. Pick a Homerow backup (.json)."); return; }
    if (!confirm(`Replace your current stats with this backup (${d.sessions.length} tests)?`)) return;
    setData(d);
    msg(`Restored ${d.sessions.length} tests.`);
  });
}
