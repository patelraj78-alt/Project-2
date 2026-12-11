import { store } from './store.js';
import { escapeHtml } from './format.js';
import { renderHeader } from './components/header.js';
import { renderToolbarFilters } from './components/toolbar.js';
import { renderSupplyModule } from './components/supplyTable.js';
import { renderCashLedgerModule } from './components/cashLedger.js';
import { renderFarmerDirectoryModule } from './components/farmerDirectory.js';
import { renderFarmerProfileDrawer } from './components/farmerProfile.js';
import { renderModals, wireModalEvents } from './components/modals.js';
import { renderVersionDrawer } from './components/versionDrawer.js';

const headerRoot = document.getElementById('header-root');
const filtersRoot = document.getElementById('filters-root');
const workspaceRoot = document.getElementById('workspace-root');
const drawerRoot = document.getElementById('drawer-root');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');
const searchInput = document.getElementById('farmer-search-input');
const searchClearBtn = document.getElementById('search-clear-btn');

let lastModalKey = '';

function render(snapshot) {
  headerRoot.innerHTML = renderHeader(snapshot);
  filtersRoot.innerHTML = renderToolbarFilters(snapshot);

  if (searchInput && document.activeElement !== searchInput) {
    searchInput.value = snapshot.ui.searchQuery || '';
  }
  if (searchClearBtn) {
    searchClearBtn.classList.toggle('is-hidden', !snapshot.ui.searchQuery);
  }

  switch (snapshot.ui.activeModule) {
    case 'ledger':
      workspaceRoot.innerHTML = renderCashLedgerModule(snapshot);
      break;
    case 'directory':
      workspaceRoot.innerHTML = renderFarmerDirectoryModule(snapshot);
      break;
    case 'supply':
    default:
      workspaceRoot.innerHTML = renderSupplyModule(snapshot);
      break;
  }

  if (snapshot.ui.versionDrawerOpen) {
    drawerRoot.innerHTML = renderVersionDrawer(snapshot);
  } else if (snapshot.ui.selectedFarmerKey) {
    drawerRoot.innerHTML = renderFarmerProfileDrawer(snapshot);
  } else {
    drawerRoot.innerHTML = '';
  }

  const nextModalKey = snapshot.ui.supplyModal
    ? `sup:${snapshot.ui.supplyModal.mode}:${snapshot.ui.supplyModal.recordId || ''}:${snapshot.ui.supplyModal.prefillFarmer || ''}`
    : snapshot.ui.transactionModal
    ? `tx:${snapshot.ui.transactionModal.mode}:${snapshot.ui.transactionModal.recordId || ''}:${snapshot.ui.transactionModal.prefillFarmer || ''}`
    : '';

  if (nextModalKey !== lastModalKey) {
    lastModalKey = nextModalKey;
    modalRoot.innerHTML = renderModals(snapshot);
    if (nextModalKey) {
      wireModalEvents(modalRoot, snapshot);
      const firstFocusable = modalRoot.querySelector('input:not([type="hidden"]), select');
      if (firstFocusable && snapshot.ui.supplyModal?.mode === 'add') {
        const nameInput = modalRoot.querySelector('input[name="farmerName"]');
        if (nameInput && !nameInput.value) {
          nameInput.focus();
        }
      }
    }
  }

  if (snapshot.ui.toast) {
    toastRoot.innerHTML = `<div class="toast toast-${escapeHtml(snapshot.ui.toast.tone)}" role="status">${escapeHtml(
      snapshot.ui.toast.message
    )}</div>`;
  } else {
    toastRoot.innerHTML = '';
  }
}

