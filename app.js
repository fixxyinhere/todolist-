// Orbit — to-do list app logic. The 3D scene loads separately, so the list
// works at once and still works if Three.js cannot load.

const STORE = 'orbit.tasks.v1';
const FOCUS_STORE = 'orbit.focus.v1';
const THEME_STORE = 'orbit.theme.v1';

const PROJECTS = [
  { id: 'kerja', name: 'Kerja', color: '#4f9dff' },
  { id: 'kuliah', name: 'Kuliah', color: '#ff8fa3' },
  { id: 'pribadi', name: 'Pribadi', color: '#3ddc97' },
];
const PROJECT = Object.fromEntries(PROJECTS.map((p) => [p.id, p]));
const DEFAULT_PROJECT = 'pribadi';

const PRIO_LABEL = { low: 'Rendah', med: 'Sedang', high: 'Tinggi' };
const PRIO_RANK = { high: 0, med: 1, low: 2 };

// Time-of-day themes; the scene and page blend between them by the clock.
const THEMES = [
  { id: 'pagi', name: 'Pagi', hour: 7, bg: '#110c0a', glow: '#ff9a5a', sun: '#ffa168', key: '#ffc78f', rim: '#ff6f61', ambient: '#d9b9a0', stars: '#ffd9c0' },
  { id: 'siang', name: 'Siang', hour: 12.5, bg: '#04101a', glow: '#2dd4bf', sun: '#2dd4bf', key: '#7fe9dc', rim: '#ff7a2f', ambient: '#9cc4cc', stars: '#b5d0d6' },
  { id: 'sore', name: 'Sore', hour: 17.5, bg: '#120a0d', glow: '#ff7a5c', sun: '#ff7a2f', key: '#ffb35c', rim: '#e8577f', ambient: '#c9a0a0', stars: '#ffc9b5' },
  { id: 'malam', name: 'Malam', hour: 21.5, bg: '#03060f', glow: '#5b8cff', sun: '#5b8cff', key: '#7ea6ff', rim: '#2dd4bf', ambient: '#7f95c0', stars: '#d4e2ff' },
];
const THEME_ORDER = ['auto', ...THEMES.map((t) => t.id)];

const ICON = {
  grip: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/></svg>',
  check: '<svg viewBox="0 0 26 26" aria-hidden="true"><circle class="c-ring" cx="13" cy="13" r="11"/><path class="c-mark" d="m8.2 13.4 3.2 3.2 6.4-7"/></svg>',
  timer: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5M19 6l1.5-1.5"/></svg>',
  pencil: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/></svg>',
  trash: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/></svg>',
  more: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor" stroke="none"/></svg>',
  cal: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>',
  orbit: '<svg class="i pj-all" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="4.5" transform="rotate(-20 12 12)"/></svg>',
  pause: '<path d="M9 5v14M15 5v14"/>',
  play: '<path d="M8 5.5v13l10-6.5z"/>',
  redo: '<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5M4 4v4.5h4.5"/>',
};

const $ = (s, r = document) => r.querySelector(s);
const reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
const motionOK = () => !reduceMq.matches;

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const isoDate = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const todayISO = () => isoDate(new Date());
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDate(d); };

function seed() {
  const now = Date.now();
  return [
    { title: 'Rapikan slide presentasi untuk rapat Senin', prio: 'high', due: addDays(1), project: 'kerja' },
    { title: 'Balas email dari tim desain', prio: 'med', due: todayISO(), project: 'kerja' },
    { title: 'Kerjakan laporan praktikum bab 3', prio: 'high', due: addDays(2), project: 'kuliah' },
    { title: 'Baca jurnal untuk tugas kelompok', prio: 'low', due: '', project: 'kuliah' },
    { title: 'Bayar tagihan internet', prio: 'high', due: addDays(-1), project: 'pribadi' },
    { title: 'Olahraga 30 menit', prio: 'low', due: '', project: 'pribadi' },
    { title: 'Kirim catatan kuliah minggu lalu', prio: 'med', due: '', project: 'kuliah', done: true },
    { title: 'Beli kopi dan susu', prio: 'med', due: '', project: 'pribadi', done: true },
  ].map((t, i) => ({ id: uid(), done: false, createdAt: now - i * 1000, ...t }));
}

function load() {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return arr
          .filter((t) => t && t.id && typeof t.title === 'string')
          .map((t) => ({ ...t, project: PROJECT[t.project] ? t.project : DEFAULT_PROJECT }));
      }
    }
  } catch { /* corrupted storage: start fresh */ }
  return seed();
}

const state = {
  tasks: load(),
  filter: 'all',
  project: 'all',
  query: '',
  sort: 'manual',
};

function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state.tasks)); } catch { /* storage full or blocked */ }
  mirrorPending();
}

function remindersOn() {
  try { return reminders.enabled; } catch { return false; } // not initialised yet during boot
}

// Copy unfinished tasks to IndexedDB (read by the service worker for reminder text)
// and show their count on the app icon.
function mirrorPending() {
  const pending = state.tasks.filter((t) => !t.done);
  if (remindersOn()) schedulePushSync();
  window.OrbitReminder?.idbSet('pending', pending.slice(0, 50).map(({ title, due, prio }) => ({ title, due, prio }))).catch(() => {});
  try {
    if (pending.length) navigator.setAppBadge?.(pending.length)?.catch?.(() => {});
    else navigator.clearAppBadge?.()?.catch?.(() => {});
  } catch { /* badging unsupported */ }
}

// ---------- Dates ----------
const fmtShort = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
const fmtLong = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
function dueLabel(iso) {
  if (!iso) return '';
  if (iso === todayISO()) return 'Hari ini';
  if (iso === addDays(1)) return 'Besok';
  if (iso === addDays(-1)) return 'Kemarin';
  const [y, m, d] = iso.split('-').map(Number);
  return fmtShort.format(new Date(y, m - 1, d));
}
const isLate = (t) => !t.done && t.due && t.due < todayISO();

