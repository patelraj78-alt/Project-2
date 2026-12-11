import {
  STATUS_FILTERS,
  addSupplyEntry,
  updateSupplyEntry,
  deleteSupplyEntry,
  addTransactionEntry,
  updateTransactionEntry,
  deleteTransactionEntry,
  restoreRevision,
  createEmptyState,
  buildFarmerDirectory,
  getFarmerStatusMap,
} from './domain.js';
import { createSeedState } from './seed.js';

const STORAGE_KEY = 'grain_ledger_state_v1';

class LedgerStore {
  constructor() {
    this.data = createSeedState();
    this.ui = {
      activeModule: 'supply', // 'supply' | 'ledger' | 'directory'
      searchQuery: '',
      statusFilter: STATUS_FILTERS.ALL,
      supplySort: 'date_desc',
      ledgerSort: 'deposit_desc',
      selectedFarmerKey: null,
      profileTab: 'all', // 'all' | 'supply' | 'ledger'
      versionDrawerOpen: false,
      versionFilterModule: 'all', // 'all' | 'supply' | 'ledger'
      versionFilterRecordId: null,
      supplyModal: null, // null | { mode: 'add'|'edit', recordId?, prefillFarmer? }
      transactionModal: null, // null | { mode: 'add'|'edit', recordId?, prefillFarmer? }
      highlightedRecordId: null,
      toast: null,
      initialized: false,
    };
    this.listeners = new Set();
    this._toastTimer = null;
    this._highlightTimer = null;
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    for (const listener of this.listeners) {
      listener(this.getSnapshot());
    }
  }

  getSnapshot() {
    const farmers = buildFarmerDirectory(this.data);
    const farmerMap = getFarmerStatusMap(farmers);
    return {
      data: this.data,
      ui: this.ui,
      farmers,
      farmerMap,
    };
  }

