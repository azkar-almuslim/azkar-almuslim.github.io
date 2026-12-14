/* قاعدة بيانات محلية على جهاز المستخدم (IndexedDB) لسجل الإنجاز اليومي
 * سجل لكل يوم: { date:'YYYY-MM-DD', morning:{pct,done,total,at,onTime}, evening:{...}, taps:n } */
(function (root) {
  'use strict';
  const NAME = 'azkar-db', VER = 2, STORE = 'days', SOUNDS = 'sounds';
  let dbp = null, mem = null; // mem: بديل في الذاكرة إن لم تتوفر IndexedDB

  function open() {
    if (dbp) return dbp;
    dbp = new Promise(resolve => {
      try {
        const rq = indexedDB.open(NAME, VER);
        rq.onupgradeneeded = () => {
          const db = rq.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'date' });
          // أصوات أذان يضيفها المستخدم من جهازه: { id, name, blob, size, added }
          if (!db.objectStoreNames.contains(SOUNDS)) db.createObjectStore(SOUNDS, { keyPath: 'id' });
        };
        rq.onsuccess = () => resolve(rq.result);
        rq.onerror = () => { mem = new Map(); resolve(null); };
      } catch (e) { mem = new Map(); resolve(null); }
    });
    // اطلب تخزيناً دائماً حتى لا يحذف المتصفح السجل تلقائياً
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
    return dbp;
  }

  const tx = (db, mode, fn, store) => new Promise((res, rej) => {
    const t = db.transaction(store || STORE, mode), s = t.objectStore(store || STORE);
    let out; const r = fn(s);
    if (r) r.onsuccess = () => { out = r.result; };
    t.oncomplete = () => res(out);
    t.onerror = t.onabort = () => rej(t.error);
  });

  async function get(date) {
    const db = await open();
    if (!db) return mem.get(date) || null;
    return (await tx(db, 'readonly', s => s.get(date))) || null;
  }

  /** دمج تعديل على سجل يوم (ينشئه إن لم يوجد) */
  async function update(date, fn) {
    const db = await open();
    if (!db) { const r = fn(mem.get(date) || { date }); mem.set(date, r); return r; }
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, 'readwrite'), s = t.objectStore(STORE);
      let rec;
      const g = s.get(date);
      g.onsuccess = () => { rec = fn(g.result || { date }); rec.date = date; s.put(rec); };
      t.oncomplete = () => res(rec);
      t.onerror = t.onabort = () => rej(t.error);
    });
  }

  /** كل السجلات بين تاريخين (شامل) */
  async function range(from, to) {
    const db = await open();
    if (!db) return [...mem.values()].filter(r => r.date >= from && r.date <= to).sort((a, b) => a.date < b.date ? -1 : 1);
    return (await tx(db, 'readonly', s => s.getAll(IDBKeyRange.bound(from, to)))) || [];
  }

  async function all() { return range('0000', '9999'); }

  async function importAll(rows) {
    const db = await open();
    rows = (rows || []).filter(r => r && /^\d{4}-\d{2}-\d{2}$/.test(r.date));
    if (!db) { rows.forEach(r => mem.set(r.date, r)); return rows.length; }
    await tx(db, 'readwrite', s => { rows.forEach(r => s.put(r)); });
    return rows.length;
  }

  /* أصوات المستخدم */
  const memS = new Map();
  async function soundPut(rec) { const db = await open(); if (!db) { memS.set(rec.id, rec); return; } await tx(db, 'readwrite', s => s.put(rec), SOUNDS); }
  async function soundGet(id) { const db = await open(); if (!db) return memS.get(id) || null; return (await tx(db, 'readonly', s => s.get(id), SOUNDS)) || null; }
  async function soundDel(id) { const db = await open(); if (!db) { memS.delete(id); return; } await tx(db, 'readwrite', s => s.delete(id), SOUNDS); }
  async function soundList() {
    const db = await open();
    const rows = !db ? [...memS.values()] : ((await tx(db, 'readonly', s => s.getAll(), SOUNDS)) || []);
    return rows.map(({ id, name, size, added }) => ({ id, name, size, added })).sort((a, b) => a.added - b.added);
  }

  root.AzkarDB = { open, get, update, range, all, importAll, soundPut, soundGet, soundDel, soundList };
})(window);