// ---------- Elements ----------
const el = {
  list: $('#list'),
  empty: $('#empty'),
  emptyTitle: $('#empty-title'),
  emptyText: $('#empty-text'),
  form: $('#composer'),
  input: $('#composer-input'),
  due: $('#composer-due'),
  project: $('#composer-project'),
  projectDot: $('#project-dot'),
  error: $('#composer-error'),
  search: $('#search'),
  sort: $('#sort'),
  filters: [...document.querySelectorAll('.filter')],
  filterBox: $('.filters'),
  projects: $('#projects'),
  clearDone: $('#clear-done'),
  footLeft: $('#foot-left'),
  toast: $('#toast'),
  toastText: $('#toast-text'),
  toastAction: $('#toast-action'),
  tip: $('#orb-tip'),
  lede: $('#lede'),
  pct: $('#pct'),
  ring: $('#ring'),
  ringFill: $('#ring-fill'),
  cActive: $('#c-active'),
  cDone: $('#c-done'),
  cLate: $('#c-late'),
  fAll: $('#f-all'),
  fActive: $('#f-active'),
  fDone: $('#f-done'),
  themeBtn: $('#theme-btn'),
  themeName: $('#theme-name'),
  themeColor: $('#theme-color'),
  installBtn: $('#install-btn'),
  focus: $('#focus'),
  focusState: $('#focus-state'),
  focusTask: $('#focus-task'),
  focusTime: $('#focus-time'),
  focusToggle: $('#focus-toggle'),
  focusToggleIcon: $('#focus-toggle-icon'),
  focusToggleText: $('#focus-toggle-text'),
  focusDone: $('#focus-done'),
  focusClose: $('#focus-close'),
  lenBtns: [...document.querySelectorAll('.len-btn')],
};

$('#today').textContent = fmtLong.format(new Date());
const BASE_TITLE = document.title;

// composer project select
for (const p of PROJECTS) el.project.add(new Option(p.name, p.id));
el.project.value = DEFAULT_PROJECT;
const syncProjectDot = () => el.project.parentElement.style.setProperty('--pc', PROJECT[el.project.value].color);
el.project.addEventListener('change', syncProjectDot);
syncProjectDot();

// project switcher
el.projects.innerHTML =
  `<button type="button" class="proj" data-project="all" aria-pressed="true">${ICON.orbit}Semua <span class="mono" data-count></span></button>` +
  PROJECTS.map((p) => `<button type="button" class="proj" data-project="${p.id}" aria-pressed="false" style="--c:${p.color}"><span class="pj-dot"></span>${p.name} <span class="mono" data-count></span></button>`).join('');

// ---------- 3D scene ----------
const slot = $('.orbit-slot');
let scene = null;
const sceneOptions = {
  projects: PROJECTS,
  labelLayer: $('#label-layer'),
  getAnchor() {
    const r = slot.getBoundingClientRect();
    const wide = window.innerWidth >= 1024;
    const size = wide ? Math.min(r.width, r.height + 160) : Math.min(r.width, r.height + 60);
    return { x: r.left + r.width / 2, y: r.top + window.scrollY + r.height / 2, size };
  },
  onHover(hit, x, y) {
    if (!hit) { el.tip.hidden = true; return; }
    let title;
    let meta;
    if (hit.type === 'project') {
      const p = PROJECT[hit.id];
      const all = state.tasks.filter((t) => t.project === hit.id);
      title = `Proyek ${p.name}`;
      meta = state.project === hit.id
        ? `${all.filter((t) => !t.done).length} aktif dari ${all.length} · klik untuk kembali`
        : `${all.filter((t) => !t.done).length} aktif dari ${all.length} · klik untuk terbang ke sana`;
    } else {
      const t = state.tasks.find((k) => k.id === hit.id);
      if (!t) { el.tip.hidden = true; return; }
      title = t.title;
      meta = t.done ? 'Selesai · klik untuk membuka' : `Prioritas ${PRIO_LABEL[t.prio].toLowerCase()} · klik untuk membuka`;
    }
    el.tip.textContent = title;
    const m = document.createElement('span');
    m.className = 'tip-meta';
    m.textContent = meta;
    el.tip.append(m);
    el.tip.hidden = false;
    el.tip.style.left = `${Math.min(x, window.innerWidth - el.tip.offsetWidth - 24)}px`;
    el.tip.style.top = `${y}px`;
  },
  onSelectTask(id) { revealTask(id); },
  onSelectProject(id) { setProject(state.project === id ? 'all' : id); },
};

// ---------- Rendering ----------
const nodes = new Map();
let firstRender = true;

function visibleTasks() {
  const q = state.query.trim().toLowerCase();
  let arr = state.tasks.filter((t) => {
    if (state.project !== 'all' && t.project !== state.project) return false;
    if (state.filter === 'active' && t.done) return false;
    if (state.filter === 'done' && !t.done) return false;
    if (q && !t.title.toLowerCase().includes(q)) return false;
    return true;
  });
  if (state.sort === 'prio') {
    arr = [...arr].sort((a, b) => a.done - b.done || PRIO_RANK[a.prio] - PRIO_RANK[b.prio]);
  } else if (state.sort === 'due') {
    arr = [...arr].sort((a, b) => a.done - b.done || (a.due || '9999').localeCompare(b.due || '9999'));
  }
  return arr;
}

function createItem(t) {
  const li = document.createElement('li');
  li.className = 'task';
  li.dataset.id = t.id;
  li.innerHTML = `
    <button type="button" class="icon-btn handle">${ICON.grip}</button>
    <button type="button" class="icon-btn check" role="checkbox">${ICON.check}</button>
    <div class="task-body">
      <span class="task-title"></span>
      <div class="task-meta"></div>
    </div>
    <div class="task-actions">
      <button type="button" class="icon-btn focus-btn">${ICON.timer}</button>
      <button type="button" class="icon-btn edit">${ICON.pencil}</button>
      <button type="button" class="icon-btn danger delete">${ICON.trash}</button>
      <button type="button" class="icon-btn more-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="task-menu">${ICON.more}</button>
    </div>`;
  li.addEventListener('pointerenter', () => scene?.highlight(t.id));
  li.addEventListener('pointerleave', () => scene?.highlight(null));
  return li;
}

function updateItem(li, t) {
  li.dataset.prio = t.prio;
  li.classList.toggle('is-done', t.done);
  li.classList.toggle('is-focus', focus?.id === t.id);
  const title = li.querySelector('.task-title');
  if (title && title.textContent !== t.title) title.textContent = t.title;
  const check = li.querySelector('.check');
  check.setAttribute('aria-checked', String(t.done));
  check.setAttribute('aria-label', `Selesai: ${t.title}`);
  li.querySelector('.handle').setAttribute('aria-label', `Pindahkan ${t.title}. Gunakan panah atas atau bawah.`);
  li.querySelector('.focus-btn').setAttribute('aria-label', `Mulai fokus: ${t.title}`);
  li.querySelector('.edit').setAttribute('aria-label', `Ubah ${t.title}`);
  li.querySelector('.delete').setAttribute('aria-label', `Hapus ${t.title}`);
  li.querySelector('.more-btn').setAttribute('aria-label', `Aksi untuk ${t.title}`);

  const late = isLate(t);
  const p = PROJECT[t.project];
  li.querySelector('.task-meta').innerHTML =
    `<span class="m"><span class="m-dot"></span>${PRIO_LABEL[t.prio]}</span>` +
    (state.project === 'all' ? `<span class="m proj-tag" style="--pc:${p.color}">${p.name}</span>` : '') +
    (t.due ? `<span class="m ${late ? 'late' : ''}">${ICON.cal}${late ? 'Lewat · ' : ''}${dueLabel(t.due)}</span>` : '');
}

