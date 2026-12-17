// Orbit — Three.js scene.
// A sun at the centre, one planet per project, one moon per task.
// The camera flies between the overview, a planet and a single moon (focus mode).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const PRIO = {
  high: new THREE.Color('#ff7a2f'),
  med: new THREE.Color('#f5c451'),
  low: new THREE.Color('#5cc8ff'),
};
const DONE = new THREE.Color('#2dd4bf');
const PLANET_ORBITS = [2.9, 4.6, 6.3, 8.0];
const MOON = { done: 0.6, inner: 0.82, outer: 1.04 };
// world radius that must fit the hero's orbit slot in each view
const VIEW_R = { overview: 7.4, project: 1.45, focus: 0.95 };
const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const MAX_MOONS = 120;
const RING_SEGMENTS = 160;
const RING_RADIAL = 8;

class CircleCurve extends THREE.Curve {
  getPoint(t, target = new THREE.Vector3()) {
    const a = Math.PI / 2 - t * Math.PI * 2; // starts at 12 o'clock, runs clockwise
    return target.set(Math.cos(a), Math.sin(a), 0);
  }
}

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

function circleLine(r, material, n = 180) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), material);
}

export function createScene(canvas, {
  getAnchor, projects = [], labelLayer, onHover, onSelectTask, onSelectProject,
} = {}) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    if (!renderer.getContext()) throw new Error('no context');
  } catch {
    return null;
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let still = mq.matches;
  mq.addEventListener('change', (e) => { still = e.matches; });

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05080d, 0.02);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 1200);
  const sprite = dotTexture();

  // ---------- Theme (lerped every frame) ----------
  const theme = {
    bg: new THREE.Color('#05080d'), sun: new THREE.Color('#2dd4bf'), key: new THREE.Color('#2dd4bf'),
    rim: new THREE.Color('#ff7a2f'), ambient: new THREE.Color('#8fb4c0'), stars: new THREE.Color('#9fb7c0'),
  };
  const themeGoal = Object.fromEntries(Object.entries(theme).map(([k, v]) => [k, v.clone()]));
  renderer.setClearColor(theme.bg, 1);

  // ---------- Lights ----------
  const ambient = new THREE.AmbientLight(theme.ambient, 0.4);
  const sunLight = new THREE.PointLight(theme.sun, 2.2, 0, 0);
  const keyLight = new THREE.PointLight(theme.key, 0.9, 0, 0);
  keyLight.position.set(6, 9, 12);
  const rimLight = new THREE.PointLight(theme.rim, 0.8, 0, 0);
  rimLight.position.set(-9, -4, -8);
  scene.add(ambient, sunLight, keyLight, rimLight);

  const system = new THREE.Group();
  scene.add(system);
  const tilted = new THREE.Group();
  tilted.rotation.set(0.34, 0, -0.12);
  system.add(tilted);

  // ---------- Sun ----------
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x0e2a2e, emissive: theme.sun, emissiveIntensity: 0.2,
    metalness: 0.55, roughness: 0.28, flatShading: true,
  });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), coreMat);
  system.add(core);
  const shellMat = new THREE.LineBasicMaterial({ color: theme.sun, transparent: true, opacity: 0.3 });
  const shell = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.42, 1)), shellMat);
  system.add(shell);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: sprite, color: theme.sun, transparent: true, opacity: 0.1,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  halo.scale.setScalar(6.5);
  system.add(halo);

  // ---------- Stars and dust ----------
  function cloud(count, rMin, rMax, size, color, opacity, flat = 1) {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = rMin + Math.random() * (rMax - rMin);
      const th = Math.random() * Math.PI * 2;
      const ph = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph) * flat;
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return new THREE.Points(geo, new THREE.PointsMaterial({
      size, map: sprite, color, transparent: true, opacity,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false,
    }));
  }
  const stars = cloud(2200, 160, 420, 1.1, theme.stars, 0.8);
  scene.add(stars);
  const dust = cloud(800, 1.8, 8, 0.06, 0x5eead4, 0.5, 0.2);
  tilted.add(dust);

  // ---------- Planets ----------
  const orbitMats = [];
  const planetGeo = new THREE.IcosahedronGeometry(0.34, 3);
  const planetHitGeo = new THREE.SphereGeometry(0.62, 10, 8);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const planets = new Map();
  const hitList = [];

  projects.forEach((p, i) => {
    const R = PLANET_ORBITS[i] ?? PLANET_ORBITS[PLANET_ORBITS.length - 1] + (i - PLANET_ORBITS.length + 1);
    const orbitMat = new THREE.LineBasicMaterial({ color: 0x9fc4cc, transparent: true, opacity: 0.13 });
    orbitMats.push(orbitMat);
    tilted.add(circleLine(R, orbitMat, 220));

    const color = new THREE.Color(p.color);
    const group = new THREE.Group();
    tilted.add(group);
    const mat = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.14, roughness: 0.55, metalness: 0.15, flatShading: true,
    });
    const mesh = new THREE.Mesh(planetGeo, mat);
    group.add(mesh);
    const atmo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sprite, color, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    atmo.scale.setScalar(1.6);
    group.add(atmo);
    const hit = new THREE.Mesh(planetHitGeo, hitMat);
    hit.userData = { type: 'project', id: p.id };
    group.add(hit);
    hitList.push(hit);

    const moonPlane = new THREE.Group();
    moonPlane.rotation.set(0.25 * (i - 1), 0, 0.18 * (i % 2 ? 1 : -1));
    group.add(moonPlane);
    const moonOrbitMat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.16 });
    moonPlane.add(circleLine(MOON.inner, moonOrbitMat, 90), circleLine(MOON.outer, moonOrbitMat, 90));
    const doneOrbitMat = new THREE.LineBasicMaterial({ color: DONE, transparent: true, opacity: 0.22 });
    moonPlane.add(circleLine(MOON.done, doneOrbitMat, 90));

    let label = null;
    if (labelLayer) {
      label = document.createElement('button');
      label.type = 'button';
      label.className = 'planet-label';
      label.tabIndex = -1;
      label.setAttribute('aria-hidden', 'true');
      label.style.setProperty('--c', p.color);
      label.innerHTML = `<span class="pl-dot"></span><span class="pl-name"></span><span class="pl-count"></span>`;
      label.querySelector('.pl-name').textContent = p.name;
      label.addEventListener('click', () => onSelectProject?.(p.id));
      labelLayer.append(label);
    }

    planets.set(p.id, {
      id: p.id, name: p.name, color, group, mesh, mat, atmo, moonPlane, label,
      moonOrbitMat, doneOrbitMat, R,
      angle: 0.7 + i * 2.25, speed: 0.06 - i * 0.012,
    });
  });
  const firstPlanet = planets.values().next().value;

  // ---------- Moons ----------
  const moonGeo = new THREE.SphereGeometry(0.1, 24, 16);
  const moonHitGeo = new THREE.SphereGeometry(0.24, 8, 6);
  const moons = new Map();
  let moonSeq = 0;

  function makeMoon(id, planet) {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 1.8, roughness: 0.35, metalness: 0.1,
    });
    const mesh = new THREE.Mesh(moonGeo, mat);
    const hit = new THREE.Mesh(moonHitGeo, hitMat);
    hit.userData = { type: 'task', id };
    mesh.add(hit);
    mesh.scale.setScalar(0.001);
    planet.moonPlane.add(mesh);
    hitList.push(hit);
    return {
      id, planet, mesh, mat, hit,
      angle: moonSeq++ * GOLDEN * 2.3 + Math.random() * 0.4,
      r: MOON.outer + 0.8, tr: MOON.outer, speed: 0.4, phase: Math.random() * Math.PI * 2,
      scale: 0.001, color: new THREE.Color(), targetColor: PRIO.med, removing: false, first: true,
    };
  }

  function disposeMoon(o) {
    o.planet.moonPlane.remove(o.mesh);
    o.mat.dispose();
    const i = hitList.indexOf(o.hit);
    if (i >= 0) hitList.splice(i, 1);
    moons.delete(o.id);
  }

  let progress = 0;

  function setTasks(tasks) {
    const seen = new Set();
    const lane = new Map();
    const counts = new Map();
    for (const t of tasks.slice(0, MAX_MOONS)) {
      const planet = planets.get(t.project) || firstPlanet;
      if (!planet) break;
      seen.add(t.id);
      let o = moons.get(t.id);
      if (o && o.planet !== planet) { disposeMoon(o); o = null; }
      if (!o) { o = makeMoon(t.id, planet); moons.set(t.id, o); }
      o.removing = false;
      const c = counts.get(planet.id) || { active: 0, total: 0 };
      c.total++;
      if (t.done) {
        o.tr = MOON.done;
        o.speed = -0.22;
        o.targetColor = DONE;
      } else {
        const k = lane.get(planet.id) || 0;
        lane.set(planet.id, k + 1);
        o.tr = k % 2 === 0 ? MOON.inner : MOON.outer;
        o.speed = o.tr === MOON.inner ? 0.5 : 0.36;
        o.targetColor = PRIO[t.prio] || PRIO.med;
        c.active++;
      }
      counts.set(planet.id, c);
      if (o.first) { o.color.copy(o.targetColor); o.first = false; }
    }
    for (const o of moons.values()) if (!seen.has(o.id)) o.removing = true;
    for (const pl of planets.values()) {
      if (!pl.label) continue;
      const c = counts.get(pl.id) || { active: 0, total: 0 };
      pl.label.querySelector('.pl-count').textContent = c.total ? `${c.active}/${c.total}` : '0';
    }
    progress = tasks.length ? tasks.filter((t) => t.done).length / tasks.length : 0;
  }

  // ---------- Bursts ----------
  const bursts = [];
  let kick = 0;
  const tmp = new THREE.Vector3();

  function spawnBurst(origin, n, speedMin, speedMax, size, color, decay, startR = 0) {
    const pos = new Float32Array(n * 3);
    const vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      tmp.randomDirection();
      pos[i * 3] = origin.x + tmp.x * startR;
      pos[i * 3 + 1] = origin.y + tmp.y * startR;
      pos[i * 3 + 2] = origin.z + tmp.z * startR;
      tmp.multiplyScalar(speedMin + Math.random() * (speedMax - speedMin));
      vel[i * 3] = tmp.x; vel[i * 3 + 1] = tmp.y; vel[i * 3 + 2] = tmp.z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({
      size, map: sprite, color, transparent: true, opacity: 1,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    scene.add(pts);
    bursts.push({ pts, vel, life: 1, decay });
  }

  function moonPos(id, out) {
    const o = moons.get(id);
    if (o) o.mesh.getWorldPosition(out); else out.set(0, 0, 0);
    return out;
  }

  // ---------- Focus ring ----------
  const ringCurve = new CircleCurve();
  const focusGroup = new THREE.Group();
  focusGroup.visible = false;
  scene.add(focusGroup);
  const track = new THREE.Mesh(
    new THREE.TubeGeometry(ringCurve, RING_SEGMENTS, 0.035, RING_RADIAL, false),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, depthWrite: false }),
  );
  const fillMat = new THREE.MeshBasicMaterial({ color: DONE, toneMapped: false });
  const fill = new THREE.Mesh(new THREE.TubeGeometry(ringCurve, RING_SEGMENTS, 0.05, RING_RADIAL, false), fillMat);
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#eafffb'), toneMapped: false }),
  );
  focusGroup.add(track, fill, head);
  let focusId = null;
  let focusProgress = 0;
  let focusScale = 0;

  // ---------- Views ----------
  let viewProject = null;
  const look = new THREE.Vector3();
  const lookGoal = new THREE.Vector3();
  let dist = 30;
  let view = { w: 1, h: 1, size: 400 };
  const tanHalf = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const distFor = (R) => (R * view.h) / (view.size * tanHalf());

  function goals() {
    if (focusId && moons.has(focusId) && !moons.get(focusId).removing) {
      moonPos(focusId, lookGoal);
      return distFor(VIEW_R.focus);
    }
    if (viewProject && planets.has(viewProject)) {
      planets.get(viewProject).group.getWorldPosition(lookGoal);
      return distFor(VIEW_R.project);
    }
    lookGoal.set(0, 0, 0);
    return distFor(VIEW_R.overview);
  }

  // ---------- Interaction ----------
  let highlightId = null;
  let hover = null;
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointer = { x: 0, y: 0 };

  function pick(e) {
    ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    for (const h of ray.intersectObjects(hitList, false)) {
      const d = h.object.userData;
      if (d.type === 'task') {
        const o = moons.get(d.id);
        if (!o || o.removing) continue;
        if (focusId && d.id !== focusId) continue;
      }
      if (d.type === 'project' && focusId) continue;
      return d;
    }
    return null;
  }
  canvas.addEventListener('pointermove', (e) => {
    hover = pick(e);
    canvas.style.cursor = hover ? 'pointer' : '';
    onHover?.(hover, e.clientX, e.clientY);
  });
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    canvas.style.cursor = '';
    onHover?.(null);
  });
  canvas.addEventListener('click', (e) => {
    const d = pick(e);
    if (!d) return;
    if (d.type === 'project') onSelectProject?.(d.id);
    else onSelectTask?.(d.id);
  });
  window.addEventListener('pointermove', (e) => {
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
  }, { passive: true });

  // ---------- Post-processing ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.8, 0.5, 0.22);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  let firstLayout = true;
  function layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    camera.aspect = w / h;
    // put the point the camera looks at over the hero's orbit slot
    const a = getAnchor?.() || { x: w / 2, y: h / 2, size: Math.min(w, h) * 0.7 };
    camera.setViewOffset(w, h, w / 2 - a.x, h / 2 - a.y, w, h);
    camera.updateProjectionMatrix();
    view = { w, h, size: Math.max(a.size, 160) };
    scene.fog.density = 0.45 / distFor(VIEW_R.overview);
    if (firstLayout) { dist = goals() * 1.6; firstLayout = false; }
  }

  // ---------- Loop ----------
  let last = performance.now();
  let elapsed = 0;
  let dim = 1;
  const dir = new THREE.Vector3();
  const v = new THREE.Vector3();

  function tick(now) {
    const dt = Math.min(Math.max((now - last) / 1000, 0), 0.05); // rAF time can precede `last`
    last = now;
    const m = still ? 0 : 1;
    const ease = still ? 1 : 1 - Math.pow(0.015, dt);
    const fly = still ? 1 : 1 - Math.pow(0.035, dt);
    elapsed += dt * m;

    // theme
    const tk = still ? 1 : 1 - Math.pow(0.25, dt);
    for (const key of Object.keys(theme)) theme[key].lerp(themeGoal[key], tk);
    renderer.setClearColor(theme.bg, 1);
    scene.fog.color.copy(theme.bg);
    coreMat.emissive.copy(theme.sun);
    shellMat.color.copy(theme.sun);
    halo.material.color.copy(theme.sun);
    sunLight.color.copy(theme.sun);
    keyLight.color.copy(theme.key);
    rimLight.color.copy(theme.rim);
    ambient.color.copy(theme.ambient);
    stars.material.color.copy(theme.stars);

    // focus dimming
    dim += ((focusId ? 0.16 : 1) - dim) * ease;

    // sun
    core.rotation.y += dt * 0.22 * m;
    core.rotation.x += dt * 0.08 * m;
    shell.rotation.y -= dt * 0.1 * m;
    shell.rotation.z += dt * 0.04 * m;
    dust.rotation.y += dt * 0.04 * m;
    stars.rotation.y += dt * 0.003 * m;
    kick *= Math.pow(0.05, dt);
    const breathe = still ? 0 : Math.sin(elapsed * 1.5) * 0.015;
    core.scale.setScalar(1 + kick * 0.2 + breathe);
    shell.scale.setScalar(1 + kick * 0.1);
    const glowGoal = (0.12 + progress * 0.4) * (0.4 + 0.6 * dim);
    coreMat.emissiveIntensity += (glowGoal - coreMat.emissiveIntensity) * ease;
    halo.material.opacity = (0.05 + progress * 0.1 + kick * 0.12) * dim;
    shellMat.opacity = (0.2 + progress * 0.25) * (0.3 + 0.7 * dim);
    dust.material.opacity = 0.5 * dim;
    for (const om of orbitMats) om.opacity = 0.13 * dim;

    // planets
    const focusPlanet = focusId ? moons.get(focusId)?.planet : null;
    for (const pl of planets.values()) {
      const slow = pl.id === viewProject || pl === focusPlanet ? 0.35 : 1;
      pl.angle += dt * pl.speed * slow * m;
      pl.group.position.set(Math.cos(pl.angle) * pl.R, 0, Math.sin(pl.angle) * pl.R);
      pl.mesh.rotation.y += dt * 0.3 * m;
      const own = pl === focusPlanet ? 0.55 : dim;
      pl.mat.emissiveIntensity = 0.14 * (0.4 + 0.6 * own);
      pl.atmo.material.opacity = 0.32 * own;
      pl.moonOrbitMat.opacity = 0.16 * own;
      pl.doneOrbitMat.opacity = 0.22 * own;
    }

    // moons
    for (const o of [...moons.values()]) {
      const isFocus = o.id === focusId;
      o.angle += dt * o.speed * (isFocus ? 0.12 : 1) * m;
      o.r += (o.tr - o.r) * ease;
      const big = (hover?.type === 'task' && hover.id === o.id) || o.id === highlightId || isFocus;
      const target = o.removing ? 0 : isFocus ? 1.35 : big ? 1.8 : 1;
      o.scale += (target - o.scale) * (still ? 1 : 1 - Math.pow(0.002, dt));
      if (o.removing && o.scale < 0.02) {
        if (isFocus) focusId = null;
        disposeMoon(o);
        continue;
      }
      o.color.lerp(o.targetColor, ease);
      o.mat.color.copy(o.color);
      o.mat.emissive.copy(o.color);
      o.mat.emissiveIntensity = isFocus ? 1.3 : focusId ? 0.25 : 1.8;
      o.mesh.position.set(Math.cos(o.angle) * o.r, Math.sin(o.angle * 2 + o.phase) * 0.06, Math.sin(o.angle) * o.r);
      o.mesh.scale.setScalar(Math.max(o.scale, 0.001));
    }

    // bursts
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

    // camera flight
    system.updateMatrixWorld(true);
    const distGoal = goals();
    look.lerp(lookGoal, fly);
    dist = Math.exp(Math.log(dist) + (Math.log(distGoal) - Math.log(dist)) * fly);
    dir.set(pointer.x * 0.12 * m, 0.3 - pointer.y * 0.08 * m, 1).normalize();
    camera.position.copy(look).addScaledVector(dir, dist);
    camera.lookAt(look);
    camera.updateMatrixWorld();

    // focus ring follows the focused moon and faces the camera
    const ringOn = focusId && moons.has(focusId);
    focusScale += ((ringOn ? 0.36 : 0) - focusScale) * (still ? 1 : 1 - Math.pow(0.01, dt));
    focusGroup.visible = focusScale > 0.005;
    if (focusGroup.visible) {
      if (ringOn) moonPos(focusId, focusGroup.position);
      focusGroup.quaternion.copy(camera.quaternion);
      focusGroup.scale.setScalar(focusScale);
      const segs = Math.round(focusProgress * RING_SEGMENTS);
      fill.geometry.setDrawRange(0, segs * RING_RADIAL * 6);
      ringCurve.getPoint(focusProgress, head.position);
      head.visible = focusProgress > 0.002;
    }

    // planet labels
    for (const pl of planets.values()) {
      if (!pl.label) continue;
      pl.group.getWorldPosition(v);
      const d = v.distanceTo(camera.position);
      v.project(camera);
      const hidden = v.z > 1 || !!focusId;
      pl.label.classList.toggle('is-hidden', hidden);
      pl.label.classList.toggle('is-current', pl.id === viewProject);
      if (hidden) continue;
      const x = ((v.x + 1) / 2) * view.w;
      const y = ((1 - v.y) / 2) * view.h;
      const pxPerWorld = view.h / (2 * tanHalf() * d);
      pl.label.style.transform = `translate(${x.toFixed(1)}px, ${(y + 0.42 * pxPerWorld + 8).toFixed(1)}px) translateX(-50%)`;
    }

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
    layout,
    highlight(id) { highlightId = id; },
    viewProject(id) { viewProject = id && planets.has(id) ? id : null; },
    setFocus(id) { focusId = id; if (!id) focusProgress = 0; },
    setFocusProgress(p) { focusProgress = THREE.MathUtils.clamp(p, 0, 1); },
    setTheme(t) {
      for (const key of Object.keys(themeGoal)) if (t[key]) themeGoal[key].set(t[key]);
    },
    burst(id) {
      if (still) return;
      spawnBurst(moonPos(id, new THREE.Vector3()), 70, 0.6, 2, 0.1, DONE, 1.1);
      kick = Math.max(kick, 0.6);
    },
    focusComplete(id) {
      if (still) return;
      const p = moonPos(id, new THREE.Vector3());
      spawnBurst(p, 160, 0.8, 2.6, 0.08, DONE, 0.55, 0.15);
      spawnBurst(p, 70, 0.5, 1.8, 0.07, PRIO.high, 0.65, 0.15);
      kick = 1;
    },
    celebrate() {
      if (still) return;
      const o = new THREE.Vector3();
      spawnBurst(o, 150, 2.5, 6, 0.16, DONE, 0.6, 1.5);
      spawnBurst(o, 60, 1.5, 4, 0.14, PRIO.high, 0.7, 1.5);
      kick = 1.2;
    },
  };
}
