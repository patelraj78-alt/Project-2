import {
  archiveRecord,
  createBlankState,
  createCashEntry,
  createLendingEntry,
  createSeedState,
  createSupplyEntry,
  editCashEntry,
  editLendingEntry,
  editSupplyEntry,
  restoreRevision,
  sanitizeLedgerState,
} from './ledgerEngine.js';

const STORAGE_KEY = 'grainledger_state_v1';

function readLocalFallback() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return sanitizeLedgerState(JSON.parse(raw));
  } catch {
    return null;
  }
}

function writeLocalFallback(state) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function createLedgerStore() {
  let state = createBlankState();
  let storageMode = 'server'; // 'server' | 'local'
  const listeners = new Set();

  function emit() {
    for (const fn of listeners) {
      fn(state, storageMode);
    }
  }

  async function syncToServer(nextState) {
    writeLocalFallback(nextState);
    try {
      const res = await fetch('/api/state', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nextState),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Server returned ${res.status}`);
      }
      const saved = sanitizeLedgerState(await res.json());
      state = saved;
      storageMode = 'server';
      writeLocalFallback(saved);
    } catch {
      storageMode = 'local';
    }
    emit();
  }

  async function init() {
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const loaded = sanitizeLedgerState(await res.json());
      state = loaded;
      storageMode = 'server';
      writeLocalFallback(loaded);
    } catch {
      const cached = readLocalFallback();
      if (cached) {
        state = cached;
      } else {
        state = createSeedState();
        writeLocalFallback(state);
      }
      storageMode = 'local';
    }
    emit();
    return state;
  }

  async function commit(mutatorFn) {
    const result = mutatorFn(state);
    const nextState = result?.state ? result.state : result;
    state = sanitizeLedgerState(nextState);
    emit();
    await syncToServer(state);
    return result;
  }

  return {
    init,
    getState: () => state,
    getStorageMode: () => storageMode,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    addSupply: (input) => commit((s) => createSupplyEntry(s, input)),
    updateSupply: (id, updates) => commit((s) => editSupplyEntry(s, id, updates)),
    archiveSupply: (id) => commit((s) => archiveRecord(s, 'supply', id)),
    addCash: (input) => commit((s) => createCashEntry(s, input)),
    updateCash: (id, updates) => commit((s) => editCashEntry(s, id, updates)),
    archiveCash: (id) => commit((s) => archiveRecord(s, 'cash', id)),
    addLending: (input) => commit((s) => createLendingEntry(s, input)),
    updateLending: (id, updates) => commit((s) => editLendingEntry(s, id, updates)),
    archiveLending: (id) => commit((s) => archiveRecord(s, 'lending', id)),
    restoreVersion: (revisionNumber) => commit((s) => restoreRevision(s, revisionNumber)),
    resetToSample: () => commit(() => ({ state: createSeedState() })),
    resetToBlank: () => commit(() => ({ state: createBlankState() })),
  };
}