function render({ animate = true } = {}) {
  const list = el.list;
  const vis = visibleTasks();
  const visIds = new Set(vis.map((t) => t.id));
  const doAnim = animate && motionOK();

  const first = new Map();
  if (doAnim) for (const [id, li] of nodes) first.set(id, li.getBoundingClientRect().top);

  const listRect = list.getBoundingClientRect();
  for (const [id, li] of nodes) {
    if (visIds.has(id)) continue;
    nodes.delete(id);
    if (!doAnim) { li.remove(); continue; }
    const r = li.getBoundingClientRect();
    li.classList.add('leaving');
    li.style.top = `${r.top - listRect.top + list.scrollTop}px`;
    li.style.height = `${r.height}px`;
    li.animate(
      [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateX(28px) scale(.97)' }],
      { duration: 220, easing: 'cubic-bezier(.4,0,1,1)' },
    ).onfinish = () => li.remove();
  }

  const entering = [];
  vis.forEach((t, i) => {
    let li = nodes.get(t.id);
    if (!li) {
      li = createItem(t);
      nodes.set(t.id, li);
      entering.push(li);
    }
    updateItem(li, t);
    const at = list.children[i];
    if (at !== li) list.insertBefore(li, at || null);
  });

  if (doAnim) {
    for (const [id, top] of first) {
      const li = nodes.get(id);
      if (!li) continue;
      const dy = top - li.getBoundingClientRect().top;
      if (Math.abs(dy) > 1 && !li.classList.contains('dragging')) {
        li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }],
          { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    }
    entering.forEach((li, k) => {
      li.animate(
        [{ opacity: 0, transform: 'translateY(12px) scale(.98)' }, { opacity: 1, transform: 'none' }],
        { duration: 420, delay: firstRender ? 200 + k * 45 : Math.min(k, 8) * 30, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' },
      );
    });
  }
  firstRender = false;

  list.classList.toggle('no-drag', state.sort !== 'manual' || !!state.query.trim());

  const isEmpty = vis.length === 0;
  el.empty.hidden = !isEmpty;
  if (isEmpty) {
    const pName = state.project !== 'all' ? PROJECT[state.project].name : '';
    if (state.query.trim()) {
      el.emptyTitle.textContent = 'Tidak ada yang cocok';
      el.emptyText.textContent = `Tidak ada tugas berisi “${state.query.trim()}”.`;
    } else if (state.filter === 'done') {
      el.emptyTitle.textContent = 'Belum ada yang selesai';
      el.emptyText.textContent = 'Centang satu tugas dan lihat bulannya pindah ke lintasan dalam.';
    } else if (state.filter === 'active' && vis.length === 0 && state.tasks.length) {
      el.emptyTitle.textContent = 'Semua beres';
      el.emptyText.textContent = pName ? `Tidak ada tugas aktif di ${pName}.` : 'Tidak ada tugas aktif. Nikmati waktumu.';
    } else if (pName) {
      el.emptyTitle.textContent = `Planet ${pName} masih sepi`;
      el.emptyText.textContent = 'Tugas yang kamu tambahkan di sini jadi bulan yang mengorbit planet ini.';
    } else {
      el.emptyTitle.textContent = 'Belum ada tugas';
      el.emptyText.textContent = 'Tulis satu hal yang mau kamu selesaikan hari ini.';
    }
  }

  renderStats();
  scene?.setTasks(state.tasks);
}

function tweenNumber(node, to, suffix = '') {
  const from = Number(node.dataset.v || 0);
  node.dataset.v = to;
  if (!motionOK() || from === to) { node.textContent = to + suffix; return; }
  const start = performance.now();
  const step = (now) => {
    const p = Math.min((now - start) / 600, 1);
    const e = 1 - Math.pow(1 - p, 3);
    node.textContent = Math.round(from + (to - from) * e) + suffix;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderStats() {
  const scope = state.project === 'all' ? state.tasks : state.tasks.filter((t) => t.project === state.project);
  const total = scope.length;
  const done = scope.filter((t) => t.done).length;
  const active = total - done;
  const late = scope.filter(isLate).length;
  const pct = total ? Math.round((done / total) * 100) : 0;

  tweenNumber(el.pct, pct, '%');
  tweenNumber(el.cActive, active);
  tweenNumber(el.cDone, done);
  tweenNumber(el.cLate, late);
  el.cLate.classList.toggle('is-late', late > 0);
  el.ring.setAttribute('aria-label', `Progres ${pct} persen`);
  el.ringFill.style.strokeDashoffset = String(213.63 * (1 - pct / 100));

  el.fAll.textContent = total;
  el.fActive.textContent = active;
  el.fDone.textContent = done;

  for (const b of el.projects.querySelectorAll('.proj')) {
    const pid = b.dataset.project;
    const n = state.tasks.filter((t) => !t.done && (pid === 'all' || t.project === pid)).length;
    b.querySelector('[data-count]').textContent = n;
  }

  el.footLeft.textContent = active === 0 ? (total ? 'Tidak ada tugas tersisa' : 'Daftar kosong') : `${active} tugas tersisa`;
  el.clearDone.disabled = done === 0;

  const where = state.project === 'all' ? '' : ` di ${PROJECT[state.project].name}`;
  if (!total) el.lede.textContent = where ? `Belum ada tugas${where}.` : 'Tambahkan tugas pertamamu di panel sebelah.';
  else if (!active) el.lede.innerHTML = `<strong>${total} dari ${total}</strong> tugas${where} selesai. Semua bulan sudah di lintasan dalam.`;
  else el.lede.innerHTML = `<strong>${done} dari ${total}</strong> tugas${where} selesai. Tinggal ${active} lagi${late ? `, ${late} sudah lewat tenggat` : ''}.`;
}

// ---------- Actions ----------
const findTask = (id) => state.tasks.find((t) => t.id === id);
const truncate = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

function addTask(title, prio, due, project) {
  state.tasks.unshift({ id: uid(), title, prio, due, project, done: false, createdAt: Date.now() });
  if (state.filter === 'done') setFilter('all', false);
  if (state.project !== 'all' && state.project !== project) setProject(project, false);
  save();
  render();
  el.list.scrollTo({ top: 0, behavior: motionOK() ? 'smooth' : 'auto' });
}

function toggleTask(id) {
  const t = findTask(id);
  if (!t) return;
  t.done = !t.done;
  t.doneAt = t.done ? Date.now() : undefined;
  save();
  const li = nodes.get(id);
  if (li) {
    updateItem(li, t);
    if (t.done) {
      const c = li.querySelector('.check');
      c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
    }
  }
  scene?.setTasks(state.tasks);
  renderStats();
  if (t.done) {
    scene?.burst(id);
    if (state.tasks.every((k) => k.done)) {
      setTimeout(() => scene?.celebrate(), 250);
      showToast('Semua tugas selesai. Orbitmu bersih.');
    }
  }
  const leaves = (state.filter === 'active' && t.done) || (state.filter === 'done' && !t.done);
  if (leaves || state.sort !== 'manual') setTimeout(() => render(), motionOK() ? 520 : 0);
}

function deleteTask(id) {
  const i = state.tasks.findIndex((t) => t.id === id);
  if (i < 0) return;
  const [t] = state.tasks.splice(i, 1);
  if (focus?.id === id) stopFocus();
  save();
  render();
  showToast(`“${truncate(t.title, 28)}” dihapus`, {
    label: 'Urungkan',
    action: () => {
      state.tasks.splice(Math.min(i, state.tasks.length), 0, t);
      save();
      render();
    },
  });
}

function clearDone() {
  const removed = state.tasks.map((t, i) => [t, i]).filter(([t]) => t.done && (state.project === 'all' || t.project === state.project));
  if (!removed.length) return;
  const ids = new Set(removed.map(([t]) => t.id));
  state.tasks = state.tasks.filter((t) => !ids.has(t.id));
  if (focus && ids.has(focus.id)) stopFocus();
  save();
  render();
  showToast(`${removed.length} tugas selesai dihapus`, {
    label: 'Urungkan',
    action: () => {
      for (const [t, i] of removed) state.tasks.splice(Math.min(i, state.tasks.length), 0, t);
      save();
      render();
    },
  });
}

function moveTask(id, dir) {
  const vis = visibleTasks();
  const vi = vis.findIndex((t) => t.id === id);
  const target = vis[vi + dir];
  if (!target) return false;
  const from = state.tasks.findIndex((t) => t.id === id);
  const [t] = state.tasks.splice(from, 1);
  let to = state.tasks.findIndex((k) => k.id === target.id);
  if (dir > 0) to += 1;
  state.tasks.splice(to, 0, t);
  save();
  render();
  return true;
}

function startEdit(li) {
  if (li.querySelector('.edit-input')) return;
  const t = findTask(li.dataset.id);
  const title = li.querySelector('.task-title');
  const input = document.createElement('input');
  input.className = 'edit-input';
  input.value = t.title;
  input.maxLength = 140;
  input.setAttribute('aria-label', 'Ubah nama tugas');
  title.replaceWith(input);
  input.focus();
  input.select();
  let finished = false;
  const finish = (commit) => {
    if (finished) return;
    finished = true;
    const v = input.value.trim();
    if (commit && v && v !== t.title) { t.title = v; save(); }
    const span = document.createElement('span');
    span.className = 'task-title';
    span.textContent = t.title;
    input.replaceWith(span);
    updateItem(li, t);
    if (focus?.id === t.id) el.focusTask.textContent = t.title;
    li.querySelector('.edit').focus();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); }
  });
  input.addEventListener('blur', () => finish(true));
}

function revealTask(id) {
  const t = findTask(id);
  if (!t) return;
  let changed = false;
  if ((state.filter === 'active' && t.done) || (state.filter === 'done' && !t.done)) { setFilter('all', false); changed = true; }
  if (state.query) { state.query = ''; el.search.value = ''; changed = true; }
  if (state.project !== 'all' && state.project !== t.project) { setProject(t.project, false); changed = true; }
  if (changed) render();
  const li = nodes.get(id);
  if (!li) return;
  li.scrollIntoView({ behavior: motionOK() ? 'smooth' : 'auto', block: 'center' });
  li.classList.remove('flash'); void li.offsetWidth; li.classList.add('flash');
  li.querySelector('.check').focus({ preventScroll: true });
}

function setFilter(f, doRender = true) {
  state.filter = f;
  el.filters.forEach((b, i) => {
    const on = b.dataset.filter === f;
    b.setAttribute('aria-pressed', String(on));
    if (on) el.filterBox.style.setProperty('--i', i);
  });
  if (doRender) render();
}

function setProject(pid, doRender = true) {
  state.project = pid;
  for (const b of el.projects.querySelectorAll('.proj')) b.setAttribute('aria-pressed', String(b.dataset.project === pid));
  if (pid !== 'all') { el.project.value = pid; syncProjectDot(); }
  scene?.viewProject(pid === 'all' ? null : pid);
  el.tip.hidden = true;
  if (doRender) render();
}

// ---------- Toast ----------
let toastTimer;
let toastFn = null;
function showToast(text, { label, action, duration } = {}) {
  clearTimeout(toastTimer);
  el.toastText.textContent = text;
  toastFn = action || null;
  el.toastAction.hidden = !action;
  if (label) el.toastAction.textContent = label;
  el.toast.hidden = false;
  el.toast.style.animation = 'none'; void el.toast.offsetWidth; el.toast.style.animation = '';
  toastTimer = setTimeout(hideToast, duration || (action ? 6000 : 3500));
}
function hideToast() { el.toast.hidden = true; toastFn = null; }
el.toastAction.addEventListener('click', () => { const f = toastFn; hideToast(); f?.(); });
el.toast.addEventListener('pointerenter', () => clearTimeout(toastTimer));
el.toast.addEventListener('pointerleave', () => { toastTimer = setTimeout(hideToast, 2500); });

// ---------- Focus mode (Pomodoro) ----------
let focus = null; // { id, duration, remaining, endAt, paused, finished }
let focusTimer = null;
let audioCtx = null;

const fmtClock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

function saveFocus() {
  try {
    if (focus) localStorage.setItem(FOCUS_STORE, JSON.stringify(focus));
    else localStorage.removeItem(FOCUS_STORE);
  } catch { /* ignore */ }
}

function remainingMs() {
  if (!focus) return 0;
  if (focus.finished) return 0;
  return focus.paused ? focus.remaining : focus.endAt - Date.now();
}

function startFocus(id, minutes) {
  const t = findTask(id);
  if (!t) return;
  const duration = (minutes || (focus?.duration ? focus.duration / 60000 : 25)) * 60000;
  focus = { id, duration, remaining: duration, endAt: Date.now() + duration, paused: false, finished: false };
  saveFocus();
  // unlock audio and ask for notifications while we have a user gesture
  try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume?.(); } catch { /* no audio */ }
  if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  enterFocusUI();
}

