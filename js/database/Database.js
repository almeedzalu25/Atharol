import { MIGRATIONS } from './DatabaseSchema.js';

export class DatabaseError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'DatabaseError';
    this.cause = cause;
  }
}
export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
  }
}

/** Bungkus IDBRequest menjadi Promise. */
export const req = (r) =>
  new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** Pembungkus tipis IndexedDB: open + migrasi, transaksi, dan operasi CRUD dasar. */
export class Database {
  constructor(name, version) {
    this.name = name;
    this.version = version;
    this.db = null;
  }

  static isSupported() {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  }

  open() {
    if (!Database.isSupported()) return Promise.reject(new DatabaseError('IndexedDB tidak tersedia di browser ini.'));
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.name, this.version);
      request.onupgradeneeded = (e) => {
        const db = request.result;
        const tx = request.transaction;
        for (let v = e.oldVersion + 1; v <= (e.newVersion ?? this.version); v++) {
          if (MIGRATIONS[v]) MIGRATIONS[v](db, tx);
        }
      };
      request.onsuccess = async () => {
        this.db = request.result;
        this.db.onversionchange = () => this.close();
        try {
          await this._touchMetadata();
          resolve(this);
        } catch (err) {
          reject(new DatabaseError('Gagal menulis metadata database.', err));
        }
      };
      request.onerror = () => reject(new DatabaseError('Gagal membuka database.', request.error));
      request.onblocked = () => reject(new DatabaseError('Pembukaan database diblokir tab lain. Tutup tab game lain lalu muat ulang.'));
    });
  }

  close() {
    this.db?.close();
    this.db = null;
  }

  async _touchMetadata() {
    await this.transaction(['database_metadata'], 'readwrite', async (tx) => {
      const s = tx.objectStore('database_metadata');
      const cur = await req(s.get('schema'));
      const now = Date.now();
      await req(s.put({ id: 'schema', version: this.version, createdAt: cur?.createdAt ?? now, openedAt: now }));
    });
  }

  /**
   * Jalankan `work(tx)` dalam satu transaksi. Resolve setelah commit; jika work melempar
   * error, transaksi dibatalkan (rollback) dan error asli diteruskan.
   */
  transaction(stores, mode, work) {
    return new Promise((resolve, reject) => {
      let tx;
      try {
        tx = this.db.transaction(stores, mode);
      } catch (err) {
        reject(new DatabaseError('Gagal memulai transaksi.', err));
        return;
      }
      let result;
      let failure = null;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure ?? new DatabaseError('Transaksi dibatalkan.', tx.error));
      Promise.resolve()
        .then(() => work(tx))
        .then(
          (r) => {
            result = r;
          },
          (err) => {
            failure = err;
            try {
              tx.abort();
            } catch (_) {
              /* sudah selesai */
            }
          },
        );
    });
  }

  get(store, key) {
    return this.transaction([store], 'readonly', (tx) => req(tx.objectStore(store).get(key)));
  }
  getAll(store) {
    return this.transaction([store], 'readonly', (tx) => req(tx.objectStore(store).getAll()));
  }
  count(store) {
    return this.transaction([store], 'readonly', (tx) => req(tx.objectStore(store).count()));
  }
  put(store, value) {
    return this.transaction([store], 'readwrite', async (tx) => {
      await req(tx.objectStore(store).put(value));
      return value;
    });
  }
  delete(store, key) {
    return this.transaction([store], 'readwrite', (tx) => req(tx.objectStore(store).delete(key)));
  }
  clear(store) {
    return this.transaction([store], 'readwrite', (tx) => req(tx.objectStore(store).clear()));
  }
}
