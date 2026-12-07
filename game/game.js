/* ============================================================
   STARFALL SURVEY — an original space exploration game
   Pilot the survey ship SSV Pelangi through the Arunika system:
   chart 5 sites, harvest ore & data, mind fuel & hull, and
   bring the survey home to Nusa Station.
   All art is drawn procedurally on canvas; all sounds are
   synthesized with WebAudio. No network requests, no assets
   loaded from anywhere. Fully offline.
   ============================================================ */

'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 800;
const WORLD = { w: 3200, h: 2400 };

/* ---------------- world data (original names & places) ---------------- */
const SUN = { x: 300, y: 300, r: 130, rad: 350, name: 'Arunika Star' };

const SITES = [
  { id: 'vela',   name: 'Vela Prime',  kind: 'rock',    x: 560,  y: 950,  r: 72, ore: 46, data: 12,
    blurb: 'Iron-rich highlands under a thin amber sky.' },
  { id: 'tirta',  name: 'Tirta',       kind: 'ocean',   x: 2650, y: 560,  r: 82, ore: 8,  data: 48,
    blurb: 'A world ocean. Something glows beneath the ice shelf.' },
  { id: 'agni',   name: 'Agni',        kind: 'volcanic',x: 2780, y: 1880, r: 66, ore: 34, data: 30,
    blurb: 'Lava rivers. Rich veins — and a hot temper.', hot: true },
  { id: 'kala',   name: 'Kala Belt',   kind: 'belt',    x: 1250, y: 2050, r: 150, ore: 40, data: 18,
    blurb: 'A shattered moon. Ore everywhere — so are the rocks.' },
  { id: 'surya',  name: 'Surya Gate',  kind: 'gate',    x: 640,  y: 1780, r: 58, ore: 6,  data: 60,
    blurb: 'An ancient ring, older than any chart. It hums.' },
];
const STATION = { id: 'nusa', name: 'Nusa Station', x: 1650, y: 1250, r: 64 };

/* ---------------- game state ---------------- */
const S = {
  state: 'menu',            // menu | playing | paused | won | lost
  time: 0,                  // mission seconds
  ship: { x: STATION.x + 150, y: STATION.y + 40, vx: 0, vy: 0, angle: -Math.PI / 2, r: 14 },
  fuel: 100, hull: 100, ore: 0, data: 0,
  surveyed: {},             // siteId -> true
  log: [],                  // {t, text}
  scan: null,               // {site, progress}
  docked: false,
  autopilot: null,          // {x, y, siteId?}
  shake: 0, invuln: 0,
  keys: {}, muted: false,
  asteroids: [],
  particles: [],
  flare: 0,                 // solar flare timer (visual)
  stars: [],
  endStats: null,
};
const SURVEY_TOTAL = SITES.length;

function solClock() {
  const sol = 1 + Math.floor(S.time / 90);
  const m = Math.floor(S.time / 60), s = Math.floor(S.time % 60);
  return { sol, clock: String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') };
}

/* ---------------- deterministic stars & asteroids ---------------- */
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
(function initStars() {
  const rnd = mulberry32(20261206);
  for (let layer = 0; layer < 3; layer++) {
    const arr = [];
    for (let i = 0; i < 130; i++) {
      arr.push({ x: rnd() * WORLD.w, y: rnd() * WORLD.h, r: 0.6 + rnd() * (1.6 - layer * 0.4), a: 0.35 + rnd() * 0.6, tw: rnd() * Math.PI * 2 });
    }
    S.stars.push(arr);
  }
})();
(function initAsteroids() {
  const rnd = mulberry32(77);
  for (let i = 0; i < 26; i++) {
    const a = rnd() * Math.PI * 2, d = 40 + rnd() * 210;
    S.asteroids.push({
      x: SITES[3].x + Math.cos(a) * d, y: SITES[3].y + Math.sin(a) * d,
      r: 12 + rnd() * 22, vx: (rnd() - 0.5) * 14, vy: (rnd() - 0.5) * 14,
      rot: rnd() * Math.PI * 2, vr: (rnd() - 0.5) * 0.6, seed: rnd() * 10,
    });
  }
  // a few drifters elsewhere
  for (let i = 0; i < 6; i++) {
    S.asteroids.push({
      x: 400 + rnd() * 2400, y: 300 + rnd() * 1800,
      r: 10 + rnd() * 14, vx: (rnd() - 0.5) * 10, vy: (rnd() - 0.5) * 10,
      rot: rnd() * Math.PI * 2, vr: (rnd() - 0.5) * 0.5, seed: rnd() * 10,
    });
  }
})();

/* ---------------- audio (synthesized, no files) ---------------- */
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function beep(freq, dur, type, vol, slideTo) {
  if (S.muted) return;
  const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(vol || 0.08, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  o.connect(g); g.connect(ac.destination);
  o.start(); o.stop(ac.currentTime + dur);
}
const sfx = {
  scan: () => beep(880, 0.12, 'sine', 0.05),
  done: () => { beep(523, 0.12, 'sine', 0.08); setTimeout(() => beep(784, 0.18, 'sine', 0.08), 110); },
  hit: () => beep(140, 0.25, 'sawtooth', 0.12, 60),
  dock: () => { beep(392, 0.1, 'sine', 0.07); setTimeout(() => beep(523, 0.14, 'sine', 0.07), 100); },
  warn: () => beep(220, 0.2, 'square', 0.05, 180),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.22, 'sine', 0.09), i * 140)),
  lose: () => [400, 300, 200, 120].forEach((f, i) => setTimeout(() => beep(f, 0.25, 'sawtooth', 0.07), i * 160)),
};