function enterFocusUI() {
  const t = findTask(focus.id);
  document.body.classList.add('is-focus');
  el.focus.hidden = false;
  el.focusTask.textContent = t.title;
  el.lenBtns.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.min) * 60000 === focus.duration)));
  scene?.setFocus(focus.id);
  for (const [id, li] of nodes) li.classList.toggle('is-focus', id === focus.id);
  clearInterval(focusTimer);
  focusTimer = setInterval(focusTick, 250);
  focusTick();
}

function stopFocus() {
  focus = null;
  saveFocus();
  clearInterval(focusTimer);
  document.body.classList.remove('is-focus');
  el.focus.hidden = true;
  el.focus.classList.remove('is-paused', 'is-finished');
  document.title = BASE_TITLE;
  scene?.setFocus(null);
  for (const li of nodes.values()) li.classList.remove('is-focus');
}

function setToggle(kind) {
  const map = { pause: ['Jeda', ICON.pause], play: ['Lanjut', ICON.play], redo: ['Ulangi sesi', ICON.redo] };
  el.focusToggleText.textContent = map[kind][0];
  el.focusToggleIcon.innerHTML = map[kind][1];
}

function focusTick() {
  if (!focus) return;
  const left = remainingMs();
  if (!focus.finished && !focus.paused && left <= 0) { completeFocus(); return; }
  const prog = focus.finished ? 1 : 1 - left / focus.duration;
  el.focusTime.textContent = fmtClock(left);
  el.focus.classList.toggle('is-paused', focus.paused || focus.finished);
  el.focusState.textContent = focus.finished ? 'Sesi selesai' : focus.paused ? 'Dijeda' : 'Mode fokus';
  setToggle(focus.finished ? 'redo' : focus.paused ? 'play' : 'pause');
  document.title = focus.finished ? `Selesai · ${BASE_TITLE}` : `${fmtClock(left)} · Fokus — Orbit`;
  scene?.setFocusProgress(prog);
}