  async init() {
    let loaded = null;
    try {
      const res = await fetch('/api/state', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (json.exists && json.data) {
          loaded = json.data;
        }
      }
    } catch {
      // Static / offline fallback handled via localStorage below.
    }

    if (!loaded) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          loaded = JSON.parse(raw);
        }
      } catch {
        loaded = null;
      }
    }

    if (
      loaded &&
      Array.isArray(loaded.supplies) &&
      Array.isArray(loaded.transactions) &&
      Array.isArray(loaded.revisions)
    ) {
      this.data = loaded;
    } else {
      this.data = createSeedState();
      this._persist();
    }

    this.ui.initialized = true;
    this.notify();
  }

  _persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore quota errors in restricted environments.
    }

    fetch('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(this.data),
    }).catch(() => {
      // Ignore network errors when running without API backend.
    });
  }

  showToast(message, tone = 'success') {
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this.ui = { ...this.ui, toast: { message, tone } };
    this.notify();
    this._toastTimer = setTimeout(() => {
      this.ui = { ...this.ui, toast: null };
      this.notify();
    }, 3200);
  }

  highlightRecord(recordId) {
    if (this._highlightTimer) clearTimeout(this._highlightTimer);
    this.ui = { ...this.ui, highlightedRecordId: recordId };
    this._highlightTimer = setTimeout(() => {
      this.ui = { ...this.ui, highlightedRecordId: null };
      this.notify();
    }, 2600);
  }

  setUi(patch) {
    this.ui = { ...this.ui, ...patch };
    this.notify();
  }

  setModule(moduleName) {
    this.ui = { ...this.ui, activeModule: moduleName };
    this.notify();
  }

  openFarmerProfile(farmerKey) {
    this.ui = {
      ...this.ui,
      activeModule: 'directory',
      selectedFarmerKey: farmerKey,
      profileTab: 'all',
    };
    this.notify();
  }

  closeFarmerProfile() {
    this.ui = { ...this.ui, selectedFarmerKey: null };
    this.notify();
  }

  openAddSupply(prefillFarmer = '') {
    this.ui = {
      ...this.ui,
      supplyModal: { mode: 'add', prefillFarmer },
    };
    this.notify();
  }

  openEditSupply(recordId) {
    this.ui = {
      ...this.ui,
      supplyModal: { mode: 'edit', recordId },
    };
    this.notify();
  }

  openAddTransaction(prefillFarmer = '') {
    this.ui = {
      ...this.ui,
      transactionModal: { mode: 'add', prefillFarmer },
    };
    this.notify();
  }

  openEditTransaction(recordId) {
    this.ui = {
      ...this.ui,
      transactionModal: { mode: 'edit', recordId },
    };
    this.notify();
  }

  closeModals() {
    this.ui = {
      ...this.ui,
      supplyModal: null,
      transactionModal: null,
    };
    this.notify();
  }

  openVersionHistory({ module = 'all', recordId = null } = {}) {
    this.ui = {
      ...this.ui,
      versionDrawerOpen: true,
      versionFilterModule: module,
      versionFilterRecordId: recordId,
    };
    this.notify();
  }

  closeVersionHistory() {
    this.ui = {
      ...this.ui,
      versionDrawerOpen: false,
      versionFilterRecordId: null,
    };
    this.notify();
  }

  saveSupply(input, editId = null) {
    if (editId) {
      const result = updateSupplyEntry(this.data, editId, input);
      this.data = result.state;
      this.ui = { ...this.ui, supplyModal: null };
      if (result.changed) {
        this._persist();
        this.highlightRecord(result.record.id);
        this.showToast(`Supply updated · v${result.record.version}`);
      } else {
        this.notify();
      }
      return result.record;
    }

    const result = addSupplyEntry(this.data, input);
    this.data = result.state;
    this.ui = { ...this.ui, supplyModal: null };
    this._persist();
    this.highlightRecord(result.record.id);
    this.showToast(`Supply entry added · v1`);
    return result.record;
  }

  removeSupply(id) {
    const result = deleteSupplyEntry(this.data, id);
    if (!result.changed) return;
    this.data = result.state;
    this.ui = { ...this.ui, supplyModal: null };
    this._persist();
    this.showToast(`Supply archived · recoverable in Version History`);
  }

  saveTransaction(input, editId = null) {
    if (editId) {
      const result = updateTransactionEntry(this.data, editId, input);
      this.data = result.state;
      this.ui = { ...this.ui, transactionModal: null };
      if (result.changed) {
        this._persist();
        this.highlightRecord(result.record.id);
        this.showToast(`Transaction updated · v${result.record.version}`);
      } else {
        this.notify();
      }
      return result.record;
    }

    const result = addTransactionEntry(this.data, input);
    this.data = result.state;
    this.ui = { ...this.ui, transactionModal: null };
    this._persist();
    this.highlightRecord(result.record.id);
    this.showToast(`Transaction recorded · v1`);
    return result.record;
  }

  removeTransaction(id) {
    const result = deleteTransactionEntry(this.data, id);
    if (!result.changed) return;
    this.data = result.state;
    this.ui = { ...this.ui, transactionModal: null };
    this._persist();
    this.showToast(`Transaction archived · recoverable in Version History`);
  }

  restoreFromRevision(revisionId) {
    const result = restoreRevision(this.data, revisionId);
    this.data = result.state;
    this._persist();
    this.highlightRecord(result.record.id);
    this.showToast(`Restored ${result.record.farmerName} · v${result.record.version}`);
  }

  resetDemoData() {
    this.data = createSeedState();
    this.ui = {
      ...this.ui,
      selectedFarmerKey: null,
      versionFilterRecordId: null,
    };
    this._persist();
    this.showToast('Sample ledger dataset restored');
  }

  clearAllData() {
    this.data = createEmptyState();
    this.ui = {
      ...this.ui,
      selectedFarmerKey: null,
      versionFilterRecordId: null,
    };
    this._persist();
    this.showToast('Started with a blank ledger');
  }
}

export const store = new LedgerStore();
