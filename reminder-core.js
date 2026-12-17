// Orbit — shared reminder helpers, loaded by the page (<script>) and the service worker (importScripts).
// Keeps a copy of the unfinished tasks in IndexedDB so the service worker can write the
// notification text itself; the server never sees task titles.
(function (root) {
  const DB = 'orbit';
  const STORE = 'kv';
  const RANK = { high: 0, med: 1, low: 2 };

  function openDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbSet(key, value) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  async function idbGet(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(key);
      req.onsuccess = () => { db.close(); resolve(req.result); };
      req.onerror = () => { db.close(); reject(req.error); };
    });
  }

  function localISO(d) {
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  const more = (n) => (n > 1 ? ` dan ${n - 1} lainnya` : '');

  // tasks: unfinished tasks only, [{ title, due, prio }]
  function compose(tasks, now) {
    const n = tasks.length;
    if (!n) return { title: 'Semua tugas beres', body: 'Tidak ada tugas tersisa. Nikmati harimu.' };
    const today = localISO(now);
    const late = tasks.filter((t) => t.due && t.due < today);
    const dueToday = tasks.filter((t) => t.due === today);
    let body;
    if (late.length) body = `${late.length} lewat tenggat: ${late[0].title}${more(late.length)}`;
    else if (dueToday.length) body = `Tenggat hari ini: ${dueToday[0].title}${more(dueToday.length)}`;
    else {
      const top = [...tasks].sort((a, b) => (RANK[a.prio] ?? 1) - (RANK[b.prio] ?? 1))[0];
      body = `Berikutnya: ${top.title}`;
    }
    return { title: `${n} tugas belum selesai`, body };
  }

  root.OrbitReminder = { idbGet, idbSet, compose, localISO };
})(self);
