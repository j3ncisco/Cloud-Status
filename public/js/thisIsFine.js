// "This is fine" cosmetic theme. Replaces the status emoji with the dog.
// Operational shows the calm dog. Below 100% the room catches fire: flames
// scale from 0 at 100% to a full 12 at the 60% floor. Below the floor the
// dog reads "All systems down". Stored in localStorage; no server involvement.

const KEY = 'cloud-status-this-is-fine';
const FLOOR = 60;
const MAX_FLAMES = 12;

export function isEnabled() {
  return localStorage.getItem(KEY) === 'on';
}

export function flameCount(pct) {
  if (pct >= 100) return 0;
  if (pct < FLOOR) return MAX_FLAMES;
  return Math.round((100 - pct) / (100 - FLOOR) * MAX_FLAMES);
}

export function isDown(pct) {
  return pct < FLOOR;
}

// Flame x positions across the 480-unit-wide fire scene (240px at half scale).
const XS = [40, 440, 100, 380, 160, 320, 220, 260, 60, 420, 120, 360];
const BASE = 316;

function tongue(cx, height, w, phase, fill) {
  const N = 16, left = [], right = [];
  for (let k = 0; k <= N; k++) {
    const t = k / N;
    const y = BASE - height * t;
    const wob = Math.sin(t * Math.PI * 3.2 + phase) * w * 0.9 * t;
    const hw = w * Math.pow(1 - t, 0.7) + 0.6;
    left.push([cx - hw + wob, y]);
    right.push([cx + hw + wob, y]);
  }
  const pts = left.concat(right.reverse());
  const d = 'M' + pts.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' L') + ' Z';
  return '<path d="' + d + '" fill="' + fill + '" opacity="0.92"/>';
}

function flames(pct) {
  const n = flameCount(pct);
  let out = '';
  for (let i = 0; i < n; i++) {
    const h = 60 + (100 - Math.min(pct, 100)) * 0.8 + ((i * 17) % 30);
    const outer = i % 2 ? '#ff7a1a' : '#ff9f1c';
    out += tongue(XS[i], h, 18, i * 1.3, outer) + tongue(XS[i], h * 0.6, 9, i * 1.3 + 0.8, '#ffd23f');
  }
  return out;
}

export function sceneHTML(pct) {
  const fine = pct >= 100;
  const down = isDown(pct);
  const label = fine
    ? 'Operational: the dog sits calmly'
    : down ? 'All systems down: the room is on fire'
    : flameCount(pct) + ' flames around the dog';
  const overlay = fine ? '' : '<svg viewBox="0 0 480 320" preserveAspectRatio="none">' + flames(pct) + '</svg>';
  return '<div class="fine-scene ' + (fine ? 'fine' : 'notfine') + '" role="img" aria-label="' + label + '">' + overlay + '</div>';
}

// Header button next to Light/Dark. Like that button, the label names the
// view a click switches to: "This is fine" while the emoji shows, "Emoji"
// while the dog shows. aria-pressed tells screen readers the dog is on.
export function initToggle() {
  const btn = document.getElementById('this-is-fine-toggle');
  if (!btn) return;
  const show = () => {
    const on = isEnabled();
    btn.textContent = on ? 'Emoji' : 'This is fine';
    btn.setAttribute('aria-pressed', String(on));
  };
  show();
  btn.addEventListener('click', () => {
    localStorage.setItem(KEY, isEnabled() ? 'off' : 'on');
    show();
    document.dispatchEvent(new CustomEvent('this-is-fine-changed'));
  });
}
