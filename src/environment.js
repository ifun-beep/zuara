// Sky, sea, stars and mist. Sky and sea share uniforms so the horizon always matches.
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

export const U = {
  uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() },
  uGlow: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uLightDir: { value: new THREE.Vector3(0, 1, 0) },
  uVeil: { value: 0 }, uCloud: { value: .4 }, uFog: { value: .01 }, uTime: { value: 0 },
  uChop: { value: .3 }, uFlow: { value: 0 }, uWake: { value: 0 }, uWakeAng: { value: 0 }, uStar: { value: 0 },
};

const SKY = /* glsl */`
  uniform vec3 uTop, uMid, uHor, uGlow, uDeep, uSunDir; uniform float uVeil;
  vec3 skyColor(vec3 d){
    float h = max(d.y, 0.);
    vec3 c = mix(uHor, uMid, smoothstep(0., .2, h));
    c = mix(c, uTop, smoothstep(.08, .7, h));
    float s = max(dot(d, uSunDir), 0.);
    c += uGlow*(pow(s, 5.)*.32 + pow(s, 36.)*.5)*exp(-h*2.2);
    return mix(c, uHor, uVeil);
  }`;

export function createSky() {
  const m = new THREE.ShaderMaterial({
    uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: SKY + /* glsl */`
      varying vec3 vD; uniform float uCloud, uTime;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+1.),f.x), f.y); }
      float fbm(vec2 p){ float v=0., a=.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+7.1; a*=.5; } return v; }
      void main(){
        vec3 d = normalize(vD);
        vec3 c = skyColor(d);
        if(d.y > 0.){
          vec2 q = d.xz/(d.y + .09)*vec2(.55, 1.5) + uTime*.004;
          float cl = smoothstep(.46, .85, fbm(q))*smoothstep(0., .1, d.y)*smoothstep(.75, .2, d.y);
          float s = pow(max(dot(d, uSunDir), 0.), 6.);
          vec3 lit = mix(uHor*1.12, uHor*.9 + uGlow*.7, s);
          c = mix(c, lit, cl*uCloud*(1. - uVeil));
          float disc = smoothstep(.99972, .99984, dot(d, uSunDir));
          c += uGlow*disc*2.5*(1.-uVeil)*smoothstep(.16, .42, uGlow.r);
        } else c = mix(uHor, uDeep, smoothstep(0., .12, -d.y));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb += (hash(gl_FragCoord.xy) - .5)/200.; // dither, stops gradient banding
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 32), m);
  mesh.renderOrder = -10; mesh.frustumCulled = false;
  return mesh;
}

export function createStars(n = 8000) {
  const pos = [], att = [];
  for (let i = 0; i < n; i++) {
    const y = Math.random() ** 1.15, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - y * y);
    pos.push(Math.cos(a) * r * 850, y * 850 + 12, Math.sin(a) * r * 850);
    att.push(.7 + Math.random() ** 7 * 3.2, Math.random() * 6.28);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aS', new THREE.Float32BufferAttribute(att, 2));
  const m = new THREE.ShaderMaterial({
    uniforms: { uStar: U.uStar, uTime: U.uTime, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 aS; varying float vA; uniform float uTime, uPx, uStar;
      void main(){ vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p;
        float low = smoothstep(10., 160., position.y);
        vA = uStar*low*(.55 + .45*sin(uTime*1.4 + aS.y*9.))*min(1., aS.x*1.3); gl_PointSize = (aS.x*1.2 + 1.8)*uPx; }`,
    fragmentShader: `varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.85,.92,1.), vA*smoothstep(.5,.1,d)); }`,
  });
  const p = new THREE.Points(g, m);
  p.frustumCulled = false; p.renderOrder = -9;
  return p;
}

