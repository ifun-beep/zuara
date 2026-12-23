import * as THREE from 'three';
import { createYacht } from './yacht.js';
import { U, createSky, createStars, createOcean, createMist } from './environment.js';

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const { lerp, clamp, degToRad } = THREE.MathUtils;
const ss = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ================= scroll timeline =================
   Each key: [section, progress 0-1, changes from the previous key].
   Camera: az (0 = port beam, + = toward bow), el, dist, ty; sx shifts the yacht across the screen. */
const KEYS = [
  ['hero', 0, { az: 38, el: 4, dist: 58, tx: 0, ty: 10, sx: .17, my: .04, mz: 1, fog: .034, veil: .96, mist: 1, cloud: .5, chop: .13, flow: 0, wake: 0, foil: 0, ex: 0, pv: 0, night: 0, star: 0,
    sunAz: 200, sunEl: 5, glowI: .3, lAz: 75, lEl: 24, lI: .5, hemi: .7, env: .75, exp: 1,
    top: '#2f4355', mid: '#4f6474', hor: '#6b7d89', glow: '#e2a98a', lightC: '#ffe0cc', deep: '#172733' }],
  ['hero', .4, { fog: .022, veil: .75, mist: .62, lI: 1.1 }],
  ['hero', .85, { az: 30, el: 5, dist: 51, fog: .0045, veil: .06, mist: 0, lI: 3, lAz: 48, lEl: 26, glowI: .5, hor: '#8794a0' }],
  ['architecture', 0, { az: 26, el: 8, dist: 52, ty: 10.3, sx: .06, my: -.02, mz: 1.1, fog: .004, veil: 0, glowI: .1, lAz: 24, lEl: 34, lI: 3.1, lightC: '#f3f6ff', hor: '#4c6272', mid: '#2a4053', top: '#101f2d', deep: '#0d1b27', hemi: .8, env: .95, cloud: .3 }],
  ['architecture', .42, { az: 46, el: 12, dist: 66, ty: 14.2, sx: 0, ex: 1, my: -.09, mz: 1.12 }],
  ['architecture', .74, { az: 30, ex: 1 }],
  ['architecture', .98, { az: -14, el: 5, dist: 46, ty: 8.5, ex: 0, my: 0, mz: 1.1 }],
  ['performance', 0, { az: -36, el: 3.2, dist: 27, tx: -1.5, ty: 4.6, sx: .17, my: .08, mz: 1.3, chop: .09, hor: '#6f8592', mid: '#3a5669', top: '#172b3b', lAz: -58, lEl: 32, lI: 3.1, sunAz: 120 }],
  ['performance', .24, { az: -28, el: 3.8 }],
  ['performance', .4, { az: 52, el: 4, dist: 38, tx: 0, ty: 7.8, sx: .15, foil: 1, chop: .27, flow: 1, wake: 1, lAz: 95 }],
  ['performance', .6, { az: 62, el: 5, dist: 35 }],
  ['performance', .78, { az: 14, el: 3, dist: 43, tx: -.8, ty: 11.9, sx: .16, my: .03, mz: 1.2, foil: .3, flow: .5, wake: .25, chop: .18, pv: 1, top: '#143a56', mid: '#2f6484', hor: '#7da3b4', deep: '#0c2738', lAz: 70, lEl: 48, lI: 2.6, lightC: '#fff3df', cloud: .55 }],
  ['performance', 1, { az: 4, pv: 1 }],
  ['after-dark', 0, { az: -24, el: 2.6, dist: 50, tx: 0, ty: 10.2, sx: .18, my: .08, mz: 1, foil: 0, flow: 0, wake: 0, pv: 0, chop: .15, sunAz: 165, sunEl: 1.9, glowI: 1.5, glow: '#ff8a3c', lAz: 118, lEl: 13, lI: 2.1, lightC: '#ff9b5e', top: '#1b1a35', mid: '#703449', hor: '#c9663f', deep: '#1c1524', night: .22, hemi: .5, env: .8, cloud: .7 }],
  ['after-dark', .35, { az: -30, sunEl: -1, glowI: 1.0, top: '#0f1229', mid: '#40233f', hor: '#8d3f3a', deep: '#120f1c', night: .6, lI: .9, star: .15, env: .6 }],
  ['after-dark', .7, { az: -36, dist: 47, ty: 10, sunEl: -9, glowI: .015, top: '#03060e', mid: '#081120', hor: '#152435', deep: '#040a12', night: 1, star: 1, lAz: -80, lEl: 45, lI: .45, lightC: '#a9c4ea', hemi: .24, env: .5, cloud: .15 }],
  ['after-dark', 1, { az: -42, dist: 50, ty: 10.4 }],
  ['configure', 0, { az: 30, el: 6, dist: 50, ty: 10.1, sx: .17, my: -.08, mz: 1, glow: '#93a7b4', night: 0, star: 0, sunEl: 12, sunAz: 230, glowI: .1, top: '#1b2935', mid: '#40535f', hor: '#74858f', deep: '#14222c', lAz: 26, lEl: 33, lI: 3.5, lightC: '#fff8ef', hemi: .9, env: 1.05, cloud: .35 }],
  ['configure', 1, { az: 34 }],
  ['book', 0, { fog: .03, veil: 1, top: '#f8fafc', mid: '#f8fafc', hor: '#f8fafc', deep: '#dfe6ec' }],
];
const COLORS = ['top', 'mid', 'hor', 'glow', 'lightC', 'deep'];
const tracks = {};
{
  const cur = {}, tmp = new THREE.Color();
  KEYS.forEach((k, i) => {
    Object.assign(cur, k[2]);
    for (const n in cur) {
      if (COLORS.includes(n)) { tmp.set(cur[n]); ['r', 'g', 'b'].forEach((c) => ((tracks[n + '.' + c] ??= [])[i] = tmp[c])); }
      else (tracks[n] ??= [])[i] = cur[n];
    }
  });
}
const xs = new Float64Array(KEYS.length), tangents = {};
const sec = {};
function measure() {
  const vh = innerHeight;
  for (const id of ['hero', 'architecture', 'performance', 'after-dark', 'configure', 'book']) {
    const r = document.getElementById(id).getBoundingClientRect();
    sec[id] = { top: r.top + scrollY, len: Math.max(1, r.height - vh), end: r.bottom + scrollY - vh };
  }
  KEYS.forEach(([id, p], i) => { xs[i] = sec[id].top + (id === 'book' ? 0 : p * sec[id].len); });
  // monotone cubic tangents: smooth motion that never overshoots a hold
  for (const n in tracks) {
    const y = tracks[n], N = y.length, d = [], m = tangents[n] = new Float64Array(N);
    for (let i = 0; i < N - 1; i++) d[i] = (y[i + 1] - y[i]) / (xs[i + 1] - xs[i]);
    for (let i = 1; i < N - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  }
}
const S = {};
function sample(x) {
  const N = xs.length;
  let i = 0;
  while (i < N - 2 && x > xs[i + 1]) i++;
  const h = xs[i + 1] - xs[i], t = clamp((x - xs[i]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
  const a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, e = t3 - t2;
  for (const n in tracks) { const y = tracks[n], m = tangents[n]; S[n] = a * y[i] + b * h * m[i] + c * y[i + 1] + e * h * m[i + 1]; }
}
const col = (target, n) => target.setRGB(S[n + '.r'], S[n + '.g'], S[n + '.b']);
const prog = (id, y) => clamp((y - sec[id].top) / sec[id].len, 0, 1);
// 1 while a section is pinned, fading as it enters and leaves
const presence = (id, y) => {
  const enter = id === 'hero' ? 1 : ss(-.6, -.08, (y - sec[id].top) / innerHeight);
  return enter * ss(-.5, -.04, (sec[id].end - y) / innerHeight);
};

/* ================= renderer ================= */
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
let dpr = Math.min(devicePixelRatio, 2);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xffffff, .01);
const camera = new THREE.PerspectiveCamera(32, 1, .5, 2000);
const sky = createSky(), stars = createStars(), mist = createMist();
const ocean = createOcean(1024, 1024);
const yacht = createYacht();
scene.add(sky, stars, mist, ocean, yacht.root);

const key = new THREE.DirectionalLight(0xffffff, 2);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -19, right: 19, top: 22, bottom: -19, near: 1, far: 110 });
key.shadow.bias = -.0004; key.shadow.normalBias = .04;
const hemi = new THREE.HemisphereLight(0xffffff, 0x223344, 1);
scene.add(key, key.target, hemi);

