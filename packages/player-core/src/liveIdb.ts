/**
 * r076 (retours du propriétaire du 16/12) : IndexedDB en mémoire pour la page vivante, vide à chaque visite.
 * Avant : indexedDB valait undefined et une application qui y garde sa session (Firebase, par exemple) s'arrêtait
 * sur une exception, page blanche. Elle trouve maintenant une base vide : elle se croit déconnectée et va vers sa
 * page de connexion, ce que le lecteur détecte pour montrer la copie fixe (liveHealth.ts).
 * Jamais de session restituée : rien de la capture n'y est écrit (identifiants du compte de l'auteur).
 * Code écrit tel quel dans la page (fonction qui rend l'objet indexedDB) : aucune dépendance.
 * Couvert : open (montée de version), magasins et index simples, put/add/get/getAll/getAllKeys/count/delete/clear,
 * curseurs, transactions (complete), deleteDatabase, databases, cmp. Les requêtes par intervalle utilisent
 * l'IDBKeyRange natif.
 */
export const LIVE_IDB = `function () {
  var dbs = {};
  function later(f) { setTimeout(f, 0); }
  function fire(t, type, extra) {
    var ev = new Event(type);
    if (extra) Object.keys(extra).forEach(function (k) { try { Object.defineProperty(ev, k, { value: extra[k] }); } catch (e) {} });
    var h = t['on' + type];
    if (typeof h === 'function') h.call(t, ev);
    t.dispatchEvent(ev);
  }
  function list(keys) { var l = keys.slice(); return { length: l.length, contains: function (n) { return l.indexOf(n) >= 0; }, item: function (i) { return l[i] == null ? null : l[i]; } }; }
  function clone(v) { try { return structuredClone(v); } catch (e) { return v; } }
  function pathOf(v, p) { if (!p) return undefined; var x = v; String(p).split('.').forEach(function (k) { x = x == null ? undefined : x[k]; }); return x; }
  function sk(k) { return JSON.stringify(k); }
  function match(q, key) {
    if (q == null) return true;
    if (typeof IDBKeyRange !== 'undefined' && q instanceof IDBKeyRange) { try { return q.includes(key); } catch (e) { return false; } }
    return sk(q) === sk(key);
  }
  class Req extends EventTarget {
    constructor(src, tx) { super(); this.result = undefined; this.error = null; this.readyState = 'pending'; this.source = src || null; this.transaction = tx || null; }
  }
  class Tx extends EventTarget {
    constructor(db, names, mode) { super(); this.db = db; this.mode = mode || 'readonly'; this.error = null; this._n = 0; this._done = false; this._names = names; var t = this; later(function () { t._check(); }); }
    get objectStoreNames() { return list(this._names); }
    objectStore(n) { var s = this.db._d.stores[n]; if (!s) throw new DOMException('Magasin introuvable', 'NotFoundError'); return new Store(s, this); }
    _req(src, fn) {
      var t = this, r = new Req(src, t);
      t._n++;
      later(function () {
        try { r.result = fn(); r.readyState = 'done'; fire(r, 'success'); }
        catch (e) { r.error = e; r.readyState = 'done'; fire(r, 'error'); }
        t._n--; t._check();
      });
      return r;
    }
    _check() { var t = this; if (t._n || t._done) return; later(function () { if (t._n || t._done) return; t._done = true; fire(t, 'complete'); }); }
    abort() { this._done = true; fire(this, 'abort'); }
    commit() {}
  }
  function rows(s, q) { return Object.keys(s.data).map(function (k) { return s.data[k]; }).filter(function (r) { return match(q, r.key); }).sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; }); }
  function cursorReq(tx, src, items, keysOnly) {
    var i = 0, r;
    function cur() {
      if (i >= items.length) return null;
      var it = items[i];
      return {
        key: it.key, primaryKey: it.key, value: keysOnly ? undefined : clone(it.value), direction: 'next', source: src,
        continue: function () { i++; step(); },
        advance: function (n) { i += n || 1; step(); },
        update: function (v) { return src.put(v, src.keyPath ? undefined : it.key); },
        delete: function () { return src.delete(it.key); }
      };
    }
    function step() { tx._n++; later(function () { r.result = cur(); fire(r, 'success'); tx._n--; tx._check(); }); }
    r = tx._req(src, function () { return cur(); });
    return r;
  }
  class Index {
    constructor(store, name, path, unique) { this.objectStore = store; this.name = name; this.keyPath = path; this.unique = !!unique; }
    _items(q) { var p = this.keyPath; return rows(this.objectStore._s).filter(function (r) { return match(q, pathOf(r.value, p)); }); }
    get(q) { var x = this; return x.objectStore._tx._req(x, function () { var r = x._items(q)[0]; return r ? clone(r.value) : undefined; }); }
    getKey(q) { var x = this; return x.objectStore._tx._req(x, function () { var r = x._items(q)[0]; return r ? r.key : undefined; }); }
    getAll(q) { var x = this; return x.objectStore._tx._req(x, function () { return x._items(q).map(function (r) { return clone(r.value); }); }); }
    getAllKeys(q) { var x = this; return x.objectStore._tx._req(x, function () { return x._items(q).map(function (r) { return r.key; }); }); }
    count(q) { var x = this; return x.objectStore._tx._req(x, function () { return x._items(q).length; }); }
    openCursor(q) { return cursorReq(this.objectStore._tx, this.objectStore, this._items(q), false); }
    openKeyCursor(q) { return cursorReq(this.objectStore._tx, this.objectStore, this._items(q), true); }
  }
  class Store {
    constructor(s, tx) { this._s = s; this._tx = tx; this.name = s.name; this.keyPath = s.keyPath; this.autoIncrement = s.auto; this.transaction = tx; }
    get indexNames() { return list(Object.keys(this._s.indexes)); }
    _key(v, k) {
      var s = this._s, key = s.keyPath ? pathOf(v, s.keyPath) : k;
      if (key === undefined && s.auto) { key = ++s.seq; if (s.keyPath && v && typeof v === 'object') v[s.keyPath] = key; }
      if (key === undefined) throw new DOMException('Clé absente', 'DataError');
      return key;
    }
    put(v, k) { var x = this; return x._tx._req(x, function () { var key = x._key(v, k); x._s.data[sk(key)] = { key: key, value: clone(v) }; return key; }); }
    add(v, k) { var x = this; return x._tx._req(x, function () { var key = x._key(v, k); if (x._s.data[sk(key)]) throw new DOMException('Clé déjà prise', 'ConstraintError'); x._s.data[sk(key)] = { key: key, value: clone(v) }; return key; }); }
    get(q) { var x = this; return x._tx._req(x, function () { var r = rows(x._s, q)[0]; return r ? clone(r.value) : undefined; }); }
    getKey(q) { var x = this; return x._tx._req(x, function () { var r = rows(x._s, q)[0]; return r ? r.key : undefined; }); }
    getAll(q) { var x = this; return x._tx._req(x, function () { return rows(x._s, q).map(function (r) { return clone(r.value); }); }); }
    getAllKeys(q) { var x = this; return x._tx._req(x, function () { return rows(x._s, q).map(function (r) { return r.key; }); }); }
    count(q) { var x = this; return x._tx._req(x, function () { return rows(x._s, q).length; }); }
    delete(q) { var x = this; return x._tx._req(x, function () { rows(x._s, q).forEach(function (r) { delete x._s.data[sk(r.key)]; }); return undefined; }); }
    clear() { var x = this; return x._tx._req(x, function () { x._s.data = {}; return undefined; }); }
    openCursor(q) { return cursorReq(this._tx, this, rows(this._s, q), false); }
    openKeyCursor(q) { return cursorReq(this._tx, this, rows(this._s, q), true); }
    createIndex(n, path, o) { this._s.indexes[n] = { path: path, unique: !!(o && o.unique) }; return this.index(n); }
    deleteIndex(n) { delete this._s.indexes[n]; }
    index(n) { var i = this._s.indexes[n]; if (!i) throw new DOMException('Index introuvable', 'NotFoundError'); return new Index(this, n, i.path, i.unique); }
  }
  class DB extends EventTarget {
    constructor(d) { super(); this._d = d; this.name = d.name; this.version = d.version; this._up = null; }
    get objectStoreNames() { return list(Object.keys(this._d.stores)); }
    createObjectStore(n, o) {
      this._d.stores[n] = { name: n, keyPath: (o && o.keyPath) || null, auto: !!(o && o.autoIncrement), data: {}, seq: 0, indexes: {} };
      return new Store(this._d.stores[n], this._up);
    }
    deleteObjectStore(n) { delete this._d.stores[n]; }
    transaction(names, mode) { var l = typeof names === 'string' ? [names] : Array.prototype.slice.call(names); return new Tx(this, l, mode); }
    close() {}
  }
  return {
    open: function (name, version) {
      var r = new Req(null, null);
      later(function () {
        var d = dbs[name], old = d ? d.version : 0, v = version || old || 1;
        if (version && version < old) { r.error = new DOMException('Version plus ancienne', 'VersionError'); fire(r, 'error'); return; }
        if (!d) d = dbs[name] = { name: name, version: 0, stores: {} };
        var db = new DB(d);
        r.result = db;
        if (v > old) {
          d.version = v; db.version = v;
          var up = new Tx(db, Object.keys(d.stores), 'versionchange');
          db._up = up; r.transaction = up;
          fire(r, 'upgradeneeded', { oldVersion: old, newVersion: v });
          db._up = null;
        }
        later(function () { r.transaction = null; r.readyState = 'done'; fire(r, 'success'); });
      });
      return r;
    },
    deleteDatabase: function (name) { var r = new Req(null, null); later(function () { delete dbs[name]; r.readyState = 'done'; fire(r, 'success'); }); return r; },
    databases: function () { return Promise.resolve(Object.keys(dbs).map(function (n) { return { name: n, version: dbs[n].version }; })); },
    cmp: function (a, b) { return a < b ? -1 : a > b ? 1 : 0; }
  };
}`;