/* ---------------- DOM helpers ---------------- */
const $ = (id) => document.getElementById(id);
const hud = $('hud'), menuEl = $('menu'), endEl = $('end'), pauseEl = $('pause');
const logEl = $('log'), toastEl = $('toast'), scanPanel = $('scan-panel');

function addLog(text, important) {
  const { sol, clock } = solClock();
  S.log.unshift({ t: 'SOL ' + sol + ' ' + clock, text, important });
  if (S.log.length > 40) S.log.pop();
  renderLog();
}
function renderLog() {
  if (!S.log.length) { logEl.innerHTML = '<div class="log-empty">No discoveries yet. Fly to a site and scan it.</div>'; return; }
  logEl.innerHTML = S.log.slice(0, 12).map(e =>
    '<div class="log-entry"><span class="log-time">' + e.t + '</span>' + e.text + '</div>').join('');
}
let toastTimer = null;
function toast(msg, ms) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), ms || 2600);
}

/* ---------------- input ---------------- */
const KEYMAP = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.code === 'KeyM') { S.muted = !S.muted; toast(S.muted ? 'Sound off' : 'Sound on', 1200); return; }
  if (e.code === 'KeyP' && (S.state === 'playing' || S.state === 'paused')) { togglePause(); return; }
  if (e.code === 'KeyR' && (S.state === 'won' || S.state === 'lost' || S.state === 'playing')) { restart(); return; }
  if (e.code === 'KeyE') { tryStartScan(); return; }
  S.keys[KEYMAP[e.code] || e.code] = true;
});
window.addEventListener('keyup', (e) => { S.keys[KEYMAP[e.code] || e.code] = false; });

canvas.addEventListener('click', (e) => {
  if (S.state !== 'playing') return;
  const rect = canvas.getBoundingClientRect();
  const sx = (e.clientX - rect.left) * (W / rect.width);
  const sy = (e.clientY - rect.top) * (H / rect.height);
  const wx = sx + cam.x, wy = sy + cam.y;
  // click a site / station -> autopilot there
  const target = nearestSite(wx, wy, 90) || (dist(wx, wy, STATION.x, STATION.y) < STATION.r + 60 ? STATION : null);
  if (target) {
    S.autopilot = { x: target.x, y: target.y, siteId: target.id, name: target.name };
    toast('Autopilot: ' + target.name);
    if (target.id !== 'nusa') beep(660, 0.08, 'sine', 0.05);
    return;
  }
  // click empty space -> fly there
  S.autopilot = { x: wx, y: wy, siteId: null, name: null };
});
function nearestSite(x, y, maxD) {
  let best = null, bd = maxD;
  for (const s of SITES) { const d = dist(x, y, s.x, s.y); if (d < s.r + bd && d < bd + s.r) { if (d - s.r < bd) { best = s; bd = d - s.r; } } }
  return best;
}
function dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }

$('btn-start').addEventListener('click', () => { audio(); startGame(); });
$('btn-again').addEventListener('click', () => { restart(); });
$('btn-resume').addEventListener('click', () => togglePause());
$('btn-how').addEventListener('click', () => $('how').classList.toggle('hidden'));

/* ---------------- game flow ---------------- */
function startGame() {
  S.state = 'playing';
  menuEl.classList.add('hidden');
  endEl.classList.add('hidden');
  hud.classList.remove('hidden');
  addLog('Mission start. SSV Pelangi departed <b>Nusa Station</b>. Survey all 5 sites, then come home.');
  toast('Survey all 5 sites, then dock at Nusa Station');
  audio();
}
function restart() {
  S.state = 'playing';
  S.time = 0; S.fuel = 100; S.hull = 100; S.ore = 0; S.data = 0;
  S.surveyed = {}; S.log = []; S.scan = null; S.docked = false;
  S.autopilot = null; S.shake = 0; S.invuln = 0; S.particles = [];
  S.ship = { x: STATION.x + 150, y: STATION.y + 40, vx: 0, vy: 0, angle: -Math.PI / 2, r: 14 };
  endEl.classList.add('hidden'); pauseEl.classList.add('hidden'); menuEl.classList.add('hidden');
  hud.classList.remove('hidden');
  addLog('Mission restart. SSV Pelangi departed <b>Nusa Station</b>.');
  toast('Mission restarted');
}
function togglePause() {
  if (S.state === 'playing') { S.state = 'paused'; pauseEl.classList.remove('hidden'); }
  else if (S.state === 'paused') { S.state = 'playing'; pauseEl.classList.add('hidden'); }
}
function surveyedCount() { return Object.keys(S.surveyed).length; }
function endGame(won, reason) {
  S.state = won ? 'won' : 'lost';
  const { sol, clock } = solClock();
  $('end-title').textContent = won ? 'MISSION COMPLETE' : 'MISSION LOST';
  $('end-text').innerHTML = won
    ? 'All 5 sites surveyed and the Pelangi is home safe. The Arunika charts are complete — <b>' + S.data + ' data</b> and <b>' + S.ore + ' ore</b> secured for the fleet.'
    : reason;
  $('end-stats').innerHTML =
    '<span>SITES<b>' + surveyedCount() + '/5</b></span>' +
    '<span>ORE<b>' + S.ore + '</b></span>' +
    '<span>DATA<b>' + S.data + '</b></span>' +
    '<span>TIME<b>SOL ' + sol + ' ' + clock + '</b></span>';
  endEl.classList.remove('hidden');
  scanPanel.classList.add('hidden');
  if (won) sfx.win(); else sfx.lose();
  S.endStats = { won, sites: surveyedCount(), ore: S.ore, data: S.data, sol, clock };
}