function chime() {
  if (!audioCtx) return;
  try {
    const now = audioCtx.currentTime;
    [[660, 0], [880, 0.18], [1320, 0.36]].forEach(([f, at]) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0, now + at);
      g.gain.linearRampToValueAtTime(0.18, now + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + at + 0.9);
      o.connect(g).connect(audioCtx.destination);
      o.start(now + at);
      o.stop(now + at + 1);
    });
  } catch { /* ignore */ }
}

async function notify(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'orbit-focus' });
    else new Notification(title, { body, icon: 'icons/icon-192.png' });
  } catch { /* ignore */ }
}

function completeFocus({ quiet = false } = {}) {
  const t = findTask(focus.id);
  focus.finished = true;
  focus.paused = false;
  saveFocus();
  focusTick();
  if (quiet || !t) return;
  scene?.focusComplete(focus.id);
  chime();
  if (document.hidden) notify('Sesi fokus selesai', t.title);
  if (!t.done) {
    showToast(`Sesi fokus selesai: “${truncate(t.title, 24)}”`, { label: 'Tandai selesai', action: () => markFocusDone(), duration: 9000 });
  } else {
    showToast('Sesi fokus selesai.');
  }
}

function markFocusDone() {
  if (!focus) return;
  const id = focus.id;
  const t = findTask(id);
  if (t && !t.done) toggleTask(id);
  setTimeout(stopFocus, motionOK() ? 1100 : 0);
}

el.focusToggle.addEventListener('click', () => {
  if (!focus) return;
  if (focus.finished) { startFocus(focus.id, focus.duration / 60000); return; }
  if (focus.paused) {
    focus.endAt = Date.now() + focus.remaining;
    focus.paused = false;
  } else {
    focus.remaining = focus.endAt - Date.now();
    focus.paused = true;
  }
  saveFocus();
  focusTick();
});
el.focusDone.addEventListener('click', markFocusDone);
el.focusClose.addEventListener('click', stopFocus);
el.lenBtns.forEach((b) => b.addEventListener('click', () => {
  if (focus) startFocus(focus.id, Number(b.dataset.min));
}));

// ---------- Time-of-day theme ----------
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mixHex = (a, b, t) => { const A = hexToRgb(a); const B = hexToRgb(b); return rgbToHex(A.map((v, i) => v + (B[i] - v) * t)); };
const smooth = (t) => t * t * (3 - 2 * t);

function themeAt(hour) {
  for (let i = 0; i < THEMES.length; i++) {
    const a = THEMES[i];
    const b = THEMES[(i + 1) % THEMES.length];
    const start = a.hour;
    let end = b.hour;
    let h = hour;
    if (end <= start) { end += 24; if (h < start) h += 24; }
    if (h >= start && h < end) {
      // hold each look for the first half of the span, then blend into the next
      const t = smooth(Math.min(Math.max(((h - start) / (end - start) - 0.5) / 0.5, 0), 1));
      const out = { name: t < 0.5 ? a.name : b.name };
      for (const k of ['bg', 'glow', 'sun', 'key', 'rim', 'ambient', 'stars']) out[k] = mixHex(a[k], b[k], t);
      return out;
    }
  }
  return THEMES[1];
}

let themeMode = (() => { try { return localStorage.getItem(THEME_STORE) || 'auto'; } catch { return 'auto'; } })();
if (!THEME_ORDER.includes(themeMode)) themeMode = 'auto';

function applyTheme() {
  const now = new Date();
  const t = themeMode === 'auto' ? themeAt(now.getHours() + now.getMinutes() / 60) : THEMES.find((k) => k.id === themeMode);
  const root = document.documentElement.style;
  root.setProperty('--bg', t.bg);
  root.setProperty('--glow', t.glow);
  el.themeColor.setAttribute('content', t.bg);
  el.themeName.textContent = themeMode === 'auto' ? `Otomatis · ${t.name}` : t.name;
  el.themeBtn.setAttribute('aria-label', `Tema waktu: ${el.themeName.textContent}. Klik untuk mengganti.`);
  scene?.setTheme(t);
}
el.themeBtn.addEventListener('click', () => {
  themeMode = THEME_ORDER[(THEME_ORDER.indexOf(themeMode) + 1) % THEME_ORDER.length];
  try { localStorage.setItem(THEME_STORE, themeMode); } catch { /* ignore */ }
  applyTheme();
});
applyTheme();
setInterval(applyTheme, 60000);

