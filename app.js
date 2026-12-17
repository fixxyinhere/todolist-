// Orbit — to-do list app logic. The 3D scene loads separately, so the list
// works at once and still works if Three.js cannot load.

const STORE = 'orbit.tasks.v1';
const PRIO_LABEL = { low: 'Rendah', med: 'Sedang', high: 'Tinggi' };
const PRIO_RANK = { high: 0, med: 1, low: 2 };

const ICON = {
  grip: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/></svg>',
  check: '<svg viewBox="0 0 26 26" aria-hidden="true"><circle class="c-ring" cx="13" cy="13" r="11"/><path class="c-mark" d="m8.2 13.4 3.2 3.2 6.4-7"/></svg>',
  pencil: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z"/><path d="m13.5 6.5 4 4"/></svg>',
  trash: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/></svg>',
  cal: '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4.5" width="18" height="16" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/></svg>',
};

const $ = (s, r = document) => r.querySelector(s);
const reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
const motionOK = () => !reduceMq.matches;

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const addDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

function seed() {
  const now = Date.now();
  return [
    { title: 'Rapikan slide presentasi untuk rapat Senin', prio: 'high', due: addDays(1) },
    { title: 'Balas email dari tim desain', prio: 'med', due: todayISO() },
    { title: 'Bayar tagihan internet', prio: 'high', due: addDays(-1) },
    { title: 'Olahraga 30 menit', prio: 'low', due: '' },
    { title: 'Baca dua bab buku', prio: 'low', due: addDays(3), done: true },
    { title: 'Beli kopi dan susu', prio: 'med', due: '', done: true },
  ].map((t, i) => ({ id: uid(), done: false, createdAt: now - i * 1000, ...t }));
}

function load() {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return arr.filter((t) => t && t.id && typeof t.title === 'string');
    }
  } catch { /* corrupted storage: start fresh */ }
  return seed();
}

const state = {
  tasks: load(),
  filter: 'all',
  query: '',
  sort: 'manual',
};

function save() {
  try { localStorage.setItem(STORE, JSON.stringify(state.tasks)); } catch { /* storage full or blocked */ }
}

// ---------- Dates ----------
const fmtShort = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short' });
const fmtLong = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
function dueLabel(iso) {
  if (!iso) return '';
  const today = todayISO();
  if (iso === today) return 'Hari ini';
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
  error: $('#composer-error'),
  search: $('#search'),
  sort: $('#sort'),
  filters: [...document.querySelectorAll('.filter')],
  filterBox: $('.filters'),
  clearDone: $('#clear-done'),
  footLeft: $('#foot-left'),
  toast: $('#toast'),
  toastText: $('#toast-text'),
  toastUndo: $('#toast-undo'),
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
};

$('#today').textContent = fmtLong.format(new Date());

// ---------- 3D scene ----------
const slot = $('.orbit-slot');
let scene = null;
const sceneOptions = {
  getAnchor() {
    const r = slot.getBoundingClientRect();
    const wide = window.innerWidth >= 1024;
    const size = wide ? Math.min(r.width, r.height + 160) : Math.min(r.width, r.height + 60);
    return { x: r.left + r.width / 2, y: r.top + window.scrollY + r.height / 2, size };
  },
  onHover(id, x, y) {
    const t = id && state.tasks.find((k) => k.id === id);
    if (!t) { el.tip.hidden = true; return; }
    el.tip.innerHTML = '';
    el.tip.append(t.title);
    const meta = document.createElement('span');
    meta.className = 'tip-meta';
    meta.textContent = t.done ? 'Selesai · klik untuk membuka' : `Prioritas ${PRIO_LABEL[t.prio].toLowerCase()} · klik untuk membuka`;
    el.tip.append(meta);
    el.tip.hidden = false;
    const maxX = window.innerWidth - el.tip.offsetWidth - 24;
    el.tip.style.left = `${Math.min(x, maxX)}px`;
    el.tip.style.top = `${y}px`;
  },
  onSelect(id) { focusTask(id); },
};

// ---------- Rendering ----------
const nodes = new Map();
let firstRender = true;