/* ---------------- scanning ---------------- */
function siteInRange(site) {
  return dist(S.ship.x, S.ship.y, site.x, site.y) < site.r + 95;
}
function tryStartScan() {
  if (S.state !== 'playing' || S.scan) return;
  for (const s of SITES) {
    if (!S.surveyed[s.id] && siteInRange(s)) {
      S.scan = { site: s, progress: 0 };
      $('scan-name').textContent = 'SCANNING — ' + s.name.toUpperCase();
      scanPanel.classList.remove('hidden');
      sfx.scan();
      return;
    }
  }
}
function finishScan(site) {
  S.surveyed[site.id] = true;
  S.ore += site.ore; S.data += site.data;
  S.scan = null;
  scanPanel.classList.add('hidden');
  sfx.done();
  addLog('Surveyed <b>' + site.name + '</b> — ' + site.blurb + ' <b>+' + site.ore + ' Ore, +' + site.data + ' Data</b>.', true);
  burst(site.x, site.y, '#7ce0ff', 26);
  if (surveyedCount() === SURVEY_TOTAL) {
    toast('All sites surveyed! Return and dock at Nusa Station');
    addLog('<b>All 5 sites surveyed.</b> Bring the survey home — dock at <b>Nusa Station</b>.', true);
  } else {
    toast(site.name + ' surveyed! +' + site.ore + ' Ore, +' + site.data + ' Data');
  }
  updateHUD();
}

/* ---------------- particles ---------------- */
function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 120;
    S.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.6 + Math.random() * 0.5, color, r: 1.5 + Math.random() * 2.5 });
  }
}