// ---------- Events ----------
el.form.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = el.input.value.trim();
  if (!title) {
    el.error.textContent = 'Tulis dulu nama tugasnya.';
    el.error.hidden = false;
    el.input.setAttribute('aria-invalid', 'true');
    if (motionOK()) el.input.animate(
      [{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }],
      { duration: 320 },
    );
    el.input.focus();
    return;
  }
  const prio = el.form.querySelector('input[name="prio"]:checked')?.value || 'med';
  addTask(title, prio, el.due.value || '', el.project.value);
  el.input.value = '';
  el.due.value = '';
  el.input.focus();
});
el.input.addEventListener('input', () => {
  if (!el.error.hidden) { el.error.hidden = true; el.input.removeAttribute('aria-invalid'); }
});

el.filters.forEach((b) => b.addEventListener('click', () => setFilter(b.dataset.filter)));
el.projects.addEventListener('click', (e) => {
  const b = e.target.closest('.proj');
  if (b) setProject(b.dataset.project);
});

let searchTimer;
el.search.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => { state.query = el.search.value; render(); }, 120);
});
el.sort.addEventListener('change', () => { state.sort = el.sort.value; render(); });
el.clearDone.addEventListener('click', clearDone);

el.list.addEventListener('click', (e) => {
  const li = e.target.closest('.task');
  if (!li || li.classList.contains('leaving')) return;
  const id = li.dataset.id;
  if (e.target.closest('.check')) toggleTask(id);
  else if (e.target.closest('.delete')) deleteTask(id);
  else if (e.target.closest('.edit')) startEdit(li);
  else if (e.target.closest('.focus-btn')) startFocus(id);
  else if (e.target.closest('.more-btn')) toggleMenu(li, e.target.closest('.more-btn'));
});

// ---------- Task menu (⋯ on phones) ----------
const menu = $('#task-menu');
const menuItems = [...menu.querySelectorAll('[role="menuitem"]')];
let menuFor = null; // { id, btn }

function openMenu(li, btn) {
  menuFor = { id: li.dataset.id, btn };
  const t = findTask(menuFor.id);
  menu.setAttribute('aria-label', `Aksi untuk ${t.title}`);
  btn.setAttribute('aria-expanded', 'true');
  menu.hidden = false;
  const r = btn.getBoundingClientRect();
  const mh = menu.offsetHeight;
  const mw = menu.offsetWidth;
  const below = r.bottom + 6 + mh <= window.innerHeight - 8;
  menu.style.top = `${below ? r.bottom + 6 : Math.max(8, r.top - mh - 6)}px`;
  menu.style.left = `${Math.max(8, Math.min(r.right - mw, window.innerWidth - mw - 8))}px`;
  menu.dataset.side = below ? 'down' : 'up';
  menuItems[0].focus({ preventScroll: true });
}

function closeMenu({ restoreFocus = true } = {}) {
  if (!menuFor) return;
  const { btn } = menuFor;
  menuFor = null;
  menu.hidden = true;
  btn.setAttribute('aria-expanded', 'false');
  if (restoreFocus && btn.isConnected) btn.focus({ preventScroll: true });
}

function toggleMenu(li, btn) {
  if (menuFor && menuFor.btn === btn) closeMenu();
  else { closeMenu({ restoreFocus: false }); openMenu(li, btn); }
}

menu.addEventListener('click', (e) => {
  const item = e.target.closest('[role="menuitem"]');
  if (!item || !menuFor) return;
  const { id } = menuFor;
  closeMenu({ restoreFocus: item.dataset.act !== 'edit' });
  const li = nodes.get(id);
  if (item.dataset.act === 'focus') startFocus(id);
  else if (item.dataset.act === 'edit' && li) startEdit(li);
  else if (item.dataset.act === 'delete') deleteTask(id);
});
menu.addEventListener('keydown', (e) => {
  const i = menuItems.indexOf(document.activeElement);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const n = menuItems.length;
    menuItems[(i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n].focus();
  } else if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault();
    menuItems[e.key === 'Home' ? 0 : menuItems.length - 1].focus();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    e.stopPropagation();
    closeMenu();
  } else if (e.key === 'Tab') {
    closeMenu({ restoreFocus: false });
  }
});
document.addEventListener('pointerdown', (e) => {
  if (menuFor && !menu.contains(e.target) && !e.target.closest('.more-btn')) closeMenu({ restoreFocus: false });
});
window.addEventListener('resize', () => closeMenu({ restoreFocus: false }));
window.addEventListener('scroll', () => closeMenu({ restoreFocus: false }), { passive: true, capture: true });
el.list.addEventListener('dblclick', (e) => {
  if (e.target.closest('.task-title')) startEdit(e.target.closest('.task'));
});

el.list.addEventListener('keydown', (e) => {
  const handle = e.target.closest('.handle');
  if (!handle || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const id = handle.closest('.task').dataset.id;
  if (moveTask(id, e.key === 'ArrowUp' ? -1 : 1)) nodes.get(id)?.querySelector('.handle').focus();
});

let drag = null;
el.list.addEventListener('pointerdown', (e) => {
  const handle = e.target.closest('.handle');
  if (!handle || e.button !== 0) return;
  e.preventDefault();
  const li = handle.closest('.task');
  drag = { id: li.dataset.id, li, pointer: e.pointerId };
  handle.setPointerCapture(e.pointerId);
  li.classList.add('dragging');
});
el.list.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.pointer) return;
  const over = [...el.list.querySelectorAll('.task:not(.leaving)')].find((n) => {
    const r = n.getBoundingClientRect();
    return e.clientY >= r.top && e.clientY <= r.bottom;
  });
  if (!over || over === drag.li) return;
  const r = over.getBoundingClientRect();
  const overIdx = [...el.list.children].indexOf(over);
  const myIdx = [...el.list.children].indexOf(drag.li);
  if ((overIdx > myIdx && e.clientY > r.top + r.height / 2) || (overIdx < myIdx && e.clientY < r.top + r.height / 2)) {
    moveTask(drag.id, overIdx > myIdx ? 1 : -1);
  }
});
const endDrag = () => {
  if (!drag) return;
  drag.li.classList.remove('dragging');
  drag = null;
};
el.list.addEventListener('pointerup', endDrag);
el.list.addEventListener('pointercancel', endDrag);

document.addEventListener('keydown', (e) => {
  const typing = e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]');
  if (e.key === 'Escape') {
    if (!el.toast.hidden) { hideToast(); return; }
    if (!typing && !focus && state.project !== 'all') { setProject('all'); return; }
  }
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); el.input.focus(); }
  if (e.key === '/') { e.preventDefault(); el.search.focus(); }
});

