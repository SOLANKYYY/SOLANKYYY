// Night scene for Om Solanki's profile. The same file draws the live page and the recorded loop.
import * as THREE from 'three';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';
import { TTFLoader } from 'three/addons/loaders/TTFLoader.js';
import { Font } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import HDRI from './night.exr.js'; // "night" from @pmndrs/assets (Poly Haven, CC0)
import { hdriLighting } from './lights.js';

export const LOOP = 6; // seconds; every motion below repeats exactly after this
const TAU = Math.PI * 2, W0 = TAU / LOOP;
const CYAN = 0x22d3ee, VIOLET = 0x8b5cf6, PINK = 0xf472b6, BLUE = 0x3b82f6;

let seed = 11;
const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const range = (a, b) => a + rnd() * (b - a);

// ---------- value noise ----------
const h3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = v => v * v * (3 - 2 * v), u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const L = (a, b, t) => a + (b - a) * t, c = (i, j, k) => h3(xi + i, yi + j, zi + k);
  return L(L(L(c(0,0,0), c(1,0,0), u), L(c(0,1,0), c(1,1,0), u), v), L(L(c(0,0,1), c(1,0,1), u), L(c(0,1,1), c(1,1,1), u), v), w) * 2 - 1;
}

// ---------- textures (drawn here, so nothing is borrowed) ----------
function canvas(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; }
function tex(c, srgb = false, rx = 1, ry = 1) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
function circuit() {
  return canvas(2048, 1024, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let i = 0; i < 330; i++) {
      let x = Math.round(range(0, w) / 16) * 16, y = Math.round(range(0, h) / 16) * 16;
      g.strokeStyle = g.fillStyle = ['#22d3ee', '#22d3ee', '#8b5cf6', '#f472b6'][i % 4]; g.lineWidth = i % 9 ? 2.5 : 5;
      g.beginPath(); g.moveTo(x, y);
      for (let k = 0; k < 4; k++) { if (k % 2) y += Math.round(range(-6, 6)) * 16; else x += Math.round(range(-8, 8)) * 16; g.lineTo(x, y); }
      g.stroke(); g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill();
    }
  });
}
function grain(w, h, base, amp) {
  return canvas(w, h, (g) => {
    const d = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = base + amp * (noise(x / 9, y / 9, 3) * .6 + noise(x / 31, y / 31, 8) * .4), i = (y * w + x) * 4;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  });
}
function normalFrom(src, strength) {
  const w = src.width, h = src.height, s = src.getContext('2d').getImageData(0, 0, w, h).data;
  return canvas(w, h, (g) => {
    const d = g.createImageData(w, h), at = (x, y) => s[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = new THREE.Vector3((at(x - 1, y) - at(x + 1, y)) * strength, (at(x, y + 1) - at(x, y - 1)) * strength, 1).normalize(), i = (y * w + x) * 4;
      d.data[i] = (n.x * .5 + .5) * 255; d.data[i + 1] = (n.y * .5 + .5) * 255; d.data[i + 2] = (n.z * .5 + .5) * 255; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  });
}
function windows() {
  return canvas(128, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let y = 8; y < h - 8; y += 16) for (let x = 10; x < w - 12; x += 18) {
      if (rnd() > .34) continue;
      g.fillStyle = ['#ffd9a0', '#ffd9a0', '#8be9ff', '#c4b5fd', '#ff9ecb'][Math.floor(rnd() * 5)]; g.globalAlpha = range(.35, 1); g.fillRect(x, y, 9, 8); g.globalAlpha = 1;
    }
  });
}