/* ---------------- update ---------------- */
function update(dt) {
  if (S.state !== 'playing') return;
  S.time += dt;
  const ship = S.ship;

  // --- thrust (keyboard) ---
  let ax = 0, ay = 0;
  if (S.keys.up) ay -= 1;
  if (S.keys.down) ay += 1;
  if (S.keys.left) ax -= 1;
  if (S.keys.right) ax += 1;
  const manual = ax !== 0 || ay !== 0;
  if (manual) S.autopilot = null;
  if (manual && S.fuel > 0) {
    const len = Math.hypot(ax, ay); ax /= len; ay /= len;
    const ACC = 260;
    ship.vx += ax * ACC * dt; ship.vy += ay * ACC * dt;
    ship.angle = Math.atan2(ship.vy, ship.vx);
    S.fuel = Math.max(0, S.fuel - 2.4 * dt);
    // thruster particles
    if (Math.random() < 0.6) {
      S.particles.push({ x: ship.x - Math.cos(ship.angle) * 16, y: ship.y - Math.sin(ship.angle) * 16,
        vx: -Math.cos(ship.angle) * 60 + (Math.random() - 0.5) * 30,
        vy: -Math.sin(ship.angle) * 60 + (Math.random() - 0.5) * 30,
        life: 0.35, color: Math.random() < 0.5 ? '#ffb347' : '#ff7a3c', r: 2 + Math.random() * 2 });
    }
  }
  // --- autopilot (mouse click) ---
  if (S.autopilot && !manual) {
    const t = S.autopilot;
    const d = dist(ship.x, ship.y, t.x, t.y);
    const stopD = t.siteId ? (t.siteId === 'nusa' ? STATION.r + 46 : (SITES.find(s => s.id === t.siteId).r + 78)) : 30;
    if (d > stopD) {
      // proportional approach: desired speed shrinks as we close in,
      // so the ship arrives slow and stops cleanly in scan/dock range
      const a = Math.atan2(t.y - ship.y, t.x - ship.x);
      const desired = Math.min(200, d * 0.9);
      const vxT = Math.cos(a) * desired, vyT = Math.sin(a) * desired;
      const k = Math.min(1, 2.4 * dt);
      ship.vx += (vxT - ship.vx) * k;
      ship.vy += (vyT - ship.vy) * k;
      ship.angle = a;
      if (S.fuel > 0) S.fuel = Math.max(0, S.fuel - 2.0 * dt);
    } else {
      // arrived: kill residual velocity so the ship holds position
      ship.vx *= 0.15; ship.vy *= 0.15;
      if (t.siteId && t.siteId !== 'nusa') { S.autopilot = null; toast('In range of ' + t.name + ' — press E to scan'); }
      else S.autopilot = null;
    }
  }
  // drag + speed cap
  ship.vx *= (1 - 0.55 * dt); ship.vy *= (1 - 0.55 * dt);
  const sp = Math.hypot(ship.vx, ship.vy);
  if (sp > 320) { ship.vx *= 320 / sp; ship.vy *= 320 / sp; }
  ship.x += ship.vx * dt; ship.y += ship.vy * dt;
  ship.x = Math.max(40, Math.min(WORLD.w - 40, ship.x));
  ship.y = Math.max(40, Math.min(WORLD.h - 40, ship.y));

  // --- docking at Nusa Station ---
  const dStation = dist(ship.x, ship.y, STATION.x, STATION.y);
  const wasDocked = S.docked;
  S.docked = dStation < STATION.r + 46 && Math.hypot(ship.vx, ship.vy) < 70;
  if (S.docked) {
    ship.vx *= 0.9; ship.vy *= 0.9;
    S.fuel = Math.min(100, S.fuel + 30 * dt);
    S.hull = Math.min(100, S.hull + 12 * dt);
    S.scan = null; scanPanel.classList.add('hidden');
    if (!wasDocked) { sfx.dock(); toast('Docked at Nusa Station — refueling & repairing'); addLog('Docked at <b>Nusa Station</b>. Refuel & repair in progress.'); }
    if (surveyedCount() === SURVEY_TOTAL) { endGame(true); return; }
  }

  // --- scanning ---
  if (S.scan) {
    const site = S.scan.site;
    if (!siteInRange(site) || S.docked) {
      // drifted out of range: scan progress decays instead of
      // cancelling instantly, so a bump doesn't ruin the survey
      S.scan.progress -= dt / 2.0;
      $('scan-fill').style.width = Math.max(0, S.scan.progress * 100) + '%';
      $('scan-hint').textContent = 'Out of range — fly back to the site!';
      if (S.scan.progress <= 0) {
        S.scan = null; scanPanel.classList.add('hidden');
        $('scan-hint').textContent = 'Scanning… hold position';
      }
    } else {
      $('scan-hint').textContent = 'Scanning… hold position';
      S.scan.progress += dt / 2.6;
      $('scan-fill').style.width = Math.min(100, S.scan.progress * 100) + '%';
      if (Math.random() < dt * 6) sfx.scan();
      if (S.scan.progress >= 1) finishScan(site);
    }
    // hold position while scanning: extra damping so bumps don't throw the ship far
    ship.vx *= (1 - 0.9 * dt); ship.vy *= (1 - 0.9 * dt);
  }

  // --- asteroids drift & collide ---
  for (const a of S.asteroids) {
    a.x += a.vx * dt; a.y += a.vy * dt; a.rot += a.vr * dt;
    if (a.x < 20 || a.x > WORLD.w - 20) a.vx *= -1;
    if (a.y < 20 || a.y > WORLD.h - 20) a.vy *= -1;
    const d = dist(ship.x, ship.y, a.x, a.y);
    if (d < a.r + ship.r - 2 && S.invuln <= 0 && !S.docked) {
      S.hull -= 9; S.invuln = 1.0; S.shake = 0.5;
      sfx.hit(); burst(ship.x, ship.y, '#ff8a5c', 18);
      // bounce off (gentle, so a bump doesn't ruin a scan in progress)
      const ang = Math.atan2(ship.y - a.y, ship.x - a.x);
      ship.vx += Math.cos(ang) * 90; ship.vy += Math.sin(ang) * 90;
      addLog('Hull hit by asteroid! <b>-9 Hull</b> (' + Math.max(0, Math.round(S.hull)) + ' left).');
      toast('Asteroid impact! Hull ' + Math.max(0, Math.round(S.hull)));
      updateHUD();
    }
  }
  if (S.invuln > 0) S.invuln -= dt;
  if (S.shake > 0) S.shake -= dt;

  // --- sun radiation ---
  const dSun = dist(ship.x, ship.y, SUN.x, SUN.y);
  if (dSun < SUN.rad && !S.docked) {
    S.hull -= 3.2 * dt;
    if (Math.random() < dt * 0.8) { sfx.warn(); toast('⚠ Solar radiation! Hull draining — pull away!'); }
  }
  // --- Agni heat ---
  const agni = SITES[2];
  if (dist(ship.x, ship.y, agni.x, agni.y) < agni.r + 70 && !S.docked) {
    S.hull -= 1.6 * dt;
    if (Math.random() < dt * 0.4) toast('⚠ Agni heat! Hull draining');
  }
  // solar flare visuals
  S.flare = Math.max(0, S.flare - dt);
  if (Math.random() < dt * 0.05) S.flare = 1.2;

  // --- particles ---
  for (let i = S.particles.length - 1; i >= 0; i--) {
    const p = S.particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
    if (p.life <= 0) S.particles.splice(i, 1);
  }

  // --- lose conditions ---
  if (S.hull <= 0) { S.hull = 0; updateHUD(); endGame(false, 'The Pelangi broke apart under the strain. The fleet will send a rescue tug — but the survey is lost.'); return; }
  if (S.fuel <= 0 && !S.docked) {
    S.fuel = 0; updateHUD();
    endGame(false, 'Fuel exhausted, adrift between the stars. The Pelangi drifts silent — a rescue beacon is all that is left.'); return;
  }
  updateHUD();
}