// ---------- PWA ----------
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}
const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  el.installBtn.hidden = false;
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  el.installBtn.hidden = true;
  showToast('Orbit terpasang. Buka dari layar utama.');
});
if (isIOS && !standalone) el.installBtn.hidden = false;
el.installBtn.addEventListener('click', async () => {
  if (installPrompt) {
    installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice.catch(() => ({}));
    if (outcome === 'accepted') el.installBtn.hidden = true;
    installPrompt = null;
  } else if (isIOS) {
    showToast('Di Safari: ketuk tombol Bagikan, lalu pilih “Tambah ke Layar Utama”.', { duration: 8000 });
  }
});

// ---------- Reminders ----------
// Push server (Supabase Edge Functions). The VAPID public key is meant to be public.
const PUSH = {
  url: 'https://eofeafpnkjnudvmzpkns.supabase.co/functions/v1', // e.g. https://abcdefghijkl.supabase.co/functions/v1 — empty means "not connected yet"
  subscribeFn: 'smooth-processor', // the deployed orbit-subscribe function (the dashboard gave it this name)
  vapidPublic: 'BP8gpflpPSpRDqUdTqP94hmCzimzMza0AyG7Xc7hoRBtCaDWCSlxdZyLIvYiXAEad7v4snPj9mIthS6NIEk7en4',
};
const REMINDER_STORE = 'orbit.reminders.v1';
const DAYS = [ // Monday first, as in an Indonesian calendar; value = Date.getDay()
  { v: 1, s: 'Sen', l: 'Senin' }, { v: 2, s: 'Sel', l: 'Selasa' }, { v: 3, s: 'Rab', l: 'Rabu' },
  { v: 4, s: 'Kam', l: 'Kamis' }, { v: 5, s: 'Jum', l: 'Jumat' }, { v: 6, s: 'Sab', l: 'Sabtu' }, { v: 0, s: 'Min', l: 'Minggu' },
];
const MAX_TIMES = 6;
const rem = {
  btn: $('#reminder-btn'),
  dot: $('#reminder-dot'),
  dialog: $('#reminder-dialog'),
  enabled: $('#rem-enabled'),
  next: $('#rem-next'),
  times: $('#rem-times'),
  timeInput: $('#rem-time-input'),
  timeAdd: $('#rem-time-add'),
  timeError: $('#rem-time-error'),
  days: $('#rem-days'),
  skip: $('#rem-skip'),
  status: $('#rem-status'),
  test: $('#rem-test'),
};

function loadReminders() {
  const base = { enabled: false, times: ['08:00', '20:00'], days: [0, 1, 2, 3, 4, 5, 6], skipWhenDone: true };
  try {
    const saved = JSON.parse(localStorage.getItem(REMINDER_STORE) || 'null');
    if (saved && Array.isArray(saved.times) && Array.isArray(saved.days)) return { ...base, ...saved };
  } catch { /* ignore */ }
  return base;
}
const reminders = loadReminders();

function saveReminders() {
  rem.timeError.hidden = true;
  reminders.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  reminders.updatedAt = Date.now();
  try { localStorage.setItem(REMINDER_STORE, JSON.stringify(reminders)); } catch { /* ignore */ }
  renderReminders();
  schedulePushSync(400);
}

// ----- push subscription sync -----
let pushState = { kind: 'idle', detail: '' };
let pushTimer = null;

function setPushState(kind, detail = '') {
  pushState = { kind, detail };
  if (rem.dialog.open) renderReminders();
}

function schedulePushSync(delay = 2500) {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(pushSync, delay);
}