// Tileable wave normals from summed integer-frequency sines.
function waveNormals(size = 256) {
  const waves = Array.from({ length: 46 }, () => {
    const a = Math.random() * 6.283, f = 2 + Math.random() ** 1.6 * 22;
    const kx = Math.round(Math.cos(a) * f), ky = Math.round(Math.sin(a) * f);
    return [kx, ky, Math.random() * 6.283, 1 / (1.5 + Math.hypot(kx, ky)) ** 1.05];
  });
  const d = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let dx = 0, dy = 0;
    for (const [kx, ky, p, a] of waves) { const c = Math.cos((kx * x + ky * y) / size * 6.283 + p) * a; dx += kx * c; dy += ky * c; }
    const i = (y * size + x) * 4;
    d[i] = 127.5 + dx * 17; d[i + 1] = 127.5 + dy * 17; d[i + 2] = 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export function createOcean(w, h) {
  const sea = new Reflector(new THREE.PlaneGeometry(2600, 2600), {
    textureWidth: w, textureHeight: h, clipBias: .003, multisample: 4,
    shader: {
      name: 'Sea',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vP;
        void main(){ vUv = textureMatrix*vec4(position,1.); vP = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: SKY + /* glsl */`
        uniform sampler2D tDiffuse, tN; uniform vec3 uLightDir, uSunCol; uniform float uFog, uTime, uChop, uFlow, uWake, uWakeAng;
        varying vec4 vUv; varying vec3 vP;
        vec2 nm(vec2 p){ return texture2D(tN, p).xy*2. - 1.; }
        void main(){
          vec3 E = cameraPosition - vP; float dist = length(E); vec3 V = E/dist;
          float ca = cos(uWakeAng), sa = sin(uWakeAng);
          vec2 fl = vec2(ca, -sa)*uFlow;
          vec2 p = vP.xz + fl;
          vec2 n = nm(p/47. + uTime*vec2(.006,.004)) + nm(p/19. - uTime*vec2(.011,-.008)) + .8*nm(p.yx/7.3 + uTime*vec2(.021,.014)) + .5*nm(p/2.9 - uTime*vec2(.03,.022));
          n *= uChop/(1. + dist*.012);
          vec3 N = normalize(vec3(n.x, 1., n.y));
          float fres = .025 + .975*pow(1. - max(dot(N, V), 0.), 5.);
          vec2 uv = vUv.xy/vUv.w + n*vec2(.11, .2);
          vec3 refl = texture2D(tDiffuse, clamp(uv, .001, .999)).rgb;
          vec3 body = mix(uDeep, uHor*.5 + uDeep*.5, .18 + .25*clamp(n.x + n.y, 0., 1.));
          vec3 c = mix(body, refl, clamp(fres*1.1 + .1, 0., 1.));
          vec3 H = normalize(V + uLightDir);
          c += uSunCol*pow(max(dot(N, H), 0.), 420.)*1.4;
          vec3 H2 = normalize(V + uSunDir);
          c += uGlow*pow(max(dot(N, H2), 0.), 160.)*.9*step(-.02, uSunDir.y);
          // wake, in boat space
          if(uWake > .001){
            vec2 b = vec2(vP.x*ca - vP.z*sa, vP.x*sa + vP.z*ca);
            float aft = 1.2 - b.x, tex = nm(p/3.1).x*.6 + nm(p/1.3).y*.6;
            float fade = exp(-max(aft,0.)*.022)*step(0., aft);
            float centre = exp(-pow(b.y/(.35 + aft*.035), 2.))*(.55 + tex);
            float arm = exp(-pow((abs(b.y) - aft*.2)/(.18 + aft*.03), 2.))*(.4 + tex*1.1)*.75;
            float foam = clamp((centre + arm)*fade, 0., 1.)*uWake;
            c = mix(c, uHor*.5 + vec3(.42,.47,.5), foam*.8);
          }
          vec3 far = skyColor(normalize(vec3(-V.x, .0, -V.z)));
          float f = 1. - exp(-pow((uFog*.75 + .0032)*dist, 2.));
          c = mix(c, far, f);
          gl_FragColor = vec4(c, mix(.9, 1., max(f, fres)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  Object.assign(sea.material.uniforms, U, { tN: { value: waveNormals() } });
  sea.material.transparent = true;
  sea.rotation.x = -Math.PI / 2;
  sea.renderOrder = -1;
  return sea;
}

export function createMist() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 90; i++) {
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random());
    const x = 256 + Math.cos(a) * r * 150, y = 128 + Math.sin(a) * r * 52, s = 30 + Math.random() * 60;
    const k = g.createRadialGradient(x, y, 0, x, y, s);
    k.addColorStop(0, 'rgba(255,255,255,.09)'); k.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = k; g.fillRect(x - s, y - s, s * 2, s * 2);
  }
  const map = new THREE.CanvasTexture(c), group = new THREE.Group(), banks = [];
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false }));
    const w = 34 + Math.random() * 26;
    s.scale.set(w, w * .42, 1);
    s.userData = { a: side * (2 + Math.random() * 13), y: 1 + Math.random() * 11, d: -6 + i * 1.9, side, ph: Math.random() * 6 };
    s.renderOrder = 5;
    group.add(s); banks.push(s);
  }
  const right = new THREE.Vector3(), fwd = new THREE.Vector3();
  group.userData.update = (amount, time, camera) => {
    group.visible = amount > .004;
    if (!group.visible) return;
    camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    right.set(-fwd.z, 0, fwd.x);
    const open = (1 - amount) * 34;
    for (const s of banks) {
      const k = s.userData;
      s.position.copy(right).multiplyScalar(k.a + k.side * open + Math.sin(time * .1 + k.ph) * 2).addScaledVector(fwd, -k.d);
      s.position.y = k.y;
      s.material.opacity = Math.min(1, amount * 1.3) * .85;
      s.material.color.copy(U.uHor.value).multiplyScalar(1.18);
    }
  };
  return group;
}