function updateHUD() {
  $('fuel-bar').style.width = S.fuel + '%';
  $('hull-bar').style.width = Math.max(0, S.hull) + '%';
  $('fuel-num').textContent = Math.round(S.fuel);
  $('hull-num').textContent = Math.round(Math.max(0, S.hull));
  $('ore-num').textContent = S.ore;
  $('data-num').textContent = S.data;
  $('sites-num').textContent = surveyedCount() + '/5';
  $('sol-num').textContent = solClock().sol;
}

/* ---------------- camera ---------------- */
const cam = { x: 0, y: 0 };
function updateCamera() {
  const tx = S.ship.x - W / 2, ty = S.ship.y - H / 2;
  cam.x += (Math.max(0, Math.min(WORLD.w - W, tx)) - cam.x) * 0.08;
  cam.y += (Math.max(0, Math.min(WORLD.h - H, ty)) - cam.y) * 0.08;
  if (S.shake > 0) { cam.x += (Math.random() - 0.5) * S.shake * 18; cam.y += (Math.random() - 0.5) * S.shake * 18; }
}

/* ---------------- drawing helpers ---------------- */
function circle(x, y, r, fill) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); }
function ring(x, y, r, w, stroke) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.lineWidth = w; ctx.strokeStyle = stroke; ctx.stroke(); }
function label(x, y, text, sub, color) {
  ctx.font = 'bold 15px "Segoe UI", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = color || '#eaf2ff';
  ctx.fillText(text, x, y);
  if (sub) { ctx.font = '12px "Segoe UI", Arial, sans-serif'; ctx.fillStyle = '#9db4dd'; ctx.fillText(sub, x, y + 17); }
}
function drawGlow(x, y, r, color, alpha) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color.replace('A', alpha));
  g.addColorStop(1, color.replace('A', '0'));
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

function drawPlanet(s, t) {
  const x = s.x - cam.x, y = s.y - cam.y;
  if (x < -260 || x > W + 260 || y < -260 || y > H + 260) return;
  // atmosphere glow
  const glowColor = s.kind === 'ocean' ? 'rgba(80,180,255,A)' : s.kind === 'volcanic' ? 'rgba(255,110,60,A)' : s.kind === 'rock' ? 'rgba(255,180,110,A)' : 'rgba(180,220,255,A)';
  drawGlow(x, y, s.r * 1.9, glowColor, '0.20');
  // body
  const g = ctx.createRadialGradient(x - s.r * 0.35, y - s.r * 0.4, s.r * 0.1, x, y, s.r);
  if (s.kind === 'rock') { g.addColorStop(0, '#e8b07a'); g.addColorStop(0.6, '#b97e4e'); g.addColorStop(1, '#6e4526'); }
  else if (s.kind === 'ocean') { g.addColorStop(0, '#7fd0ff'); g.addColorStop(0.55, '#2f7fd0'); g.addColorStop(1, '#123a6e'); }
  else if (s.kind === 'volcanic') { g.addColorStop(0, '#ff9a4d'); g.addColorStop(0.55, '#c23c1e'); g.addColorStop(1, '#4a0f08'); }
  else if (s.kind === 'gate') { g.addColorStop(0, '#c9d6f2'); g.addColorStop(1, '#3a4a6b'); }
  else { g.addColorStop(0, '#b9c8e8'); g.addColorStop(1, '#5a6a8a'); }
  circle(x, y, s.r, '#000');
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, s.r, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = g; ctx.fillRect(x - s.r, y - s.r, s.r * 2, s.r * 2);
  // surface detail
  if (s.kind === 'rock') {
    ctx.fillStyle = 'rgba(90,50,25,0.5)';
    [[-0.3, 0.2, 12], [0.25, -0.3, 9], [0.4, 0.35, 14], [-0.05, -0.05, 7]].forEach(c => circle(x + c[0] * s.r, y + c[1] * s.r, c[2], 'rgba(90,50,25,0.5)'));
    ctx.fillStyle = 'rgba(255,220,170,0.35)';
    ctx.fillRect(x - s.r, y - s.r * 0.55, s.r * 2, 6);
  } else if (s.kind === 'ocean') {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(x - s.r * 0.25, y - s.r * 0.3, s.r * 0.42, s.r * 0.16, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + s.r * 0.3, y + s.r * 0.35, s.r * 0.3, s.r * 0.12, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(20,90,140,0.6)';
    ctx.beginPath(); ctx.ellipse(x + s.r * 0.1, y + s.r * 0.1, s.r * 0.5, s.r * 0.2, 0.2, 0, Math.PI * 2); ctx.fill();
  } else if (s.kind === 'volcanic') {
    ctx.strokeStyle = 'rgba(255,220,80,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x - s.r * 0.6, y + s.r * 0.1); ctx.lineTo(x - s.r * 0.1, y - s.r * 0.3); ctx.lineTo(x + s.r * 0.3, y + s.r * 0.2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + s.r * 0.1, y + s.r * 0.5); ctx.lineTo(x + s.r * 0.55, y - s.r * 0.1); ctx.stroke();
    ctx.fillStyle = 'rgba(255,240,150,0.9)';
    circle(x - s.r * 0.1, y - s.r * 0.3, 5, 'rgba(255,240,150,0.9)');
  } else if (s.kind === 'gate') {
    ctx.strokeStyle = '#dfe8ff'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(x, y, s.r * 0.62, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = 'rgba(124,212,255,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x, y, s.r * 0.45, t * 0.4, t * 0.4 + Math.PI * 1.2); ctx.stroke();
  }
  ctx.restore();
  // scan ring if in range & unsurveyed
  if (s.kind !== 'belt' && !S.surveyed[s.id]) {
    ctx.setLineDash([8, 8]);
    ring(x, y, s.r + 95, 1.5, 'rgba(124,212,255,0.35)');
    ctx.setLineDash([]);
  }
  if (s.kind === 'belt') {
    ring(x, y, s.r + 60, 1.5, 'rgba(255,179,71,0.3)');
  }
  // surveyed checkmark
  if (S.surveyed[s.id]) {
    ctx.font = 'bold 26px Arial'; ctx.textAlign = 'center';
    ctx.fillStyle = '#7cf2c0';
    ctx.fillText('✓', x + s.r * 0.75, y - s.r * 0.7);
  }
  label(x, y + s.r + 26, s.name, s.kind === 'belt' ? 'Ore field • hazard' : (S.surveyed[s.id] ? '✓ surveyed' : (s.kind === 'gate' ? 'Ancient structure' : 'Unsurveyed site')));
}

function drawStation(t) {
  const x = STATION.x - cam.x, y = STATION.y - cam.y;
  if (x < -260 || x > W + 260 || y < -260 || y > H + 260) return;
  drawGlow(x, y, 200, 'rgba(124,212,255,A)', '0.16');
  ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.15);
  ring(0, 0, STATION.r, 10, '#8fb8e8');
  ring(0, 0, STATION.r - 14, 3, '#5a7fb8');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.fillStyle = '#c9d6f2';
    ctx.fillRect(Math.cos(a) * STATION.r - 4, Math.sin(a) * STATION.r - 4, 8, 8);
  }
  ctx.restore();
  // dock lights
  ctx.fillStyle = S.docked ? '#7cf2c0' : '#ffd25c';
  circle(x, y, 8, S.docked ? '#7cf2c0' : '#ffd25c');
  ring(x, y, STATION.r + 46, 1.5, S.docked ? 'rgba(124,242,192,0.6)' : 'rgba(255,210,92,0.4)');
  label(x, y + STATION.r + 70, 'Nusa Station', S.docked ? '● DOCKED — refueling' : 'Home — dock to refuel & repair');
}

