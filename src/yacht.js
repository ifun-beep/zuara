// Procedural AURORA 18. Units are metres: +x bow, +y up, z beam, y=0 waterline.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const { lerp, smoothstep, clamp } = THREE.MathUtils;
const LOA = 18.8;
const TEAL = new THREE.Color('#2dd4bf');
const WARM = new THREE.Color('#ffa757'); // about 2700 K

/* ---------- hull lines ---------- */
const X = (t) => -LOA / 2 + LOA * t;
const T = (x) => (x + LOA / 2) / LOA;
const beam = (t) => (t > .35 ? 2.7 * (1 - ((t - .35) / .65) ** 1.9) + .015 : 2.7 - .28 * ((.35 - t) / .35) ** 2);
const sheer = (t) => 1.38 + .36 * t * t;
const chineY = (t) => .28 + .3 * t ** 3;
const chineZ = (t) => beam(t) * lerp(.95, .7, t ** 3);
const keelY = (t) => -.62 * Math.sin(Math.PI * (.12 + t * .8));
// s: 0 sheer, 1 chine, 2 keel
function hullPoint(t, s, side) {
  let y, z;
  if (s <= 1) {
    y = lerp(sheer(t), chineY(t), s);
    z = lerp(beam(t), chineZ(t), s) + .07 * Math.sin(Math.PI * s) * (1 - t);
  } else {
    const a = (s - 1) * Math.PI / 2;
    y = lerp(chineY(t), keelY(t), Math.sin(a) ** 1.15);
    z = chineZ(t) * Math.cos(a) ** .8;
  }
  const v = (sheer(t) - y) / (sheer(t) - keelY(t));
  return new THREE.Vector3(X(t) + .5 * v * t ** 12, y, z * side);
}

function surface(fn, nu, nv, flip = false) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    pos.push(...fn(i / nu, j / nv));
    uv.push(i / nu, 1 - j / nv);
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * (nv + 1) + j, b = a + nv + 1, c = a + 1, d = b + 1;
    flip ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const hullPatch = (t0, t1, s0, s1, side, nu = 80, nv = 10, off = 0) =>
  surface((u, v) => hullPoint(lerp(t0, t1, u), lerp(s0, s1, v), side).add(new THREE.Vector3(0, 0, off * side)), nu, nv, side < 0);

function shapeXZ(points, y) {
  const g = new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z))));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), typeof y === 'function' ? y(p.getX(i)) : y, -p.getY(i));
  g.computeVertexNormals();
  return g;
}