// Reflections on the yacht come from the live sky, refreshed only when it has changed enough.
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene(); envScene.add(createSky());
let envRT = null, envKey = null, envFrame = 0;
const envVec = () => [...['top', 'mid', 'hor'].flatMap((n) => [S[n + '.r'], S[n + '.g'], S[n + '.b']]), S.glowI * .4, S.sunEl * .02, S.veil * .3];
function refreshEnv(force) {
  const v = envVec();
  if (!force && (envFrame++ % 5 || (envKey && Math.max(...v.map((a, i) => Math.abs(a - envKey[i]))) < .012))) return;
  envKey = v;
  const next = pmrem.fromScene(envScene, .02, 1, 1000, { size: 128 });
  scene.environment = next.texture;
  envRT?.dispose();
  envRT = next;
}

/* ================= layout ================= */
let W = 1, Hh = 1, mobile = false;
function resize() {
  W = innerWidth; Hh = innerHeight; mobile = W <= 820;
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, Hh, false);
  stars.material.uniforms.uPx.value = dpr;
  camera.aspect = W / Hh;
  measure();
}
addEventListener('resize', resize);

/* ================= DOM ================= */
const title = $('#hero-title');
title.setAttribute('aria-label', title.textContent);
title.innerHTML = title.textContent.split(' ').map((w) => `<span class="w" aria-hidden="true">${w}</span>`).join(' ');
const words = $$('#hero-title .w');
const fades = $$('[data-fade]').map((el) => ({ el, id: el.dataset.fade }));
const chapters = $$('.chapter'), pills = $$('.pills button');
const links = $$('#menu a');
const nav = $('#nav');
const show = (el, o) => { el.style.opacity = o.toFixed(3); el.style.visibility = o < .01 ? 'hidden' : 'visible'; };
const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };

const menuBtn = $('.menu-btn');
const toggleMenu = (v) => { nav.classList.toggle('open', v); menuBtn.setAttribute('aria-expanded', nav.classList.contains('open')); };
menuBtn.onclick = () => toggleMenu();
links.forEach((a) => a.addEventListener('click', () => toggleMenu(false)));
addEventListener('keydown', (e) => e.key === 'Escape' && toggleMenu(false));

const CH = [.1, .5, .92];
pills.forEach((b, i) => { b.onclick = () => scrollTo({ top: sec.performance.top + CH[i] * sec.performance.len, behavior: calm ? 'auto' : 'smooth' }); });

/* callouts: project anchors, then spread cards so they never overlap */
const svg = $('#leaders'), NS = 'http://www.w3.org/2000/svg';
const cards = $$('#callouts li').map((el, i) => {
  const path = document.createElementNS(NS, 'path'), dot = document.createElementNS(NS, 'circle');
  dot.setAttribute('r', 5); svg.append(path, dot);
  return { el, path, dot, i, side: el.dataset.side, anchor: yacht.anchors[el.dataset.part], v: new THREE.Vector3() };
});
function updateCallouts(ex, vis) {
  const on = vis > .01 && ex > .02;
  svg.style.opacity = on ? 1 : 0;
  if (!on) { cards.forEach((c) => show(c.el, 0)); return; }
  for (const c of cards) {
    c.anchor.getWorldPosition(c.v).project(camera);
    c.x = (c.v.x * .5 + .5) * W; c.y = (-c.v.y * .5 + .5) * Hh;
    c.o = ss(.3 + c.i * .1, .5 + c.i * .1, ex) * vis;
    c.dot.setAttribute('cx', c.x); c.dot.setAttribute('cy', c.y); c.dot.style.opacity = c.o;
    show(c.el, c.o);
  }
  if (mobile) { cards.forEach((c) => (c.el.style.transform = 'none')); return; }
  const pad = parseFloat(getComputedStyle(nav).paddingLeft), cw = cards[0].el.offsetWidth, ch = cards[0].el.offsetHeight + 14;
  const headBottom = $('.arch-head').offsetTop + $('.arch-head').offsetHeight + 28, bottom = $('#inspect').offsetTop - 20;
  for (const side of ['l', 'r']) {
    const list = cards.filter((c) => c.side === side).sort((a, b) => a.y - b.y);
    const min = side === 'l' ? headBottom : 100;
    let prev = min;
    for (const c of list) { c.cy = Math.max(prev, c.y - ch / 2); prev = c.cy + ch; }
    let next = bottom;
    for (const c of [...list].reverse()) { c.cy = Math.min(c.cy, next - ch); next = c.cy; }
    for (const c of list) {
      const cx = side === 'l' ? pad : W - pad - cw, ex0 = side === 'l' ? cx + cw : cx, ey = c.cy + (ch - 14) / 2;
      const el = ex0 + (side === 'l' ? 36 : -36);
      c.el.style.transform = `translate(${cx.toFixed(1)}px,${(c.cy + (1 - c.o) * 14).toFixed(1)}px)`;
      c.path.setAttribute('d', `M${ex0} ${ey}H${el}L${c.x} ${c.y}`);
      c.path.style.opacity = c.o;
    }
  }
}