function visibleTasks() {
  const q = state.query.trim().toLowerCase();
  let arr = state.tasks.filter((t) => {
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
      <button type="button" class="icon-btn edit">${ICON.pencil}</button>
      <button type="button" class="icon-btn danger delete">${ICON.trash}</button>
    </div>`;
  li.addEventListener('pointerenter', () => scene?.highlight(t.id));
  li.addEventListener('pointerleave', () => scene?.highlight(null));
  return li;
}

function updateItem(li, t) {
  li.dataset.prio = t.prio;
  li.classList.toggle('is-done', t.done);
  const title = li.querySelector('.task-title');
  if (title && title.textContent !== t.title) title.textContent = t.title;
  const check = li.querySelector('.check');
  check.setAttribute('aria-checked', String(t.done));
  check.setAttribute('aria-label', `Selesai: ${t.title}`);
  li.querySelector('.handle').setAttribute('aria-label', `Pindahkan ${t.title}. Gunakan panah atas atau bawah.`);
  li.querySelector('.edit').setAttribute('aria-label', `Ubah ${t.title}`);
  li.querySelector('.delete').setAttribute('aria-label', `Hapus ${t.title}`);

  const meta = li.querySelector('.task-meta');
  const late = isLate(t);
  meta.innerHTML = `<span class="m"><span class="m-dot"></span>${PRIO_LABEL[t.prio]}</span>` +
    (t.due ? `<span class="m ${late ? 'late' : ''}">${ICON.cal}${late ? 'Lewat · ' : ''}${dueLabel(t.due)}</span>` : '');
}

function render({ animate = true } = {}) {
  const list = el.list;
  const vis = visibleTasks();
  const visIds = new Set(vis.map((t) => t.id));
  const doAnim = animate && motionOK();

  // FLIP: first positions
  const first = new Map();
  if (doAnim) for (const [id, li] of nodes) first.set(id, li.getBoundingClientRect().top);

  // leaving items: take them out of flow and fade them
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

  // place items in order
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

  // FLIP: invert + play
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
        { duration: 420, delay: firstRender ? 200 + k * 45 : 0, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' },
      );
    });
  }
  firstRender = false;

  list.classList.toggle('no-drag', state.sort !== 'manual' || !!state.query.trim());

  // empty state
  const isEmpty = vis.length === 0;
  el.empty.hidden = !isEmpty;
  if (isEmpty) {
    if (state.query.trim()) {
      el.emptyTitle.textContent = 'Tidak ada yang cocok';
      el.emptyText.textContent = `Tidak ada tugas berisi “${state.query.trim()}”.`;
    } else if (state.filter === 'done') {
      el.emptyTitle.textContent = 'Belum ada yang selesai';
      el.emptyText.textContent = 'Centang satu tugas dan lihat titiknya pindah ke lintasan dalam.';
    } else if (state.filter === 'active' && state.tasks.length) {
      el.emptyTitle.textContent = 'Semua beres';
      el.emptyText.textContent = 'Tidak ada tugas aktif. Nikmati waktumu.';
    } else {
      el.emptyTitle.textContent = 'Belum ada tugas';
      el.emptyText.textContent = 'Tulis satu hal yang mau kamu selesaikan hari ini.';
    }
  }

  renderStats();
  scene?.setTasks(state.tasks);
}

// number tween for counters
function tweenNumber(node, to, suffix = '') {
  const from = Number(node.dataset.v || 0);
  node.dataset.v = to;
  if (!motionOK() || from === to) { node.textContent = to + suffix; return; }
  const start = performance.now();
  const dur = 600;
  const step = (now) => {
    const p = Math.min((now - start) / dur, 1);
    const e = 1 - Math.pow(1 - p, 3);
    node.textContent = Math.round(from + (to - from) * e) + suffix;
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function renderStats() {
  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.done).length;
  const active = total - done;
  const late = state.tasks.filter(isLate).length;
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

  el.footLeft.textContent = active === 0 ? (total ? 'Tidak ada tugas tersisa' : 'Daftar kosong') : `${active} tugas tersisa`;
  el.clearDone.disabled = done === 0;

  if (!total) el.lede.textContent = 'Tambahkan tugas pertamamu di panel sebelah.';
  else if (!active) el.lede.innerHTML = `<strong>${total} dari ${total}</strong> tugas selesai. Semua titik sudah di lintasan dalam.`;
  else el.lede.innerHTML = `<strong>${done} dari ${total}</strong> tugas selesai. Tinggal ${active} lagi${late ? `, ${late} sudah lewat tenggat` : ''}.`;
}

// ---------- Actions ----------
function findTask(id) { return state.tasks.find((t) => t.id === id); }

function addTask(title, prio, due) {
  const t = { id: uid(), title, prio, due, done: false, createdAt: Date.now() };
  state.tasks.unshift(t);
  if (state.filter === 'done') setFilter('all', false);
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
  // let the check animation play before a filtered list drops the item
  const leaves = (state.filter === 'active' && t.done) || (state.filter === 'done' && !t.done);
  if (leaves || state.sort !== 'manual') setTimeout(() => render(), motionOK() ? 520 : 0);
}

function deleteTask(id) {
  const i = state.tasks.findIndex((t) => t.id === id);
  if (i < 0) return;
  const [t] = state.tasks.splice(i, 1);
  save();
  render();
  showToast(`“${truncate(t.title, 28)}” dihapus`, () => {
    state.tasks.splice(Math.min(i, state.tasks.length), 0, t);
    save();
    render();
  });
}

function clearDone() {
  const removed = state.tasks.map((t, i) => [t, i]).filter(([t]) => t.done);
  if (!removed.length) return;
  state.tasks = state.tasks.filter((t) => !t.done);
  save();
  render();
  showToast(`${removed.length} tugas selesai dihapus`, () => {
    for (const [t, i] of removed) state.tasks.splice(Math.min(i, state.tasks.length), 0, t);
    save();
    render();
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
  const id = li.dataset.id;
  const t = findTask(id);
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
    scene?.setTasks(state.tasks);
    li.querySelector('.edit').focus();
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', () => finish(true));
}

function focusTask(id) {
  const t = findTask(id);
  if (!t) return;
  if ((state.filter === 'active' && t.done) || (state.filter === 'done' && !t.done) || state.query) {
    state.query = '';
    el.search.value = '';
    setFilter('all', false);
    render();
  }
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

const truncate = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// ---------- Toast ----------
let toastTimer;
let undoFn = null;
function showToast(text, undo) {
  clearTimeout(toastTimer);
  el.toastText.textContent = text;
  undoFn = undo || null;
  el.toastUndo.hidden = !undo;
  el.toast.hidden = false;
  el.toast.style.animation = 'none'; void el.toast.offsetWidth; el.toast.style.animation = '';
  toastTimer = setTimeout(hideToast, undo ? 6000 : 3500);
}
function hideToast() { el.toast.hidden = true; undoFn = null; }
el.toastUndo.addEventListener('click', () => { const f = undoFn; hideToast(); f?.(); });
el.toast.addEventListener('pointerenter', () => clearTimeout(toastTimer));
el.toast.addEventListener('pointerleave', () => { toastTimer = setTimeout(hideToast, 2500); });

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
  addTask(title, prio, el.due.value || '');
  el.input.value = '';
  el.due.value = '';
  el.input.focus();
});
el.input.addEventListener('input', () => {
  if (!el.error.hidden) { el.error.hidden = true; el.input.removeAttribute('aria-invalid'); }
});

el.filters.forEach((b) => b.addEventListener('click', () => setFilter(b.dataset.filter)));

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
});
el.list.addEventListener('dblclick', (e) => {
  if (e.target.closest('.task-title')) startEdit(e.target.closest('.task'));
});

// keyboard reorder on the handle
el.list.addEventListener('keydown', (e) => {
  const handle = e.target.closest('.handle');
  if (!handle || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  e.preventDefault();
  const id = handle.closest('.task').dataset.id;
  if (moveTask(id, e.key === 'ArrowUp' ? -1 : 1)) nodes.get(id)?.querySelector('.handle').focus();
});

// pointer drag reorder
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
  // only swap once the pointer crosses the middle of the neighbour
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

// global shortcuts
document.addEventListener('keydown', (e) => {
  const typing = e.target.closest('input, textarea, select, [contenteditable]');
  if (e.key === 'Escape' && !el.toast.hidden) hideToast();
  if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'n' || e.key === 'N') { e.preventDefault(); el.input.focus(); }
  if (e.key === '/') { e.preventDefault(); el.search.focus(); }
});

setFilter('all', false);
render();

import('./scene.js')
  .then(({ createScene }) => {
    scene = createScene($('#scene'), sceneOptions);
    if (!scene) throw new Error('WebGL unavailable');
    scene.setTasks(state.tasks);
    // re-anchor the 3D system when the layout changes
    new ResizeObserver(() => scene.layout()).observe(slot);
  })
  .catch(() => document.body.classList.add('no-webgl'));
