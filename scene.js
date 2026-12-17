// Orbit — Three.js scene. Each task is an orb; active tasks circle the outer
// rings, finished ones drop into the inner ring. The core glows with progress.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const PALETTE = {
  high: new THREE.Color('#ff7a2f'),
  med: new THREE.Color('#f5c451'),
  low: new THREE.Color('#5cc8ff'),
  done: new THREE.Color('#2dd4bf'),
};
const RINGS = { done: 2.05, inner: 2.75, outer: 3.5 };
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const MAX_ORBS = 90;

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function circlePoints(r, n = 160) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  return pts;
}

export function createScene(canvas, { getAnchor, onHover, onSelect } = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    if (!renderer.getContext()) throw new Error('no context');
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x05080d, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let still = mq.matches;
  mq.addEventListener('change', (e) => { still = e.matches; });

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05080d, 0.028);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const camBase = new THREE.Vector3(0, 2.4, 12);
  camera.position.copy(camBase);

  // Lights
  scene.add(new THREE.AmbientLight(0x8fb4c0, 0.35));
  const keyLight = new THREE.PointLight(0x2dd4bf, 60, 40, 1.6);
  keyLight.position.set(4, 5, 6);
  const rimLight = new THREE.PointLight(0xff7a2f, 45, 40, 1.6);
  rimLight.position.set(-6, -3, -4);
  scene.add(keyLight, rimLight);

  // System root (moved to sit behind the hero's orbit slot)
  const system = new THREE.Group();
  scene.add(system);
  const tilted = new THREE.Group();
  tilted.rotation.set(0.32, 0, -0.16);
  system.add(tilted);

  // Core
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x0e2a2e, emissive: 0x0d9488, emissiveIntensity: 0.15,
    metalness: 0.55, roughness: 0.28, flatShading: true,
  });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), coreMat);
  system.add(core);

  const shellMat = new THREE.LineBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.32 });
  const shell = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.42, 1)), shellMat);
  system.add(shell);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: dotTexture(), color: 0x2dd4bf, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.scale.setScalar(6.5);
  system.add(halo);

  // Orbit rings
  const ringMats = [];
  for (const [r, op] of [[RINGS.done, 0.32], [RINGS.inner, 0.16], [RINGS.outer, 0.12]]) {
    const mat = new THREE.LineBasicMaterial({
      color: r === RINGS.done ? 0x2dd4bf : 0x9fc4cc, transparent: true, opacity: op,
    });
    ringMats.push(mat);
    tilted.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(circlePoints(r)), mat));
  }

  // Stars and dust
  const sprite = dotTexture();
  function cloud(count, rMin, rMax, size, color, opacity, flat = 0) {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = rMin + Math.random() * (rMax - rMin);
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * (flat ? flat : 1);
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({
      size, map: sprite, color, transparent: true, opacity,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
  }
  const stars = cloud(1800, 30, 90, 0.35, 0x9fb7c0, 0.75);
  scene.add(stars);
  const dust = cloud(520, 1.6, 5.2, 0.07, 0x5eead4, 0.55, 0.22);
  tilted.add(dust);

  // Orbs
  const orbGeo = new THREE.SphereGeometry(0.15, 28, 18);
  const hitGeo = new THREE.SphereGeometry(0.42, 8, 6);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const orbs = new Map();
  const hitList = [];
  let orbSeq = 0;

  function makeOrb(id) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.8, roughness: 0.35, metalness: 0.1,
    });
    const mesh = new THREE.Mesh(orbGeo, mat);
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.userData.id = id;
    mesh.add(hit);
    mesh.scale.setScalar(0.001);
    tilted.add(mesh);
    hitList.push(hit);
    const o = {
      id, mesh, mat, hit,
      angle: orbSeq++ * GOLDEN * 2.3 + Math.random() * 0.4,
      r: RINGS.outer + 2.2, tr: RINGS.outer,
      speed: 0.3, phase: Math.random() * Math.PI * 2,
      scale: 0.001, color: new THREE.Color(), targetColor: PALETTE.med,
      removing: false, first: true,
    };
    return o;
  }

  function disposeOrb(o) {
    tilted.remove(o.mesh);
    o.mat.dispose();
    const i = hitList.indexOf(o.hit);
    if (i >= 0) hitList.splice(i, 1);
    orbs.delete(o.id);
  }

  let progress = 0;
  let total = 0;

  function setTasks(tasks) {
    const seen = new Set();
    let ai = 0;
    let done = 0;
    for (const t of tasks.slice(0, MAX_ORBS)) {
      seen.add(t.id);
      let o = orbs.get(t.id);
      if (!o) {
        o = makeOrb(t.id);
        orbs.set(t.id, o);
      }
      o.removing = false;
      o.title = t.title;
      if (t.done) {
        done++;
        o.tr = RINGS.done;
        o.speed = -0.16;
        o.targetColor = PALETTE.done;
      } else {
        o.tr = ai % 2 === 0 ? RINGS.inner : RINGS.outer;
        o.speed = o.tr === RINGS.inner ? 0.36 : 0.24;
        o.targetColor = PALETTE[t.prio] || PALETTE.med;
        ai++;
      }
      if (o.first) { o.color.copy(o.targetColor); o.first = false; }
    }
    for (const o of orbs.values()) if (!seen.has(o.id)) o.removing = true;
    total = tasks.length;
    progress = total ? tasks.filter((t) => t.done).length / total : 0;
  }

  // Bursts
  const bursts = [];
  let kick = 0;
  const tmp = new THREE.Vector3();

  function spawnBurst(origin, n, speedMin, speedMax, size, color, decay, startR = 0) {
    const pos = new Float32Array(n * 3);
    const vel = new Float32Array(n * 3);
    const s = system.scale.x;
    for (let i = 0; i < n; i++) {
      tmp.randomDirection();
      pos[i * 3] = origin.x + tmp.x * startR * s;
      pos[i * 3 + 1] = origin.y + tmp.y * startR * s;
      pos[i * 3 + 2] = origin.z + tmp.z * startR * s;
      tmp.multiplyScalar((speedMin + Math.random() * (speedMax - speedMin)) * s);
      vel[i * 3] = tmp.x; vel[i * 3 + 1] = tmp.y; vel[i * 3 + 2] = tmp.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      size: size * s, map: sprite, color, transparent: true, opacity: 1,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    bursts.push({ pts, vel, life: 1, decay });
  }

  function burst(id) {
    if (still) return;
    const o = orbs.get(id);
    const origin = new THREE.Vector3();
    if (o) o.mesh.getWorldPosition(origin); else system.getWorldPosition(origin);
    spawnBurst(origin, 80, 0.8, 2.6, 0.14, PALETTE.done, 1.1);
    kick = Math.max(kick, 0.7);
  }

  function celebrate() {
    if (still) return;
    const origin = new THREE.Vector3();
    system.getWorldPosition(origin);
    spawnBurst(origin, 150, 2.5, 6, 0.16, PALETTE.done, 0.6, 1.5);
    spawnBurst(origin, 60, 1.5, 4, 0.14, PALETTE.high, 0.7, 1.5);
    kick = 1.2;
  }

  // Interaction
  let highlightId = null;
  let hoverId = null;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointer = { x: 0, y: 0 };

  function pick(e) {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(hitList, false);
    const hit = hits.find((h) => !orbs.get(h.object.userData.id)?.removing);
    return hit ? hit.object.userData.id : null;
  }
  canvas.addEventListener('pointermove', (e) => {
    const id = pick(e);
    if (id !== hoverId) {
      hoverId = id;
      canvas.style.cursor = id ? 'pointer' : '';
    }
    onHover?.(id, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerleave', () => {
    hoverId = null;
    canvas.style.cursor = '';
    onHover?.(null);
  });
  canvas.addEventListener('click', (e) => {
    const id = pick(e);
    if (id) onSelect?.(id);
  });
  window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  // Post-processing
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.8, 0.5, 0.22);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const lookAt = new THREE.Vector3(0, 0, 0);

  function layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.position.copy(camBase);
    camera.lookAt(lookAt);
    camera.updateMatrixWorld();

    const a = getAnchor?.() || { x: w / 2, y: h / 2, size: Math.min(w, h) * 0.7 };
    const p = new THREE.Vector3((a.x / w) * 2 - 1, -(a.y / h) * 2 + 1, 0.5).unproject(camera);
    const dir = p.sub(camera.position).normalize();
    const t = -camera.position.z / dir.z;
    const world = camera.position.clone().addScaledVector(dir, t);
    system.position.copy(world);
    const dist = world.distanceTo(camera.position);
    const worldPerPx = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * dist) / h;
    const s = (a.size * worldPerPx) / (2 * 3.9);
    system.scale.setScalar(THREE.MathUtils.clamp(s, 0.3, 1.5));
  }

  // Loop
  let last = performance.now();
  let elapsed = 0;
  const sTmp = new THREE.Vector3();

  function tick(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const m = still ? 0 : 1;
    const ease = still ? 1 : 1 - Math.pow(0.015, dt);
    elapsed += dt * m;

    core.rotation.y += dt * 0.22 * m;
    core.rotation.x += dt * 0.08 * m;
    shell.rotation.y -= dt * 0.1 * m;
    shell.rotation.z += dt * 0.04 * m;
    dust.rotation.y += dt * 0.05 * m;
    stars.rotation.y += dt * 0.005 * m;

    kick *= Math.pow(0.05, dt);
    const breathe = still ? 0 : Math.sin(elapsed * 1.5) * 0.015;
    core.scale.setScalar(1 + kick * 0.2 + breathe);
    shell.scale.setScalar(1 + kick * 0.1);

    const targetGlow = 0.12 + progress * 0.4;
    coreMat.emissiveIntensity += (targetGlow - coreMat.emissiveIntensity) * ease;
    halo.material.opacity = 0.05 + progress * 0.1 + kick * 0.12;
    shellMat.opacity = 0.22 + progress * 0.25;

    for (const o of [...orbs.values()]) {
      o.angle += dt * o.speed * m;
      o.r += (o.tr - o.r) * ease;
      const focus = o.id === hoverId || o.id === highlightId;
      const target = o.removing ? 0 : focus ? 1.9 : 1;
      o.scale += (target - o.scale) * (still ? 1 : 1 - Math.pow(0.002, dt));
      if (o.removing && o.scale < 0.02) { disposeOrb(o); continue; }
      o.color.lerp(o.targetColor, ease);
      o.mat.color.copy(o.color);
      o.mat.emissive.copy(o.color);
      o.mesh.position.set(
        Math.cos(o.angle) * o.r,
        Math.sin(o.angle * 2 + o.phase) * 0.12,
        Math.sin(o.angle) * o.r,
      );
      o.mesh.scale.setScalar(Math.max(o.scale, 0.001));
    }

    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.life -= dt * b.decay;
      const attr = b.pts.geometry.attributes.position;
      const arr = attr.array;
      const drag = Math.pow(0.25, dt);
      for (let k = 0; k < arr.length; k++) {
        arr[k] += b.vel[k] * dt;
        b.vel[k] *= drag;
      }
      attr.needsUpdate = true;
      b.pts.material.opacity = Math.max(b.life, 0);
      if (b.life <= 0) {
        scene.remove(b.pts);
        b.pts.geometry.dispose();
        b.pts.material.dispose();
        bursts.splice(i, 1);
      }
    }

    sTmp.set(camBase.x + pointer.x * 0.7 * m, camBase.y - pointer.y * 0.45 * m, camBase.z);
    camera.position.lerp(sTmp, 1 - Math.pow(0.08, dt));
    camera.lookAt(lookAt);

    composer.render(dt);
  }

  layout();
  renderer.setAnimationLoop(tick);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) renderer.setAnimationLoop(null);
    else { last = performance.now(); renderer.setAnimationLoop(tick); }
  });
  let rz;
  window.addEventListener('resize', () => {
    clearTimeout(rz);
    rz = setTimeout(layout, 80);
  });

  return {
    setTasks,
    burst,
    celebrate,
    layout,
    highlight(id) { highlightId = id; },
  };
}