export async function createScene(canvasEl, { width = 1200, height = 500, live = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: false, preserveDrawingBuffer: !live, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.setSize(width, height, false);
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x0a0e22, .022);
  const camera = new THREE.PerspectiveCamera(32, width / height, .1, 200);
  const target = new THREE.Vector3(0, 1.72, 0);

  // 4. night HDRI: background and image-based lighting
  const hdri = await new EXRLoader().loadAsync(HDRI);
  hdri.mapping = THREE.EquirectangularReflectionMapping;
  scene.background = hdri;
  scene.backgroundIntensity = .42;
  scene.backgroundRotation.set(-.42, Math.PI * .5, 0);
  const lighting = hdriLighting(renderer, hdri, scene.backgroundRotation);
  scene.environment = lighting; scene.environmentIntensity = .95;

  scene.add(new THREE.HemisphereLight(0x6677ff, 0x120a1e, .2));
  const moon = new THREE.DirectionalLight(0xbfd3ff, .45); moon.position.set(-6, 8, 6); scene.add(moon);

  // ---------- 1, 2, 5, 6. the core: high-poly, textured, PBR, emissive ----------
  const uTime = { value: 0 };
  function coreGeometry(seg) {
    const g = new THREE.SphereGeometry(1.22, Math.round(seg * 1.35), seg), p = g.attributes.position, v = new THREE.Vector3();
    const crev = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).normalize();
      const wx = noise(v.x * 1.7, v.y * 1.7, v.z * 1.7) * .7;
      const fold = Math.abs(noise(v.x * 3.1 + wx, v.y * 3.1 + wx, v.z * 3.1 - wx));
      const r = 1.22 * (.9 + .2 * Math.pow(fold, .55) + .025 * noise(v.x * 9, v.y * 9, v.z * 9));
      crev[i] = 1 - THREE.MathUtils.smoothstep(fold, .015, .13);
      v.multiplyScalar(r); p.setXYZ(i, v.x, v.y, v.z);
    }
    g.setAttribute('crev', new THREE.BufferAttribute(crev, 1)); g.computeVertexNormals();
    const n = g.attributes.normal, cols = Math.round(seg * 1.35) + 1, a = new THREE.Vector3(), b = new THREE.Vector3();
    for (let row = 0; row <= seg; row++) { // join the normals along the seam
      const i = row * cols, j = i + cols - 1; a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, j)).normalize(); n.setXYZ(i, a.x, a.y, a.z); n.setXYZ(j, a.x, a.y, a.z);
    }
    return g;
  }
  const rough = grain(512, 256, 96, 90);
  const maps = { roughnessMap: tex(rough, false, 3, 2), normalMap: tex(normalFrom(rough, 2.2), false, 3, 2), emissiveMap: tex(circuit(), true, 1, 1) };
  const coreMat = new THREE.MeshStandardMaterial({ color: 0x3a467a, metalness: .92, roughness: .5, emissive: 0xffffff, emissiveIntensity: .95, ...maps });
  coreMat.onBeforeCompile = s => {
    s.uniforms.uTime = uTime;
    s.vertexShader = 'attribute float crev; varying float vCrev; varying vec3 vObj;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCrev = crev; vObj = position;');
    s.fragmentShader = 'uniform float uTime; varying float vCrev; varying vec3 vObj;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float wave = .5 + .5 * sin(vObj.y * 4.5 - uTime * ${(W0 * 3).toFixed(6)});
      totalEmissiveRadiance += mix(vec3(.05,.55,.95), vec3(.85,.12,.75), smoothstep(-1., 1., vObj.x + vObj.y * .5)) * vCrev * (.25 + 2.1 * pow(wave, 5.));`);
  };
  const geoHi = coreGeometry(440), geoLo = coreGeometry(36);
  const core = new THREE.Mesh(geoHi, coreMat); core.position.set(3.55, 2.12, -.4); scene.add(core);
  const coreLight = new THREE.PointLight(0x55bbff, 9, 12); coreLight.position.copy(core.position).add(new THREE.Vector3(0, -.2, 1.7)); scene.add(coreLight);

  // ---------- 3. instancing: two rings of shards round the core ----------
  const shardGeo = new THREE.OctahedronGeometry(.055), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  const metalShard = new THREE.MeshStandardMaterial({ metalness: 1, roughness: .18, envMapIntensity: 1.25 });
  const glowShard = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1) });
  function ring(count, mat, radius, spread, tiltX, tiltZ, dir, hdr) {
    const mesh = new THREE.InstancedMesh(shardGeo, mat, count), data = [];
    for (let i = 0; i < count; i++) {
      data.push({ a: rnd() * TAU, r: radius + range(-spread, spread), y: range(-spread, spread) * .35, s: range(.35, 1.2), spin: 1 + Math.floor(rnd() * 3), ph: rnd() * TAU });
      mesh.setColorAt(i, C.setHex([CYAN, VIOLET, PINK, 0xdbe4ff][Math.floor(rnd() * 4)]).multiplyScalar(hdr));
    }
    const holder = new THREE.Group(); holder.position.copy(core.position); holder.rotation.set(tiltX, 0, tiltZ); holder.add(mesh); scene.add(holder);
    mesh.userData.update = t => {
      for (let i = 0; i < count; i++) {
        const d = data[i], a = d.a + dir * t * W0;
        P.set(Math.cos(a) * d.r, d.y, Math.sin(a) * d.r); Q.setFromEuler(E.set(d.ph + t * W0 * d.spin, d.ph, t * W0 * d.spin)); S.set(d.s, d.s * 1.8, d.s);
        mesh.setMatrixAt(i, M.compose(P, Q, S));
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    return mesh;
  }
  const rings = [ring(620, metalShard, 2.05, .2, .42, -.2, 1, 1), ring(150, glowShard, 2.05, .26, .42, -.2, 1, 1.5), ring(260, metalShard, 2.55, .12, -.5, .32, -1, 1)];
  const comets = [...Array(5)].map((_, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(.045, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color([CYAN, PINK, VIOLET][i % 3]).multiplyScalar(7) }));
    m.userData = { r: range(1.75, 2.35), tx: range(-1.1, 1.1), tz: range(-.8, .8), ph: rnd() * TAU, k: (i % 2 ? -1 : 1) * 2 }; scene.add(m); return m;
  });

  // a night city made of instanced towers with lit windows
  const win = windows();
  const city = [1, 2, 3, 4].map(level => {
    const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, .5, 0);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i) * level * .55);
    const m = new THREE.MeshStandardMaterial({ color: 0x0b1022, metalness: .7, roughness: .3, envMapIntensity: .55, emissive: 0xffffff, emissiveMap: tex(win, true), emissiveIntensity: .9 });
    const n = 90, mesh = new THREE.InstancedMesh(g, m, n);
    for (let i = 0; i < n; i++) {
      const z = range(-34, -13), x = range(-30, 30), hgt = level * range(.42, .72) * (1 + .35 * Math.max(0, -z - 20) / 14);
      mesh.setMatrixAt(i, M.compose(P.set(x, 0, z), Q.identity(), S.set(range(.6, 1.35), hgt, range(.6, 1.35))));
    }
    scene.add(mesh); return mesh;
  });

  // ---------- the name ----------
  const font = new Font(await new TTFLoader().loadAsync(new URL('./font.woff', import.meta.url).href));
  const text = (str, size, depth) => new TextGeometry(str, { font, size, depth, curveSegments: 8, bevelEnabled: true, bevelThickness: depth * .12, bevelSize: size * .012, bevelSegments: 3 });
  const probe = text('SOLANKI', 1, .1); probe.computeBoundingBox(); const size = 5.9 / (probe.boundingBox.max.x - probe.boundingBox.min.x);
  const side = new THREE.MeshStandardMaterial({ color: 0x6f7ccf, metalness: 1, roughness: .22, envMapIntensity: 2 });
  const face = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: .85, roughness: .18, clearcoat: .7, clearcoatRoughness: .07, envMapIntensity: 1.6,
    emissive: 0xffffff, emissiveIntensity: .34, fog: false });
  face.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= vColor.rgb;'); };
  const stops = [new THREE.Color(0x35d8f2), new THREE.Color(0x9d7bff), new THREE.Color(0xf472b6)];
  function word(str, y, gradient) {
    const g = text(str, size, .24); g.computeBoundingBox(); const bb = g.boundingBox, p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const u = (p.getX(i) - bb.min.x) / (bb.max.x - bb.min.x);
      if (gradient) c.copy(stops[u < .5 ? 0 : 1]).lerp(stops[u < .5 ? 1 : 2], u < .5 ? u * 2 : u * 2 - 1).multiplyScalar(.95); else c.setRGB(.68, .72, .88);
      col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, [face, side]); m.position.set(-6.55 - bb.min.x, y, 0); scene.add(m); return m;
  }
  word('OM', 2.3, false); word('SOLANKI', .98, true);
  const sub = new THREE.Mesh(text('AI  ·  COMPUTER VISION', size * .2, .05), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x67e8f9).multiplyScalar(1.02), fog: false }));
  sub.position.set(-6.5, .42, .12); scene.add(sub);

  // ---------- 8. planar reflection under a patchy wet floor ----------
  const mirror = new Reflector(new THREE.PlaneGeometry(120, 80), { textureWidth: width, textureHeight: height, color: 0x8a90a8, clipBias: .003 });
  mirror.rotation.x = -Math.PI / 2; mirror.position.z = -20; scene.add(mirror);
  const wet = canvas(512, 512, (g, w, h) => {
    const d = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const n = noise(x / 62, y / 62, 1) + .5 * noise(x / 21, y / 21, 5), v = 62 + 165 * THREE.MathUtils.smoothstep(n, -.15, .45), i = (y * w + x) * 4;
      d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  });
  const tiles = canvas(256, 256, (g, w) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, w); g.strokeStyle = '#2b55a8'; g.lineWidth = 3; g.strokeRect(0, 0, w, w); });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), new THREE.MeshStandardMaterial({
    color: 0x070a15, metalness: .35, roughness: .55, normalMap: tex(normalFrom(rough, 1.2), false, 30, 20), transparent: true,
    alphaMap: tex(wet, false, 7, 5), emissive: 0xffffff, emissiveMap: tex(tiles, true, 80, 53), emissiveIntensity: .55, envMapIntensity: .28 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, .004, -20); scene.add(ground);

  // ---------- 9. particles ----------
  const NP = 560, HGT = 6, pos = new Float32Array(NP * 3), info = new Float32Array(NP * 4), pcol = new Float32Array(NP * 3);
  for (let i = 0; i < NP; i++) {
    pos.set([range(-10, 10), range(0, HGT), range(-9, 3.5)], i * 3);
    info.set([1 + Math.floor(rnd() * 2) * (rnd() > .7 ? 1 : 0), rnd() * TAU, range(.015, .06) * (rnd() > .97 ? 2.2 : 1), 0], i * 4);
    C.setHex([CYAN, CYAN, VIOLET, PINK, 0xffffff][Math.floor(rnd() * 5)]); pcol.set([C.r, C.g, C.b], i * 3);
  }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('info', new THREE.BufferAttribute(info, 4)); pg.setAttribute('col', new THREE.BufferAttribute(pcol, 3));
  const dust = new THREE.Points(pg, new THREE.ShaderMaterial({
    uniforms: { uTime, uScale: { value: height / (2 * Math.tan(THREE.MathUtils.degToRad(16))) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 info; attribute vec3 col; uniform float uTime, uScale; varying vec3 vC; varying float vA;
      void main(){ vec3 p = position; p.y = mod(p.y + uTime / ${LOOP}.0 * info.x * ${HGT}.0, ${HGT}.0); p.x += sin(uTime * ${W0.toFixed(6)} * info.x + info.y) * .18;
        vec4 mv = modelViewMatrix * vec4(p,1.); gl_Position = projectionMatrix * mv; gl_PointSize = info.z * uScale / -mv.z;
        vC = col; vA = smoothstep(0., .5, p.y) * (1. - smoothstep(${HGT - 1.5}, ${HGT}.0, p.y)); }`,
    fragmentShader: `varying vec3 vC; varying float vA; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = smoothstep(1., 0., d); gl_FragColor = vec4(vC * 1.7, a * a * vA); }`
  }));
  dust.frustumCulled = false; scene.add(dust);

  const NS = 420, spos = new Float32Array(NS * 3), sph = new Float32Array(NS);
  for (let i = 0; i < NS; i++) { spos.set([range(-48, 48), range(3.4, 22), range(-62, -46)], i * 3); sph[i] = rnd(); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(spos, 3)); sg.setAttribute('ph', new THREE.BufferAttribute(sph, 1));
  const stars = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: { uTime }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float ph; uniform float uTime; varying float vA; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_PointSize = 1.2 + 2.2 * step(.93, ph);
      vA = .35 + .65 * (.5 + .5 * sin(uTime * ${W0.toFixed(6)} * (1. + floor(ph * 3.)) + ph * 40.)); }`,
    fragmentShader: `varying float vA; void main(){ gl_FragColor = vec4(vec3(.8, .86, 1.) * vA, 1.); }` }));
  stars.frustumCulled = false; scene.add(stars);

  // ---------- 7. spotlights and the light they leave in the air ----------
  const spots = [[-4.6, 7.4, -2.2, -3.6, CYAN], [.7, 7.8, -3.4, .9, VIOLET], [6.4, 7.2, -1.6, 4.2, PINK]].map(([x, y, z, tx, color], i) => {
    const l = new THREE.SpotLight(color, 130, 22, .24, .7, 2); l.position.set(x, y, z); l.target.position.set(tx, 0, -.5); scene.add(l, l.target); l.userData = { tx, i }; return l;
  });

  // ---------- render targets and passes ----------
  const rt = (w, h, extra = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, ...extra });
  const sceneRT = rt(width, height, { depthTexture: new THREE.DepthTexture(width, height) });
  const accumRT = rt(width, height, { depthBuffer: false }), compRT = rt(width, height, { depthBuffer: false }), volRT = rt(width >> 1, height >> 1, { depthBuffer: false });
  const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  const pass = (fragmentShader, uniforms, extra = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader, depthTest: false, depthWrite: false, ...extra }));
  const blend = pass('uniform sampler2D t; uniform float w; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).rgb, w); }',
    { t: { value: sceneRT.texture }, w: { value: 1 } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor });
  const vol = pass(`uniform sampler2D tDepth; uniform mat4 uInvProj, uWorld; uniform vec3 uCam, uPos[3], uDir[3], uCol[3]; uniform float uCos, uTime; varying vec2 vUv;
    float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
    float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
      return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x), mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x), f.y), mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x), mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x), f.y), f.z); }
    void main(){
      float d = texture2D(tDepth, vUv).x; vec4 v = uInvProj * vec4(vUv * 2. - 1., d * 2. - 1., 1.); v /= v.w;
      vec3 rd = (uWorld * v).xyz - uCam; float dist = length(rd); rd /= dist; dist = min(dist, 24.);
      float st = dist / 36.; float t = st * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); vec3 acc = vec3(0.);
      vec3 drift = .45 * vec3(sin(uTime * ${W0.toFixed(6)}), cos(uTime * ${W0.toFixed(6)}), 0.);
      for (int i = 0; i < 36; i++) { vec3 p = uCam + rd * t; t += st; if (p.y < 0.) continue;
        float dust = .35 + 1.3 * n3(p * 1.5 + drift);
        for (int k = 0; k < 3; k++) { vec3 L = p - uPos[k]; float r = length(L); float c = dot(L / r, uDir[k]);
          acc += uCol[k] * smoothstep(uCos, mix(uCos, 1., .75), c) * dust * st / (1. + .035 * r * r); } }
      gl_FragColor = vec4(acc * .16, 1.); }`,
    { tDepth: { value: sceneRT.depthTexture }, uInvProj: { value: new THREE.Matrix4() }, uWorld: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() },
      uPos: { value: spots.map(s => s.position) }, uDir: { value: spots.map(() => new THREE.Vector3()) }, uCol: { value: spots.map(s => s.color) }, uCos: { value: Math.cos(.24) }, uTime });
  const comp = pass('uniform sampler2D a, v; uniform float k; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(a, vUv).rgb + texture2D(v, vUv).rgb * k, 1.); }',
    { a: { value: accumRT.texture }, v: { value: volRT.texture }, k: { value: 1 } });
  const bloom = new UnrealBloomPass(new THREE.Vector2(width, height), .55, .5, .9); bloom.setSize(width, height);
  const finish = pass(`uniform sampler2D t; varying vec2 vUv;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
    void main(){ vec3 c = aces(texture2D(t, vUv).rgb * .92); vec2 q = vUv - .5; c *= 1. - .42 * dot(q, q) * 1.6;
      gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1./2.4)) - .055, step(.0031308, c)), 1.); }`, { t: { value: compRT.texture } });

  const on = { highpoly: true, textures: true, instancing: true, hdri: true, pbr: true, bloom: true, volumetric: true, reflection: true, particles: true, motionblur: true };
  let free = false; // true once the visitor moves the camera

  function update(t) {
    uTime.value = t % LOOP;
    scene.environmentRotation.y = .24 * Math.sin(t * W0);
    const s = Math.sin(t * W0), c = Math.cos(t * W0);
    if (!free) { camera.position.set(.34 * s, 2.05 + .07 * c, 11.3); camera.lookAt(target); }
    core.rotation.set(.18 * s, t * W0, 0);
    rings.forEach(r => r.userData.update(t));
    comets.forEach(m => {
      const d = m.userData, a = d.ph + d.k * t * W0;
      m.position.set(Math.cos(a) * d.r, 0, Math.sin(a) * d.r).applyEuler(E.set(d.tx, 0, d.tz)).add(core.position);
    });
    spots.forEach(l => { l.target.position.x = l.userData.tx + .9 * Math.sin(t * W0 + l.userData.i * 2.1); l.target.updateMatrixWorld(); });
  }

  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  let primed = false;
  // samples > 1: true motion blur (and smooth edges) by averaging moments inside the shutter time
  function render(t, samples = 1, shutter = 0) {
    renderer.autoClear = true;
    const keep = live && on.motionblur && primed ? .5 : 0; // live view: blend with the last frame
    if (!keep) { renderer.setRenderTarget(accumRT); renderer.setClearColor(0, 1); renderer.clear(); }
    for (let k = 0; k < samples; k++) {
      update(t + (samples > 1 ? shutter * k / (samples - 1) : 0));
      if (samples > 1) camera.setViewOffset(width, height, halton(k + 1, 2) - .5, halton(k + 1, 3) - .5, width, height);
      renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
      renderer.autoClear = false; renderer.setRenderTarget(accumRT);
      if (keep) { blend.material.blendSrc = THREE.SrcAlphaFactor; blend.material.blendDst = THREE.OneMinusSrcAlphaFactor; blend.material.uniforms.w.value = 1 - keep; }
      else { blend.material.blendSrc = THREE.SrcAlphaFactor; blend.material.blendDst = THREE.OneFactor; blend.material.uniforms.w.value = 1 / samples; }
      blend.render(renderer); renderer.autoClear = true;
    }
    primed = true;
    const u = vol.material.uniforms;
    u.uInvProj.value.copy(camera.projectionMatrixInverse); u.uWorld.value.copy(camera.matrixWorld); u.uCam.value.copy(camera.position);
    spots.forEach((l, i) => u.uDir.value[i].copy(l.target.position).sub(l.position).normalize());
    camera.clearViewOffset();
    renderer.setRenderTarget(volRT); if (on.volumetric) vol.render(renderer); else { renderer.setClearColor(0, 1); renderer.clear(); }
    renderer.setRenderTarget(compRT); comp.render(renderer);
    if (on.bloom) { renderer.autoClear = false; bloom.render(renderer, null, compRT, 0, false); renderer.autoClear = true; }
    renderer.setRenderTarget(null); finish.render(renderer);
  }

  const flat = new THREE.MeshLambertMaterial({ color: 0x3a467a });
  function toggle(name, value) {
    on[name] = value;
    if (name === 'highpoly') core.geometry = value ? geoHi : geoLo;
    if (name === 'textures') { for (const [k, m] of Object.entries(maps)) coreMat[k] = value ? m : null; coreMat.emissive.set(value ? 0xffffff : 0x000000); coreMat.needsUpdate = true; }
    if (name === 'pbr') core.material = value ? coreMat : flat;
    if (name === 'instancing') { rings.forEach(r => r.visible = value); city.forEach(m => m.visible = value); }
    if (name === 'hdri') { scene.background = value ? hdri : new THREE.Color(0x05060d); scene.environment = value ? lighting : null; }
    if (name === 'reflection') { mirror.visible = value; ground.material.transparent = value; ground.material.needsUpdate = true; }
    if (name === 'particles') dust.visible = stars.visible = value;
  }
  return { render, toggle, scene, camera, target, renderer, setFree: () => { free = true; }, triangles: () => geoHi.index.count / 3 };
}