function drawSun(t) {
  const x = SUN.x - cam.x, y = SUN.y - cam.y;
  if (x < -500 || x > W + 500 || y < -500 || y > H + 500) return;
  drawGlow(x, y, SUN.rad * 1.6, 'rgba(255,180,80,A)', '0.22');
  const g = ctx.createRadialGradient(x, y, 0, x, y, SUN.r);
  g.addColorStop(0, '#fff6c9'); g.addColorStop(0.5, '#ffb347'); g.addColorStop(1, '#ff5c1f');
  circle(x, y, SUN.r, '#000');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, SUN.r, 0, Math.PI * 2); ctx.fill();
  // flare spikes
  ctx.strokeStyle = 'rgba(255,200,100,0.5)'; ctx.lineWidth = 3;
  for (let i = 0; i < 8; i++) {
    const a = t * 0.3 + (i / 8) * Math.PI * 2;
    const r1 = SUN.r + 4, r2 = SUN.r + 14 + Math.sin(t * 2 + i * 2.4) * 8;
    ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); ctx.lineTo(x + Math.cos(a) * r2, y + Math.sin(a) * r2); ctx.stroke();
  }
  ring(x, y, SUN.rad, 1.5, 'rgba(255,120,60,0.35)');
  label(x, y + SUN.rad + 22, 'Arunika Star', 'Radiation zone — keep clear');
}