/* configurator */
const form = $('#config-form');
let build = '';
form.addEventListener('submit', (e) => e.preventDefault());
const applyConfig = () => {
  const h = form.querySelector('[name=hull]:checked'), s = form.querySelector('[name=sail]:checked');
  yacht.setHull(h.value); yacht.setSail(+s.value);
  build = `${h.dataset.name}, ${s.dataset.name}`;
  setText($('#summary'), build);
};
form.addEventListener('change', applyConfig);
applyConfig();

let yaw = 0, yawV = 0, yawTo = null, drag = null, active = false;
canvas.addEventListener('pointerdown', (e) => {
  if (!active || e.button) return;
  drag = { x: e.clientX }; yawTo = null; yawV = 0;
  canvas.setPointerCapture(e.pointerId); canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const d = (e.clientX - drag.x) * (mobile ? .011 : .0062);
  drag.x = e.clientX; yaw += d; yawV = d * 60;
});
const endDrag = () => { drag = null; canvas.classList.remove('dragging'); };
['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => canvas.addEventListener(n, endDrag));
$$('[data-turn]').forEach((b) => { b.onclick = () => { yawV = 0; yawTo = (yawTo ?? yaw) + b.dataset.turn * Math.PI / 4; }; });

/* booking */
const bookForm = $('#book-form'), done = $('#done');
bookForm.addEventListener('submit', (e) => {
  e.preventDefault();
  // HANDOFF: send this data to the booking endpoint, then show the confirmation on success.
  const d = new FormData(bookForm), first = d.get('name').trim().split(/\s+/)[0];
  $('#done-name').textContent = first ? `, ${first}` : '';
  $('#done-harbor').textContent = d.get('harbor');
  $('#done-build').textContent = build;
  bookForm.hidden = true; bookForm.style.display = 'none'; done.hidden = false; done.focus({ preventScroll: true });
});
$('#again').onclick = () => { done.hidden = true; bookForm.hidden = false; bookForm.style.display = ''; bookForm.elements.name.focus({ preventScroll: true }); };

/* ================= frame ================= */
const sph = (v, az, el, r = 1) => { const a = degToRad(az), e = degToRad(el); return v.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(r); };
const target = new THREE.Vector3(), tmpC = new THREE.Color();
let y = scrollY, last = performance.now(), time = 0, slow = 0, frames = 0;

function updateUI() {
  for (const f of fades) show(f.el, presence(f.id, y));
  const hp = prog('hero', y);
  words.forEach((w, i) => { w.style.opacity = lerp(.2, 1, ss(i * .055, i * .055 + .16, hp + .1)).toFixed(3); });

  const ap = prog('architecture', y), ex = S.ex;
  $('#inspect-bar').style.transform = `scaleX(${ap})`;
  setText($('#inspect-status'), ex > .97 ? 'EXPLODED' : ap > .74 ? (ex < .03 ? 'ASSEMBLED' : 'ASSEMBLING') : ex > .02 ? 'SEPARATING' : 'ASSEMBLED');

  const pp = prog('performance', y), pv = presence('performance', y);
  const win = [1 - ss(.24, .3, pp), ss(.34, .4, pp) * (1 - ss(.58, .64, pp)), ss(.7, .77, pp)];
  chapters.forEach((c, i) => {
    show(c, win[i] * pv);
    const shift = (1 - win[i]) * 26 * (pp > CH[i] ? -1 : 1);
    c.style.transform = mobile ? `translateY(${shift}px)` : `translateY(calc(-52% + ${shift}px))`;
  });
  const cur = pp < .32 ? 0 : pp < .67 ? 1 : 2;
  pills.forEach((b, i) => { b.classList.toggle('on', i === cur); b.setAttribute('aria-pressed', i === cur); });
  setText($('#harvest'), (14.8 * S.pv).toFixed(1));
  $('#harvest-bar').style.transform = `scaleX(${S.pv})`;

  const dp = prog('after-dark', y), min = Math.round(lerp(19 * 60 + 46, 23 * 60 + 40, ss(.02, .92, dp)));
  setText($('#clock'), `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`);
  setText($('#clock-label'), dp < .5 ? 'Amber dusk' : 'Starry anchorage');
  $('#clock-bar').style.transform = `scaleX(${dp})`;

  const mid = y + Hh * .5;
  links.forEach((a) => { const s = sec[a.hash.slice(1)]; a.classList.toggle('on', mid >= s.top && mid < s.end + Hh); });
  nav.classList.toggle('light', scrollY > sec.book.top - 60);
  $('.scrim').style.opacity = 1 - S.veil * (y > sec.configure.top ? 1 : 0);
  active = presence('configure', y) > .5;
  canvas.classList.toggle('can-drag', active);
}

function render(dt) {
  time += calm ? 0 : dt;
  sample(y);

  col(U.uTop.value, 'top'); col(U.uMid.value, 'mid'); col(U.uHor.value, 'hor'); col(U.uDeep.value, 'deep');
  col(U.uGlow.value, 'glow').multiplyScalar(S.glowI);
  sph(U.uSunDir.value, S.sunAz, S.sunEl);
  sph(U.uLightDir.value, S.lAz, S.lEl);
  col(key.color, 'lightC'); key.intensity = S.lI;
  U.uSunCol.value.copy(key.color).multiplyScalar(S.lI * .3);
  key.target.position.set(0, 8 + S.ex * 5, 0);
  key.position.copy(U.uLightDir.value).multiplyScalar(55).add(key.target.position);
  hemi.color.copy(U.uMid.value).lerp(tmpC.set(0xffffff), .35); hemi.groundColor.copy(U.uDeep.value); hemi.intensity = S.hemi;
  scene.environmentIntensity = S.env;
  // on narrow screens the camera stands further back, so thin the fog to match
  const fogD = S.fog / (camera.aspect < 1.4 ? Math.min(2, (1.4 / camera.aspect) ** .62) : 1);
  scene.fog.color.copy(U.uHor.value); scene.fog.density = fogD;
  Object.assign(U.uVeil, { value: S.veil }); U.uFog.value = fogD; U.uCloud.value = S.cloud; U.uStar.value = S.star;
  U.uChop.value = S.chop; U.uWake.value = S.wake; U.uTime.value = time; U.uFlow.value += dt * S.flow * 9;
  renderer.toneMappingExposure = S.exp;

  // yacht attitude
  if (yawTo !== null) { yaw += (yawTo - yaw) * (1 - Math.exp(-dt * 6)); if (Math.abs(yawTo - yaw) < .001) yawTo = null; }
  else if (!drag) { yaw += yawV * dt; yawV *= Math.exp(-dt * 3.5); }
  const cw = presence('configure', y);
  if (cw < .01) { yaw = 0; yawV = 0; yawTo = null; }
  if (cw < .98 && !drag) yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  const R = yacht.root, swell = 1 - S.ex * .7;
  R.rotation.set(degToRad(S.foil * 5) + Math.sin(time * .62) * .012 * swell, yaw * cw, Math.sin(time * .47 + 1) * .007 * swell + S.foil * .012, 'YXZ');
  R.position.y = S.foil * 1.95 + S.ex * 7.3 + Math.sin(time * .75) * .06 * swell;
  U.uWakeAng.value = 0;
  yacht.update({ time, dt, explode: S.ex, night: S.night, pv: S.pv, speed: S.flow, light: S.lI * .3 + S.hemi * .2 });

  // camera
  const fit = camera.aspect < 1.4 ? Math.min(2, (1.4 / camera.aspect) ** .62) : 1;
  const zoom = mobile ? fit * S.mz : fit;
  target.set(S.tx, S.ty, 0);
  sph(camera.position, S.az, S.el, S.dist * zoom).add(target);
  camera.position.y = Math.max(camera.position.y, 1.2);
  camera.lookAt(target);
  camera.setViewOffset(W, Hh, mobile ? 0 : -S.sx * W, mobile ? -S.my * Hh : 0, W, Hh);
  camera.updateMatrixWorld();
  sky.position.set(camera.position.x, 0, camera.position.z);
  stars.position.copy(sky.position);
  mist.userData.update(S.mist, time, camera);

  updateUI();
  yacht.root.updateMatrixWorld(true);
  updateCallouts(S.ex, presence('architecture', y));
  if (scrollY < sec.book.top + 4) { refreshEnv(); renderer.render(scene, camera); }
}

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000);
  // drop resolution one step if the device cannot hold frame rate
  if (++frames > 120 && document.visibilityState === 'visible') {
    slow = now - last > 24 ? slow + 1 : Math.max(0, slow - .5);
    if (slow > 45 && dpr > 1) { dpr = Math.max(1, dpr - .5); slow = 0; frames = 0; resize(); }
  }
  last = now;
  y += (scrollY - y) * (calm ? 1 : 1 - Math.exp(-dt * 7));
  if (Math.abs(scrollY - y) < .3) y = scrollY;
  render(dt);
  requestAnimationFrame(frame);
}
window.__jump = () => { y = scrollY; envKey = null; };

resize();
sample(y);
refreshEnv(true);
document.fonts?.ready.then(measure);
addEventListener('load', measure);
requestAnimationFrame(frame);