/* ---------- textures ---------- */
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const teakTex = () => {
  const t = canvasTex(512, 512, (g, w, h) => {
    const n = 8, ph = h / n;
    for (let i = 0; i < n; i++) {
      const k = 150 + Math.random() * 26;
      g.fillStyle = `rgb(${k},${k * .7},${k * .44})`;
      g.fillRect(0, i * ph, w, ph);
      for (let j = 0; j < 26; j++) {
        g.fillStyle = `rgba(70,40,18,${Math.random() * .1})`;
        g.fillRect(0, i * ph + Math.random() * ph, w, 1 + Math.random() * 2);
      }
      g.fillStyle = '#231a14';
      g.fillRect(0, i * ph, w, 5);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 1);
  return t;
};
const glowTex = () => canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(.12, 'rgba(255,255,255,.55)');
  r.addColorStop(.4, 'rgba(255,255,255,.12)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
});
// What you see through the glazing at night: lit ceiling, furniture in silhouette.
const interiorTex = () => canvasTex(2048, 128, (g, w, h) => {
  const l = g.createLinearGradient(0, 0, 0, h);
  l.addColorStop(0, '#fff'); l.addColorStop(.35, '#b9b9b9'); l.addColorStop(1, '#5c5c5c');
  g.fillStyle = l; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 128) {
    const r = g.createRadialGradient(x + 64, 8, 0, x + 64, 8, 90);
    r.addColorStop(0, 'rgba(255,255,255,.9)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(x, 0, 128, h);
  }
  g.fillStyle = 'rgba(16,12,10,.82)';
  [[60, 190, 46], [300, 120, 60], [470, 210, 40], [760, 90, 74], [900, 240, 44], [1250, 170, 50], [1480, 110, 66], [1650, 260, 42]]
    .forEach(([x, bw, bh]) => { g.beginPath(); g.roundRect(x, h - bh, bw, bh + 10, 10); g.fill(); });
}, true);
const nameTex = (color) => canvasTex(1024, 128, (g) => {
  g.clearRect(0, 0, 1024, 128);
  g.fillStyle = color;
  g.font = '500 84px "Plus Jakarta Sans Variable", sans-serif';
  g.letterSpacing = '34px';
  g.textBaseline = 'middle';
  g.fillText('AURORA', 20, 68);
  g.font = '300 84px "Plus Jakarta Sans Variable", sans-serif';
  g.letterSpacing = '4px';
  g.fillText('18', 700, 68);
});

/* ---------- foil sections (used by sail, struts and wings) ---------- */
const nacaT = (x, t) => 5 * t * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1036 * x ** 4);
function airfoil(sections, axis, seg = 36) {
  const pos = [], uv = [], sail = [], idx = [], n = seg + 1;
  for (const { le: [x, y, z], c, t } of sections) for (let i = 0; i <= seg; i++) {
    const a = i / seg * Math.PI * 2, f = (1 + Math.cos(a)) / 2;
    const h = nacaT(f, t) * c * (a < Math.PI ? 1 : -1);
    pos.push(x - f * c, axis === 'y' ? y + h : y, axis === 'z' ? z + h : z);
    uv.push(f, 0);
    sail.push(f * c, y, f);
  }
  for (let s = 0; s < sections.length - 1; s++) for (let i = 0; i < seg; i++) {
    const a = s * n + i, b = a + n;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  [0, sections.length - 1].forEach((s) => { for (let i = 1; i < seg / 2; i++) { const a = s * n; idx.push(a + i, a + i + 1, a + seg - i, a + i + 1, a + seg - i - 1, a + seg - i); } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSail', new THREE.Float32BufferAttribute(sail, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* ---------- wing sail material ---------- */
function sailMaterial(u) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: .42, metalness: .1, clearcoat: .5, clearcoatRoughness: .3, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSail; varying vec3 vSail;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSail = aSail;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vSail;
      uniform float uPV, uTime; uniform vec3 uMix, uTeal;
      float ln(float v, float period, float w){
        float d = abs(fract(v/period - .5) - .5)*period, aa = max(fwidth(v), 1e-4);
        return (1. - smoothstep(w, w + aa, d)) * min(1., (w*2. + aa*.35)/aa);
      }
      float band(float v, float a, float b){ float aa = fwidth(v); return smoothstep(a-aa, a+aa, v)*(1.-smoothstep(b-aa, b+aa, v)); }
      float pvReveal(){ return smoothstep(0., 1., (uPV*22. - (vSail.y - 3.))/2.5); }`)
      .replace('#include <color_fragment>', `
      float h = vSail.y - 3., fr = vSail.z;
      float batten = ln(h, 1.8, .018), chordLn = ln(vSail.x, 1.05, .012);
      float flap = band(fr, .672, .682);
      vec3 carbon = vec3(.021,.025,.031) * (1. + .5*step(.5, fract(floor(vSail.x/1.05)*.5 + floor(h/1.8)*.5)));
      carbon = mix(carbon, vec3(.16,.19,.21), max(batten, chordLn)*.75);
      float st = band(fr,.10,.24) + band(fr,.31,.41) + band(fr,.48,.55) + band(fr,.62,.66) + band(fr,.73,.75);
      vec3 stripe = mix(vec3(.02,.045,.075), vec3(.72,.76,.77), clamp(st,0.,1.));
      vec3 slate = vec3(.135,.17,.2) * (1. - .12*batten);
      vec3 base = carbon*uMix.x + stripe*uMix.y + slate*uMix.z;
      base = mix(base, vec3(.004), flap);
      float pr = pvReveal();
      diffuseColor.rgb = mix(base, vec3(.004,.022,.034), pr*.94);`)
      .replace('#include <emissivemap_fragment>', `
      { float cell = max(ln(vSail.x,.6,.022), ln(h,.6,.022));
        float bus = max(ln(vSail.x + .3,.6,.006), ln(h,.12,.004))*.3;
        vec2 id = floor(vec2(vSail.x, h)/.6);
        float rnd = fract(sin(dot(id, vec2(12.9898,78.233)))*43758.5453);
        float wave = .5 + .5*sin(uTime*1.3 - h*.55 + rnd*2.2);
        float edge = pr*(1.-pr)*4.;
        float inside = band(fr, .03, .97)*(1. - flap);
        totalEmissiveRadiance += uTeal*inside*pr*(cell*1.15 + bus*.6 + .05 + .16*wave*rnd);
        totalEmissiveRadiance += uTeal*edge*.5*step(.001,uPV)*step(uPV,.999);
      }`);
  };
  return m;
}

export function createYacht() {
  const root = new THREE.Group();
  const A = {};
  for (const n of ['solarSail', 'cabin', 'hull', 'batteryBank', 'hydrofoils']) root.add(A[n] = Object.assign(new THREE.Group(), { name: n }));

  const add = (parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = shadow;
    parent.add(m);
    return m;
  };
  const rod = (parent, a, b, r, mat, shadow = false) => {
    const va = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(va);
    const m = add(parent, new THREE.CylinderGeometry(r, r, d.length(), 8), mat, 0, 0, 0, shadow);
    m.position.copy(va).addScaledVector(d, .5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return m;
  };
  const box = (parent, w, h, d, mat, x, y, z, r = .05) => add(parent, new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1)), mat, x, y, z);

  const hullMat = new THREE.MeshPhysicalMaterial({ color: '#e8edf2', roughness: .3, metalness: .05, clearcoat: 1, clearcoatRoughness: .08 });
  const M = {
    bottom: new THREE.MeshStandardMaterial({ color: '#141b22', roughness: .5 }),
    deck: new THREE.MeshStandardMaterial({ color: '#c6cdd2', roughness: .75 }),
    white: new THREE.MeshPhysicalMaterial({ color: '#dfe5e9', roughness: .35, clearcoat: .7, clearcoatRoughness: .15 }),
    teak: new THREE.MeshStandardMaterial({ map: teakTex(), roughness: .8 }),
    dark: new THREE.MeshStandardMaterial({ color: '#12171d', roughness: .45, metalness: .3 }),
    carbon: new THREE.MeshPhysicalMaterial({ color: '#1a2027', roughness: .32, metalness: .35, clearcoat: .8, side: THREE.DoubleSide }),
    steel: new THREE.MeshStandardMaterial({ color: '#b6c0c8', roughness: .25, metalness: .95 }),
    wire: new THREE.MeshStandardMaterial({ color: '#7e8a94', roughness: .5, metalness: .5 }),
    cushion: new THREE.MeshStandardMaterial({ color: '#4a5259', roughness: .95 }),
    copper: new THREE.MeshStandardMaterial({ color: '#c98a5a', roughness: .3, metalness: .9 }),
    foil: new THREE.MeshPhysicalMaterial({ color: '#93a1ac', roughness: .3, metalness: .55, clearcoat: .6, side: THREE.DoubleSide }),
    pack: new THREE.MeshStandardMaterial({ color: '#5b6872', roughness: .32, metalness: .65 }),
    cyan: new THREE.MeshStandardMaterial({ color: '#0b2a2a', emissive: TEAL, emissiveIntensity: 1.6 }),
  };
  const interior = interiorTex();
  const glass = new THREE.MeshPhysicalMaterial({ color: '#0a1118', roughness: .06, metalness: .2, clearcoat: 1, transparent: true, opacity: .93, emissive: WARM, emissiveMap: interior, emissiveIntensity: 0 });
  const portGlass = new THREE.MeshPhysicalMaterial({ color: '#080d12', roughness: .06, clearcoat: 1, emissive: WARM, emissiveIntensity: 0 });

  /* ===== hull ===== */
  const H = A.hull;
  for (const side of [1, -1]) {
    add(H, hullPatch(0, 1, 0, 1, side, 110, 12), hullMat);
    add(H, hullPatch(0, 1, 1, 2, side, 110, 16), M.bottom);
    add(H, hullPatch(.47, .74, .2, .38, side, 30, 2, .012), portGlass, 0, 0, 0, false);
    rod(H, [X(.0), sheer(0) + .02, beam(0) * side], [X(.02), sheer(0) + .02, beam(.02) * side], .03, M.dark);
  }
  // open transom, cockpit runs through it
  const CK = 1.6, FLOOR = .78, CX = -3.2;
  const tr = new THREE.Shape();
  const ring = [];
  for (let s = 0; s <= 2.001; s += .1) ring.push(hullPoint(0, Math.min(s, 2), 1));
  ring.forEach((p, i) => (i ? tr.lineTo(p.z, p.y) : tr.moveTo(p.z, p.y)));
  [...ring].reverse().forEach((p) => tr.lineTo(-p.z, p.y));
  tr.lineTo(-CK, sheer(0)); tr.lineTo(-CK, FLOOR); tr.lineTo(CK, FLOOR); tr.lineTo(CK, sheer(0));
  const trans = add(H, new THREE.ShapeGeometry(tr), new THREE.MeshPhysicalMaterial().copy(hullMat), X(0), 0, 0);
  trans.material = hullMat.clone(); trans.material.side = THREE.DoubleSide;
  trans.rotation.y = -Math.PI / 2;

  const edge = (t0, t1, inset, n = 60) => {
    const a = [];
    for (let i = 0; i <= n; i++) { const t = lerp(t0, t1, i / n); a.push([X(t), Math.max(.01, beam(t) - inset)]); }
    return [...a, ...a.map(([x, z]) => [x, -z]).reverse()];
  };
  const deckPts = edge(0, 1, 0);
  deckPts.push([X(0), -CK], [CX, -CK], [CX, CK], [X(0), CK]);
  add(H, shapeXZ(deckPts, (x) => sheer(T(x))), M.deck);
  add(H, shapeXZ(edge(.6, .955, .26, 30), (x) => sheer(T(x)) + .012), M.teak);
  // cockpit
  const ckLen = CX - X(0), ckMid = (CX + X(0)) / 2;
  add(H, shapeXZ([[X(0), -CK], [CX, -CK], [CX, CK], [X(0), CK]], FLOOR), M.teak);
  for (const side of [1, -1]) {
    box(H, ckLen, 1.42 - FLOOR, .06, M.white, ckMid, (1.42 + FLOOR) / 2, CK * side, .02);
    box(H, 3.2, .36, .62, M.white, -5.0, FLOOR + .18, 1.24 * side);
    box(H, 3.1, .14, .58, M.cushion, -5.0, FLOOR + .43, 1.24 * side, .06);
    box(H, 3.1, .34, .13, M.cushion, -5.0, FLOOR + .62, 1.5 * side, .06);
    // helms
    box(H, .22, .82, .3, M.dark, -7.75, FLOOR + .41, .98 * side, .06);
    const w = add(H, new THREE.TorusGeometry(.46, .024, 10, 48), M.dark, -7.93, FLOOR + .84, .98 * side);
    w.rotation.y = Math.PI / 2;
    for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; rod(H, [-7.93, FLOOR + .84 + Math.cos(a) * .46, .98 * side + Math.sin(a) * .46], [-7.93, FLOOR + .84 - Math.cos(a) * .46, .98 * side - Math.sin(a) * .46], .012, M.steel); }
    // sheer rail and guard wires
    const sheerPts = [], lifeA = [], lifeB = [];
    for (let i = 0; i <= 50; i++) { const t = i / 50; sheerPts.push(new THREE.Vector3(X(t), sheer(t) + .02, beam(t) * side)); }
    add(H, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sheerPts), 120, .035, 6), M.dark);
    for (let i = 0; i <= 8; i++) {
      const t = lerp(.05, .97, i / 8), z = Math.max(.05, beam(t) - .1) * side, y = sheer(t);
      rod(H, [X(t), y, z], [X(t), y + .62, z], .014, M.steel);
      lifeA.push(new THREE.Vector3(X(t), y + .62, z)); lifeB.push(new THREE.Vector3(X(t), y + .34, z));
    }
    [lifeA, lifeB].forEach((p) => add(H, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 60, .009, 5), M.wire, 0, 0, 0, false));
    // winches
    for (const x of [-3.6, -2.7]) add(H, new THREE.CylinderGeometry(.09, .13, .2, 20), M.steel, x, sheer(T(x)) + .1, 2.0 * side);
  }
  box(H, .06, 1.42 - FLOOR, CK * 2, M.white, CX, (1.42 + FLOOR) / 2, 0, .02);
  box(H, 1.5, .06, .74, M.teak, -5.0, FLOOR + .66, 0, .03);
  box(H, .3, .62, .2, M.dark, -5.0, FLOOR + .32, 0);
  // foredeck hatches, bowsprit
  box(H, .9, .06, .9, M.dark, 5.5, sheer(T(5.5)) + .04, 0, .03);
  box(H, .6, .06, .6, M.dark, 7.0, sheer(T(7)) + .04, 0, .03);
  rod(H, [8.6, 1.72, 0], [10.1, 1.86, 0], .055, M.carbon, true);
  // name on both topsides
  const nameMat = new THREE.MeshBasicMaterial({ map: nameTex('#1a242e'), transparent: true, polygonOffset: true, polygonOffsetFactor: -2 });
  nameMat.toneMapped = true;
  for (const side of [1, -1]) {
    const g = hullPatch(.06, .3, .26, .72, side, 24, 4, .014);
    if (side < 0) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
    add(H, g, nameMat, 0, 0, 0, false);
  }

  /* ===== cabin ===== */
  const C = A.cabin, NP = 96;
  const plan = (a, xa, xf, w) => {
    const c = Math.cos(a), s = Math.sin(a), k = (v, p) => Math.sign(v) * Math.abs(v) ** p;
    const n = k(c, .62);
    return [lerp(xa, xf, (n + 1) / 2), w * k(s, .62) * (1 - .4 * smoothstep(n, -.3, 1))];
  };
  const L = [[1.4, -3.1, 4.5, 1.84], [1.68, -3.1, 4.25, 1.8], [2.3, -2.95, 2.75, 1.52], [2.3, -3.7, 2.95, 1.64], [2.42, -3.75, 2.8, 1.6], [2.52, -3.3, 2.1, 1.05], [2.55, -1, 0, .02]];
  const bandGeo = (i, j) => surface((u, v) => {
    const a = u * Math.PI * 2, p = plan(a, L[i][1], L[i][2], L[i][3]), q = plan(a, L[j][1], L[j][2], L[j][3]);
    return [lerp(q[0], p[0], v), lerp(L[j][0], L[i][0], v), lerp(q[1], p[1], v)];
  }, NP, 4, true);
  add(C, bandGeo(0, 1), M.white);
  add(C, bandGeo(1, 2), glass).castShadow = false;
  [[2, 3], [3, 4], [4, 5], [5, 6]].forEach(([i, j]) => { const m = add(C, bandGeo(i, j), i === 2 ? M.dark : M.white); m.material.side = THREE.DoubleSide; });
  for (let i = 0; i < 14; i++) {
    const a = (i + .5) / 14 * Math.PI * 2, p = plan(a, L[1][1], L[1][2], L[1][3]), q = plan(a, L[2][1], L[2][2], L[2][3]);
    rod(C, [p[0], L[1][0], p[1]], [q[0], L[2][0], q[1]], .022, M.dark);
  }
  box(C, 2.6, .03, 1.1, M.dark, -.5, 2.545, 0, .014);
  for (const side of [1, -1]) rod(C, [-2.8, 2.52, 1.22 * side], [1.3, 2.52, 1.12 * side], .018, M.steel);
  const cabinLight = new THREE.PointLight(WARM, 0, 14, 2);
  cabinLight.position.set(-3.4, 2.15, 0);
  C.add(cabinLight);

  /* ===== wing sail, jib, rigging ===== */
  const S = A.solarSail;
  const u = { uPV: { value: 0 }, uTime: { value: 0 }, uMix: { value: new THREE.Vector3(1, 0, 0) }, uTeal: { value: TEAL } };
  const MX = 1.5, BASE = 3, TOP = 21;
  const wing = new THREE.Group();
  wing.position.x = MX; wing.rotation.y = .15;
  S.add(wing);
  const secs = [];
  for (let i = 0; i <= 48; i++) {
    const v = i / 48;
    secs.push({ le: [-1.3 * v * v, lerp(BASE, TOP, v), 0], c: 6.1 * Math.sqrt(1 - (v * .93) ** 2.3), t: .115 });
  }
  const wingMesh = add(wing, airfoil(secs, 'z', 56), sailMaterial(u));
  rod(S, [MX - .5, 2.4, .03], [MX - .5, BASE + .1, .03], .17, M.carbon, true);
  // jib
  const tack = new THREE.Vector3(8.7, 2.05, 0), head = new THREE.Vector3(1.75, 17.2, 0), clew = new THREE.Vector3(2.5, 2.75, .95);
  const seams = canvasTex(256, 1024, (g, w, h) => {
    g.fillStyle = '#eef1f2'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(80,96,108,.4)'; g.lineWidth = 2;
    for (let i = 1; i < 13; i++) { g.beginPath(); g.moveTo(0, i * h / 13); g.quadraticCurveTo(w / 2, i * h / 13 + 26, w, i * h / 13 - 8); g.stroke(); }
    g.fillStyle = '#26323c'; g.fillRect(0, 0, 7, h);
  });
  const jib = add(S, surface((a, b) => {
    const p = tack.clone().lerp(head, a), q = clew.clone().lerp(head, a);
    q.x -= Math.sin(a * Math.PI) * .35;
    p.lerp(q, b);
    p.z += Math.sin(Math.PI * b ** .8) * .75 * (1 - a) ** .7;
    return p;
  }, 40, 20), new THREE.MeshStandardMaterial({ map: seams, roughness: .7, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: .05 }));
  jib.receiveShadow = false; // thin double-sided surface: self-shadowing stripes
  { const uv = jib.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getY(i), uv.getX(i)); }
  const tip = [MX - 1.35, TOP - .1, 0];
  rod(S, [9.0, 1.75, 0], [1.6, 17.5, 0], .022, M.wire);
  for (const side of [1, -1]) {
    rod(S, [1.2, 16.4, 0], [.2, 1.5, 2.5 * side], .02, M.wire);
    rod(S, tip, [-9.2, 1.45, 2.2 * side], .016, M.wire);
  }
  rod(S, [2.5, 2.75, .95], [-1.2, 2.6, 1.6], .014, M.wire);
  rod(S, tip, [tip[0], TOP + .75, 0], .03, M.steel);
  rod(S, [tip[0] - .5, TOP + .5, 0], [tip[0] + .3, TOP + .5, 0], .014, M.steel);

  /* ===== battery ===== */
  const B = A.batteryBank;
  box(B, 6.4, .1, 1.3, M.dark, .2, -.3, 0, .03);
  for (let i = 0; i < 8; i++) for (const side of [1, -1]) {
    const x = -2.6 + i * .8;
    box(B, .7, .5, .56, i % 2 ? M.pack : M.steel, x, .02, .31 * side, .05);
    box(B, .5, .035, .02, M.cyan, x, .1, .595 * side, .008);
    box(B, .12, .05, .3, M.copper, x, .29, .3 * side, .015);
    for (let k = 0; k < 3; k++) box(B, .52, .02, .02, M.steel, x, -.02 - k * .065, .592 * side, .006);
  }
  for (const side of [1, -1]) rod(B, [-2.9, .315, .3 * side], [3.3, .315, .3 * side], .03, M.copper);
  box(B, .3, .42, .8, M.steel, 3.45, -.02, 0, .06);

  /* ===== hydrofoils ===== */
  const F = A.hydrofoils;
  const strut = (x, y0, y1, c) => add(F, airfoil([{ le: [x, y0, 0], c, t: .13 }, { le: [x - .1, y1, 0], c: c * .82, t: .12 }], 'z'), M.foil);
  const wingFoil = (x, y, half, c) => add(F, airfoil(Array.from({ length: 25 }, (_, i) => {
    const s = i / 12 - 1, k = Math.abs(s);
    return { le: [x - .55 * k ** 1.8, y - .28 * k * k + (k > .9 ? (k - .9) * 2.6 : 0), s * half], c: c * Math.sqrt(1 - .8 * k ** 2.4), t: .12 };
  }), 'y'), M.foil);
  strut(1.3, -.35, -3.35, 1.05);
  wingFoil(1.5, -3.4, 2.9, 1.0);
  strut(-7.7, -.05, -2.9, .7);
  wingFoil(-7.6, -2.95, 1.6, .66);
  const capsule = (x, y, z, r, len, mat) => { const m = add(F, new THREE.CapsuleGeometry(r, len, 8, 20), mat, x, y, z); m.rotation.z = Math.PI / 2; return m; };
  capsule(.95, -3.4, 0, .15, 1.6, M.foil);
  capsule(-7.95, -2.95, 0, .1, .9, M.carbon);
  const props = [];
  for (const side of [1, -1]) {
    capsule(.85, -3.46, 1.35 * side, .17, .9, M.dark);
    const ringMesh = add(F, new THREE.TorusGeometry(.175, .014, 8, 32), M.cyan, 1.15, -3.46, 1.35 * side, false);
    ringMesh.rotation.y = Math.PI / 2;
    const p = new THREE.Group(); p.position.set(.2, -3.46, 1.35 * side);
    for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new RoundedBoxGeometry(.03, .5, .13, 2, .012), M.steel); b.geometry.translate(0, .27, 0); b.rotation.set(k * Math.PI * 2 / 3, 0, 0); p.add(b); }
    F.add(p); props.push(p);
  }

  F.traverse((o) => { o.receiveShadow = false; });

  /* ===== lights ===== */
  const gt = glowTex();
  const glowSprite = (parent, color, x, y, z, size) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0, fog: false }));
    s.position.set(x, y, z); s.scale.setScalar(size); parent.add(s); return s;
  };
  const mast = glowSprite(S, '#f3f8ff', tip[0], TOP + .85, 0, 3.4);
  const mastBulb = add(S, new THREE.SphereGeometry(.07, 12, 8), new THREE.MeshBasicMaterial({ color: '#8b949c' }), tip[0], TOP + .82, 0, false);
  const halo = glowSprite(C, '#ff9c4a', -.2, 2.0, 0, 11);
  const mk = [];
  for (const side of [1, -1]) {
    for (let i = 0; i < 11; i++) { const t = lerp(.04, .95, i / 10); mk.push(X(t), sheer(t) + .07, Math.max(.05, beam(t) - .18) * side); }
    for (let i = 0; i < 6; i++) mk.push(lerp(-9.1, -3.5, i / 5), FLOOR + .1, 1.52 * side);
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute(mk, 3));
  const markers = new THREE.Points(mg, new THREE.PointsMaterial({ map: gt, color: '#ffc58a', size: .75, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  H.add(markers);
  const cockpitLight = new THREE.PointLight(WARM, 0, 9, 2);
  cockpitLight.position.set(-6.2, 1.9, 0);
  H.add(cockpitLight);

  /* ===== callout anchors ===== */
  const anchor = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
  const anchors = {
    solarSail: anchor(S, 0, 12.5, .3), cabin: anchor(C, -2.2, 2.2, 1.5), hull: anchor(H, 5.6, .95, 1.5),
    batteryBank: anchor(B, -2.4, .1, .6), hydrofoils: anchor(F, .6, -3.45, 1.9),
  };

  /* ===== live controls ===== */
  const hullTarget = new THREE.Color('#e8edf2'), mixTarget = new THREE.Vector3(1, 0, 0);
  const names = { dark: nameMat.map, light: nameTex('#dbe4ea') };
  document.fonts?.load('500 84px "Plus Jakarta Sans Variable"').then(() => {
    const isLight = nameMat.map === names.light;
    names.dark = nameTex('#1a242e'); names.light = nameTex('#dbe4ea');
    nameMat.map = isLight ? names.light : names.dark;
  });
  const OFFSET = { solarSail: 4.4, cabin: 2.1, hull: 0, batteryBank: -2.2, hydrofoils: -3.5 };
  const nameBase = new THREE.Color();

  return {
    root, assemblies: A, anchors,
    setHull(hex) {
      hullTarget.set(hex);
      const l = hullTarget.r * .3 + hullTarget.g * .6 + hullTarget.b * .1;
      nameMat.map = l > .22 ? names.dark : names.light;
    },
    setSail(i) { mixTarget.set(+(i === 0), +(i === 1), +(i === 2)); },
    update({ time, dt, explode, night, pv, speed, light }) {
      const k = 1 - Math.exp(-dt * 7);
      hullMat.color.lerp(hullTarget, k);
      trans.material.color.copy(hullMat.color);
      u.uMix.value.lerp(mixTarget, k);
      u.uPV.value = pv; u.uTime.value = time;
      let i = 0;
      for (const n in A) { A[n].position.y = OFFSET[n] * explode + Math.sin(time * .8 + i * 1.4) * .11 * explode; i++; }
      glass.emissiveIntensity = night * 1.9;
      glass.opacity = lerp(.93, 1, night);
      portGlass.emissiveIntensity = night * .75;
      cabinLight.intensity = night * 26;
      cockpitLight.intensity = night * 12;
      halo.material.opacity = night * .3;
      mast.material.opacity = night;
      mastBulb.material.color.setScalar(lerp(.35, 1, night));
      markers.material.opacity = night * .95;
      nameMat.color.copy(nameBase.setScalar(clamp(light, .12, 1)));
      props.forEach((p, j) => { p.rotation.x += dt * (1.5 + speed * 9) * (j ? -1 : 1); });
    },
    wingMesh,
  };
}