function drawAsteroids() {
  for (const a of S.asteroids) {
    const x = a.x - cam.x, y = a.y - cam.y;
    if (x < -60 || x > W + 60 || y < -60 || y > H + 60) continue;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a.rot);
    ctx.fillStyle = '#8a7a68';
    ctx.beginPath();
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const rr = a.r * (0.8 + 0.25 * Math.sin(a.seed + i * 2.1));
      if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.arc(-a.r * 0.25, -a.r * 0.2, a.r * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function drawShip(t) {
  const ship = S.ship;
  const x = ship.x - cam.x, y = ship.y - cam.y;
  ctx.save(); ctx.translate(x, y); ctx.rotate(ship.angle);
  if (S.invuln > 0 && Math.floor(t * 12) % 2 === 0) ctx.globalAlpha = 0.35;
  // thruster flame
  const thrusting = S.keys.up || S.keys.down || S.keys.left || S.keys.right || S.autopilot;
  if (thrusting && S.fuel > 0 && S.state === 'playing') {
    const fl = 14 + Math.random() * 10;
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath(); ctx.moveTo(-12, -5); ctx.lineTo(-12 - fl, 0); ctx.lineTo(-12, 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath(); ctx.moveTo(-12, -3); ctx.lineTo(-12 - fl * 0.6, 0); ctx.lineTo(-12, 3); ctx.closePath(); ctx.fill();
  }
  // hull
  ctx.fillStyle = '#dfe8ff';
  ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -11); ctx.lineTo(-6, 0); ctx.lineTo(-10, 11); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4aa8ff';
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-4, -6); ctx.lineTo(-4, 6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#123a6e';
  ctx.beginPath(); ctx.arc(4, 0, 3.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // autopilot target marker
  if (S.autopilot) {
    const tx = S.autopilot.x - cam.x, ty = S.autopilot.y - cam.y;
    ctx.strokeStyle = 'rgba(124,212,255,0.8)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(tx, ty, 12 + Math.sin(t * 4) * 3, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(tx - 18, ty); ctx.lineTo(tx - 8, ty); ctx.moveTo(tx + 8, ty); ctx.lineTo(tx + 18, ty);
    ctx.moveTo(tx, ty - 18); ctx.lineTo(tx, ty - 8); ctx.moveTo(tx, ty + 8); ctx.lineTo(tx, ty + 18); ctx.stroke();
  }
  // scan progress ring above ship
  if (S.scan) {
    ring(x, y, 30, 4, 'rgba(124,212,255,0.25)');
    ctx.beginPath(); ctx.arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + S.scan.progress * Math.PI * 2);
    ctx.strokeStyle = '#7ce0ff'; ctx.lineWidth = 4; ctx.stroke();
  }
  label(x, y + 42, 'SSV PELANGI', null, '#c9d6f2');
}

function drawMinimap() {
  const mw = 190, mh = 142, mx = W - mw - 14, my = H - mh - 14;
  ctx.fillStyle = 'rgba(6,12,30,0.75)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(120,180,255,0.4)'; ctx.lineWidth = 1;
  ctx.strokeRect(mx, my, mw, mh);
  const sx = (v) => mx + (v / WORLD.w) * mw;
  const sy = (v) => my + (v / WORLD.h) * mh;
  circle(sx(SUN.x), sy(SUN.y), 5, '#ffb347');
  for (const s of SITES) circle(sx(s.x), sy(s.y), S.surveyed[s.id] ? 5 : 4, S.surveyed[s.id] ? '#7cf2c0' : '#eaf2ff');
  ctx.fillStyle = '#8fd0ff';
  ctx.fillRect(sx(STATION.x) - 4, sy(STATION.y) - 4, 8, 8);
  // viewport
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.strokeRect(sx(cam.x), sy(cam.y), (W / WORLD.w) * mw, (H / WORLD.h) * mh);
  // ship
  ctx.fillStyle = '#ffd25c';
  ctx.beginPath(); ctx.arc(sx(S.ship.x), sy(S.ship.y), 4, 0, Math.PI * 2); ctx.fill();
  ctx.font = '10px Arial'; ctx.fillStyle = '#9db4dd'; ctx.textAlign = 'left';
  ctx.fillText('MAP — SISTEM ARUNIKA', mx + 6, my + 12);
}

function drawBackground(t) {
  // deep space gradient
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#050914'); g.addColorStop(0.55, '#04060f'); g.addColorStop(1, '#0a0618');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // parallax stars
  const layers = [0.15, 0.35, 0.6];
  S.stars.forEach((arr, li) => {
    const p = layers[li];
    for (const st of arr) {
      let x = (st.x - cam.x * p) % WORLD.w; if (x < 0) x += WORLD.w;
      let y = (st.y - cam.y * p) % WORLD.h; if (y < 0) y += WORLD.h;
      // map world coords into screen space (stars live in a bigger field)
      x = (x / WORLD.w) * (W + 200) - 100;
      y = (y / WORLD.h) * (H + 200) - 100;
      ctx.globalAlpha = st.a * (0.75 + 0.25 * Math.sin(t * 1.5 + st.tw));
      circle(x, y, st.r, '#dfe8ff');
    }
  });
  ctx.globalAlpha = 1;
  // faint nebula blobs (fixed in world space)
  drawGlow(900 - cam.x, 500 - cam.y, 420, 'rgba(90,60,160,A)', '0.10');
  drawGlow(2400 - cam.x, 1900 - cam.y, 460, 'rgba(30,110,140,A)', '0.10');
  drawGlow(300 - cam.x, 2100 - cam.y, 380, 'rgba(160,60,90,A)', '0.08');
  // world border
  ctx.strokeStyle = 'rgba(120,180,255,0.18)'; ctx.lineWidth = 2;
  ctx.strokeRect(-cam.x, -cam.y, WORLD.w, WORLD.h);
  // solar flare flash
  if (S.flare > 0) {
    ctx.fillStyle = 'rgba(255,180,80,' + (S.flare * 0.05) + ')';
    ctx.fillRect(0, 0, W, H);
  }
}

function render(t) {
  updateCamera();
  drawBackground(t);
  drawSun(t);
  for (const s of SITES) drawPlanet(s, t);
  drawStation(t);
  drawAsteroids();
  // particles
  for (const p of S.particles) {
    ctx.globalAlpha = Math.max(0, p.life * 1.6);
    circle(p.x - cam.x, p.y - cam.y, p.r, p.color);
  }
  ctx.globalAlpha = 1;
  drawShip(t);
  if (S.state === 'playing' || S.state === 'paused') drawMinimap();
  // radiation warning vignette
  const dSun = dist(S.ship.x, S.ship.y, SUN.x, SUN.y);
  if (dSun < SUN.rad && S.state === 'playing') {
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.75);
    vg.addColorStop(0, 'rgba(255,60,30,0)'); vg.addColorStop(1, 'rgba(255,60,30,0.30)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }
}

/* ---------------- main loop ---------------- */
let lastTs = 0;
function loop(ts) {
  const t = ts / 1000;
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  if (S.state === 'playing') update(dt);
  render(t);
  requestAnimationFrame(loop);
}

/* ---------------- demo scenes (for screenshots / attract mode) ---------------- */
function applyScene(scene) {
  // Renders a real game state through the same code path as live play.
  const vela = SITES[0], tirta = SITES[1], kala = SITES[3];
  if (scene === 'explore') {
    S.state = 'playing'; S.fuel = 82; S.hull = 96; S.ore = 46; S.data = 12;
    S.surveyed = { vela: true };
    S.ship = { x: 1900, y: 900, vx: 90, vy: 40, angle: Math.atan2(40, 90), r: 14 };
    S.autopilot = { x: tirta.x, y: tirta.y, siteId: 'tirta', name: 'Tirta' };
    addLog('Surveyed <b>Vela Prime</b> — Iron-rich highlands under a thin amber sky. <b>+46 Ore, +12 Data</b>.', true);
    addLog('Autopilot set: <b>Tirta</b>. Ocean world ahead.');
    menuEl.classList.add('hidden'); hud.classList.remove('hidden');
  } else if (scene === 'mining') {
    S.state = 'playing'; S.fuel = 71; S.hull = 88; S.ore = 46; S.data = 12;
    S.surveyed = { vela: true };
    // ship holding position next to Tirta, mid-scan
    S.ship = { x: tirta.x - 40, y: tirta.y + 120, vx: 0, vy: 0, angle: -Math.PI / 2, r: 14 };
    S.scan = { site: tirta, progress: 0.55 };
    $('scan-name').textContent = 'SCANNING — TIRTA';
    $('scan-fill').style.width = '55%';
    scanPanel.classList.remove('hidden');
    addLog('Surveyed <b>Vela Prime</b> — Iron-rich highlands under a thin amber sky. <b>+46 Ore, +12 Data</b>.', true);
    addLog('Scanning <b>Tirta</b>… biosignature readings rising.');
    addLog('Approach vector locked. Holding position for scan.');
    menuEl.classList.add('hidden'); hud.classList.remove('hidden');
  } else if (scene === 'storm') {
    S.state = 'playing'; S.fuel = 48; S.hull = 62; S.ore = 86; S.data = 30;
    S.surveyed = { vela: true, tirta: true };
    S.ship = { x: kala.x + 30, y: kala.y - 60, vx: 30, vy: -20, angle: -0.5, r: 14 };
    addLog('Hull hit by asteroid! <b>-9 Hull</b> (62 left).');
    addLog('Surveyed <b>Tirta</b> — A world ocean. Something glows beneath the ice shelf. <b>+8 Ore, +48 Data</b>.', true);
    addLog('Entering <b>Kala Belt</b>. Ore everywhere — so are the rocks.');
    toast('⚠ Asteroid field — fly carefully!');
    menuEl.classList.add('hidden'); hud.classList.remove('hidden');
  } else if (scene === 'win') {
    S.state = 'playing'; S.fuel = 64; S.hull = 91; S.ore = 134; S.data = 168;
    S.surveyed = { vela: true, tirta: true, agni: true, kala: true, surya: true };
    S.ship = { x: STATION.x + 90, y: STATION.y + 30, vx: 0, vy: 0, angle: Math.PI, r: 14 };
    S.docked = true;
    addLog('Docked at <b>Nusa Station</b>. Refuel & repair in progress.');
    addLog('Surveyed <b>Surya Gate</b> — An ancient ring, older than any chart. It hums. <b>+6 Ore, +60 Data</b>.', true);
    addLog('Surveyed <b>Kala Belt</b> — A shattered moon. Ore everywhere — so are the rocks. <b>+40 Ore, +18 Data</b>.', true);
    addLog('<b>All 5 sites surveyed.</b> Bring the survey home — dock at <b>Nusa Station</b>.', true);
    menuEl.classList.add('hidden'); hud.classList.remove('hidden');
    updateHUD();
    endGame(true);
  }
  updateHUD();
  renderLog();
}

/* ---------------- boot ---------------- */
renderLog();
updateHUD();
// tiny debug/testing hook (read-only state for automated play-tests)
window.__starfall = { S, cam, SITES, STATION, SUN };
const params = new URLSearchParams(location.search);
const scene = params.get('scene');
if (scene) { applyScene(scene); }
requestAnimationFrame(loop);