const b64uToBytes = (s) => {
  const bin = atob((s + '='.repeat((4 - (s.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

async function getPushSubscription(reg, create) {
  let sub = await reg.pushManager.getSubscription();
  if (sub || !create) return sub;
  const opts = { userVisibleOnly: true, applicationServerKey: b64uToBytes(PUSH.vapidPublic) };
  try {
    sub = await reg.pushManager.subscribe(opts);
  } catch (err) {
    // a subscription made with another key blocks a new one: drop it and retry once
    const old = await reg.pushManager.getSubscription();
    if (!old) throw err;
    await old.unsubscribe();
    sub = await reg.pushManager.subscribe(opts);
  }
  return sub;
}

async function pushSync() {
  if (!PUSH.url) return setPushState('no-server');
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return setPushState('unsupported');
  if (Notification.permission !== 'granted') return setPushState(reminders.enabled ? 'no-permission' : 'idle');
  try {
    if (reminders.enabled) setPushState('syncing');
    const reg = await navigator.serviceWorker.ready;
    const sub = await Promise.race([
      getPushSubscription(reg, reminders.enabled),
      new Promise((_, reject) => setTimeout(() => reject(new Error('layanan push tidak menjawab')), 20000)),
    ]);
    if (!sub) return setPushState('idle');
    const res = await fetch(`${PUSH.url}/${PUSH.subscribeFn}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        subscription: sub.toJSON(),
        settings: {
          enabled: reminders.enabled,
          times: reminders.times,
          days: reminders.days,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          skipWhenDone: reminders.skipWhenDone,
        },
        pending: state.tasks.filter((t) => !t.done).length,
      }),
    });
    if (!res.ok) throw new Error(`server menjawab ${res.status}`);
    setPushState(reminders.enabled ? 'connected' : 'idle');
  } catch (err) {
    setPushState('error', err?.message || String(err));
  }
}

const fmtTime = (hhmm) => hhmm.replace(':', '.');

function nextReminder(now = new Date()) {
  if (!reminders.times.length || !reminders.days.length) return null;
  const times = [...reminders.times].sort();
  for (let d = 0; d <= 7; d++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + d);
    if (!reminders.days.includes(day.getDay())) continue;
    for (const t of times) {
      const [h, m] = t.split(':').map(Number);
      const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m);
      if (at > now) {
        const label = d === 0 ? 'Hari ini' : d === 1 ? 'Besok' : DAYS.find((x) => x.v === at.getDay()).l;
        return `${label}, ${fmtTime(t)}`;
      }
    }
  }
  return null;
}

function notifySupport() {
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    return isIOS && !standalone
      ? { cls: 'warn', text: 'Di iPhone, pasang Orbit ke layar utama dulu, lalu buka dari ikonnya. Notifikasi hanya bisa muncul dari aplikasi di layar utama (iOS 16.4 ke atas).' }
      : { cls: 'bad', text: 'Browser ini tidak mendukung notifikasi.' };
  }
  if (Notification.permission === 'granted') return { cls: 'ok', text: 'Notifikasi diizinkan di perangkat ini.' };
  if (Notification.permission === 'denied') return { cls: 'bad', text: 'Notifikasi diblokir. Izinkan lewat pengaturan situs di browser, lalu buka lagi pengaturan ini.' };
  return { cls: '', text: 'Izin notifikasi belum diberikan. Ketuk “Coba notifikasi” untuk mengizinkan.' };
}

function renderReminders() {
  rem.enabled.checked = reminders.enabled;
  rem.dialog.classList.toggle('is-off', !reminders.enabled);
  rem.dot.hidden = !reminders.enabled;
  rem.btn.setAttribute('aria-label', `Pengingat: ${reminders.enabled ? 'aktif' : 'mati'}`);

  const nxt = nextReminder();
  rem.next.classList.toggle('is-on', reminders.enabled && !!nxt);
  rem.next.textContent = !reminders.enabled ? 'Mati'
    : !reminders.times.length ? 'Tambahkan minimal satu jam'
    : !reminders.days.length ? 'Pilih minimal satu hari'
    : `Berikutnya: ${nxt}`;

  rem.times.innerHTML = '';
  for (const t of [...reminders.times].sort()) {
    const li = document.createElement('li');
    li.className = 'time-chip';
    li.innerHTML = `<span>${fmtTime(t)}</span><button type="button" class="icon-btn" data-time="${t}" aria-label="Hapus jam ${fmtTime(t)}"><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
    rem.times.append(li);
  }
  rem.timeAdd.disabled = reminders.times.length >= MAX_TIMES;

  for (const b of rem.days.querySelectorAll('.day-btn')) {
    b.setAttribute('aria-pressed', String(reminders.days.includes(Number(b.dataset.day))));
  }
  rem.skip.checked = reminders.skipWhenDone;

  const sup = notifySupport();
  rem.status.innerHTML = '';
  const p1 = document.createElement('p');
  p1.className = sup.cls;
  p1.textContent = sup.text;
  rem.status.append(p1);
  const server = {
    'no-server': ['warn', 'Server pengingat belum tersambung. Pengaturanmu sudah tersimpan dan akan dipakai begitu server siap.'],
    unsupported: ['bad', 'Perangkat ini tidak mendukung notifikasi push.'],
    'no-permission': ['warn', 'Izinkan notifikasi supaya pengingat bisa dikirim ke perangkat ini.'],
    syncing: ['', 'Menyambungkan ke server pengingat…'],
    connected: ['ok', 'Tersambung. Pengingat dikirim sesuai jadwal, juga saat Orbit tertutup.'],
    error: ['bad', `Gagal tersambung ke server pengingat (${pushState.detail}). Coba lagi nanti.`],
  }[pushState.kind];
  if (server && (reminders.enabled || pushState.kind === 'no-server')) {
    const p2 = document.createElement('p');
    p2.className = server[0];
    p2.textContent = server[1];
    rem.status.append(p2);
  }
}

rem.days.innerHTML = DAYS.map((d) => `<button type="button" class="day-btn" data-day="${d.v}" aria-label="${d.l}">${d.s}</button>`).join('');

async function askPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try { return await Notification.requestPermission(); } catch { return 'default'; }
}

rem.btn.addEventListener('click', () => {
  renderReminders();
  rem.dialog.showModal();
});
rem.enabled.addEventListener('change', async () => {
  reminders.enabled = rem.enabled.checked;
  saveReminders();
  if (reminders.enabled) { await askPermission(); renderReminders(); schedulePushSync(0); }
});
rem.days.addEventListener('click', (e) => {
  const b = e.target.closest('.day-btn');
  if (!b) return;
  const d = Number(b.dataset.day);
  reminders.days = reminders.days.includes(d) ? reminders.days.filter((x) => x !== d) : [...reminders.days, d];
  saveReminders();
});
rem.times.addEventListener('click', (e) => {
  const b = e.target.closest('[data-time]');
  if (!b) return;
  reminders.times = reminders.times.filter((t) => t !== b.dataset.time);
  saveReminders();
  rem.timeInput.focus();
});
function addTime() {
  const v = rem.timeInput.value;
  const err = (msg) => { rem.timeError.textContent = msg; rem.timeError.hidden = !msg; };
  if (!/^\d{2}:\d{2}$/.test(v)) return err('Pilih jam terlebih dahulu.');
  if (reminders.times.includes(v)) return err(`Jam ${fmtTime(v)} sudah ada.`);
  if (reminders.times.length >= MAX_TIMES) return err(`Maksimal ${MAX_TIMES} jam pengingat.`);
  err('');
  reminders.times = [...reminders.times, v].sort();
  saveReminders();
}
rem.timeAdd.addEventListener('click', addTime);
rem.timeInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); addTime(); }
});
rem.timeInput.addEventListener('input', () => { rem.timeError.hidden = true; });
rem.skip.addEventListener('change', () => { reminders.skipWhenDone = rem.skip.checked; saveReminders(); });
rem.test.addEventListener('click', async () => {
  const perm = await askPermission();
  renderReminders();
  if (perm === 'granted') schedulePushSync(0);
  if (perm !== 'granted') {
    if (perm === 'unsupported' && isIOS && !standalone) showToast('Pasang Orbit ke layar utama dulu untuk mencoba notifikasi.', { duration: 6000 });
    return;
  }
  const msg = window.OrbitReminder.compose(state.tasks.filter((t) => !t.done), new Date());
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(msg.title, { body: msg.body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'orbit-reminder', data: { url: './' } });
  } catch {
    new Notification(msg.title, { body: msg.body, icon: 'icons/icon-192.png' });
  }
});
setInterval(() => { if (rem.dialog.open) renderReminders(); }, 30000);
renderReminders();
// refresh the server copy on every launch (keeps the pending count current)
if (reminders.enabled) schedulePushSync(3000);
else if (!PUSH.url) setPushState('no-server');

// ---------- Boot ----------
setFilter('all', false);
render();
mirrorPending();

// restore a running focus session
try {
  const saved = JSON.parse(localStorage.getItem(FOCUS_STORE) || 'null');
  if (saved && findTask(saved.id)) {
    focus = saved;
    enterFocusUI();
    if (!focus.finished && !focus.paused && focus.endAt <= Date.now()) completeFocus({ quiet: true });
  } else if (saved) {
    localStorage.removeItem(FOCUS_STORE);
  }
} catch { /* ignore */ }

if (new URLSearchParams(location.search).get('new') === '1') setTimeout(() => el.input.focus(), 300);

import('./scene.js')
  .then(({ createScene }) => {
    scene = createScene($('#scene'), sceneOptions);
    if (!scene) throw new Error('WebGL unavailable');
    scene.setTasks(state.tasks);
    applyTheme();
    if (state.project !== 'all') scene.viewProject(state.project);
    if (focus) { scene.setFocus(focus.id); focusTick(); }
    new ResizeObserver(() => scene.layout()).observe(slot);
  })
  .catch(() => document.body.classList.add('no-webgl'));