function downloadJsonBackup(data) {
  const payload = JSON.stringify(data, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `grain-ledger-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

if (searchInput) {
  searchInput.addEventListener('input', (e) => {
    store.setUi({ searchQuery: e.target.value });
  });
}

if (searchClearBtn) {
  searchClearBtn.addEventListener('click', () => {
    store.setUi({ searchQuery: '' });
    if (searchInput) searchInput.focus();
  });
}

document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;

  const action = target.dataset.action;

  switch (action) {
    case 'switch-module':
      store.setModule(target.dataset.module);
      break;
    case 'set-status-filter':
      store.setUi({ statusFilter: target.dataset.filter });
      break;
    case 'open-add-entry':
      store.openAddSupply(target.dataset.farmerName || '');
      break;
    case 'open-new-transaction':
      store.openAddTransaction(target.dataset.farmerName || '');
      break;
    case 'edit-supply':
      store.openEditSupply(target.dataset.id);
      break;
    case 'edit-transaction':
      store.openEditTransaction(target.dataset.id);
      break;
    case 'archive-supply':
      store.removeSupply(target.dataset.id);
      break;
    case 'archive-transaction':
      store.removeTransaction(target.dataset.id);
      break;
    case 'close-modals':
      store.closeModals();
      break;
    case 'open-farmer-profile':
      e.stopPropagation();
      store.openFarmerProfile(target.dataset.farmerKey);
      break;
    case 'close-farmer-profile':
      store.closeFarmerProfile();
      break;
    case 'set-profile-tab':
      store.setUi({ profileTab: target.dataset.tab });
      break;
    case 'jump-letter': {
      const groupEl = document.getElementById(`letter-group-${target.dataset.letter}`);
      if (groupEl) {
        groupEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      break;
    }
    case 'open-version-drawer':
      store.openVersionHistory({ module: 'all', recordId: null });
      break;
    case 'open-record-history':
      e.stopPropagation();
      store.closeModals();
      store.openVersionHistory({
        module: target.dataset.module || 'all',
        recordId: target.dataset.id || null,
      });
      break;
    case 'close-version-drawer':
      store.closeVersionHistory();
      break;
    case 'clear-record-history-filter':
      store.setUi({ versionFilterRecordId: null });
      break;
    case 'set-version-module':
      store.setUi({ versionFilterModule: target.dataset.module });
      break;
    case 'restore-revision':
      store.restoreFromRevision(target.dataset.revId);
      break;
    case 'export-json':
      downloadJsonBackup(store.getSnapshot().data);
      store.showToast('Ledger JSON backup exported');
      break;
    case 'reset-demo':
      store.resetDemoData();
      break;
    case 'clear-all':
      store.clearAllData();
      break;
    default:
      break;
  }
});

document.addEventListener('change', (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;

  if (target.dataset.action === 'change-supply-sort') {
    store.setUi({ supplySort: target.value });
  } else if (target.dataset.action === 'change-ledger-sort') {
    store.setUi({ ledgerSort: target.value });
  }
});

document.addEventListener('submit', (e) => {
  const form = e.target;
  if (form.id === 'supply-form') {
    e.preventDefault();
    const editId = form.dataset.editId || null;
    store.saveSupply(
      {
        date: form.elements.date.value,
        farmerName: form.elements.farmerName.value,
        vehicleNumber: form.elements.vehicleNumber.value,
        productVariety: form.elements.productVariety.value,
        packet: form.elements.packet.value,
        weightPerPacket: form.elements.weightPerPacket.value,
        extraKg: form.elements.extraKg.value || 0,
        price: form.elements.price.value,
      },
      editId
    );
  } else if (form.id === 'transaction-form') {
    e.preventDefault();
    const editId = form.dataset.editId || null;
    const extraEl = form.elements.extraPaymentInput;
    const isExtraOverridden = extraEl.dataset.manual === '1' && extraEl.value.trim() !== '';
    store.saveTransaction(
      {
        date: form.elements.date.value,
        farmerName: form.elements.farmerName.value,
        grainVarieties: form.elements.grainVarieties.value,
        totalAmount: form.elements.totalAmount.value,
        depositedBy: form.elements.depositedBy.value,
        depositedTo: form.elements.depositedTo.value,
        cashDeposited: form.elements.cashDeposited.value,
        isExtraOverridden,
        manualExtraPayment: isExtraOverridden ? extraEl.value : null,
      },
      editId
    );
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const snap = store.getSnapshot();
    if (snap.ui.supplyModal || snap.ui.transactionModal) {
      store.closeModals();
    } else if (snap.ui.versionDrawerOpen) {
      store.closeVersionHistory();
    } else if (snap.ui.selectedFarmerKey) {
      store.closeFarmerProfile();
    }
    return;
  }

  if (
    e.key === '/' &&
    !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
  ) {
    e.preventDefault();
    searchInput?.focus();
  }
});

store.subscribe(render);
render(store.getSnapshot());
store.init();
