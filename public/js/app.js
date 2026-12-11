import { buildFarmerDirectory } from './ledgerEngine.js';
import { createLedgerStore } from './store.js';
import { openSupplyModal } from './components/supplyModal.js';
import { openCashModal } from './components/cashModal.js';
import { openLendingModal } from './components/lendingModal.js';
import { createProfileDrawer } from './components/profileDrawer.js';
import { createVersionDrawer } from './components/versionDrawer.js';
import { createSupplyModule } from './modules/supplyModule.js';
import { createCashModule } from './modules/cashModule.js';
import { createDirectoryModule } from './modules/directoryModule.js';
import { createLendingModule } from './modules/lendingModule.js';

const store = createLedgerStore();

const workspaceMain = document.getElementById('workspace-main');
const searchInput = document.getElementById('global-search-input');
const searchClearBtn = document.getElementById('global-search-clear');
const statusPillsEl = document.getElementById('status-filter-pills');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalDialog = document.getElementById('modal-dialog');
const toastContainer = document.getElementById('toast-container');

let activeModule = 'supply';
let searchQuery = '';
let statusFilter = 'all';

function toast(message, isError = false) {
  const el = document.createElement('div');
  el.className = `toast ${isError ? 'error' : ''}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

function openModal(html) {
  modalDialog.innerHTML = html;
  modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  modalBackdrop.classList.add('hidden');
  modalDialog.innerHTML = '';
}

modalBackdrop.addEventListener('click', (e) => {
  if (e.target === modalBackdrop) closeModal();
});

const ctx = {
  store,
  toast,
  openModal,
  closeModal,
  rerender: () => renderWorkspace(),
  onDataChanged: () => {
    renderHeaderAndToolbar();
    renderWorkspace();
    profileDrawer.refreshIfOpen();
    versionDrawer.refreshIfOpen();
  },
  openSupplyModal: (opts) => openSupplyModal(ctx, opts),
  openCashModal: (opts) => openCashModal(ctx, opts),
  openLendingModal: (opts) => openLendingModal(ctx, opts),
  openProfile: (farmerName) => profileDrawer.open(farmerName),
  openVersionDrawer: (opts) => versionDrawer.open(opts),
};

const profileDrawer = createProfileDrawer(ctx);
const versionDrawer = createVersionDrawer(ctx);

const modules = {
  supply: createSupplyModule(ctx),
  cash: createCashModule(ctx),
  directory: createDirectoryModule(ctx),
  lending: createLendingModule(ctx),
};

function renderHeaderAndToolbar() {
  const state = store.getState();
  const activeSupplyCount = state.supplies.filter((s) => !s.archived).length;
  const activeCashCount = state.cashTransactions.filter((c) => !c.archived).length;
  const activeLendingCount = (state.lendings || []).filter((l) => !l.archived).length;
  const { farmers } = buildFarmerDirectory(state);

  document.getElementById('tab-count-supply').textContent = String(activeSupplyCount);
  document.getElementById('tab-count-cash').textContent = String(activeCashCount);
  document.getElementById('tab-count-directory').textContent = String(farmers.length);
  document.getElementById('tab-count-lending').textContent = String(activeLendingCount);

  searchInput.placeholder =
    activeModule === 'lending' ? 'Search customer name...' : 'Search farmer name...';

  const revisions = state.revisions || [];
  const latestRev = revisions.length
    ? revisions.reduce((max, r) => Math.max(max, Number(r.revision) || 0), 0)
    : 0;
  document.getElementById('hdr-rev-btn').textContent = `Rev #${latestRev}`;

  // Update status pill counts for the currently active module
  const counts = modules[activeModule].getStatusCounts(state, searchQuery);
  statusPillsEl.querySelectorAll('.status-pill[data-status]').forEach((btn) => {
    const key = btn.getAttribute('data-status');
    btn.classList.toggle('active', key === statusFilter);
    const countSpan = btn.querySelector('.pill-count');
    if (countSpan) {
      countSpan.textContent = String(counts[key] ?? 0);
    }
  });

  searchClearBtn.classList.toggle('hidden', searchQuery.trim() === '');
}

function renderWorkspace() {
  const state = store.getState();
  modules[activeModule].render(workspaceMain, state, {
    search: searchQuery,
    status: statusFilter,
  });
}

function switchModule(modName) {
  activeModule = modules[modName] ? modName : 'supply';
  document.querySelectorAll('.tab-btn[data-module]').forEach((btn) => {
    btn.classList.toggle('active', btn.getAttribute('data-module') === activeModule);
  });
  if (window.location.hash !== `#${activeModule}`) {
    window.location.hash = `#${activeModule}`;
  }
  renderHeaderAndToolbar();
  renderWorkspace();
}

// Header & Toolbar Listeners
document.querySelectorAll('.tab-btn[data-module]').forEach((btn) => {
  btn.addEventListener('click', () => {
    switchModule(btn.getAttribute('data-module'));
  });
});

document.getElementById('hdr-add-supply-btn').addEventListener('click', () => {
  ctx.openSupplyModal();
});

document.getElementById('hdr-add-cash-btn').addEventListener('click', () => {
  ctx.openCashModal();
});

document.getElementById('hdr-add-lending-btn').addEventListener('click', () => {
  ctx.openLendingModal({ asOfDate: modules.lending.getAsOfDate() });
});

document.getElementById('hdr-rev-btn').addEventListener('click', () => {
  ctx.openVersionDrawer({ module: 'all', recordId: 'all' });
});

searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value;
  renderHeaderAndToolbar();
  renderWorkspace();
});

searchClearBtn.addEventListener('click', () => {
  searchQuery = '';
  searchInput.value = '';
  searchInput.focus();
  renderHeaderAndToolbar();
  renderWorkspace();
});

statusPillsEl.querySelectorAll('.status-pill[data-status]').forEach((btn) => {
  btn.addEventListener('click', () => {
    statusFilter = btn.getAttribute('data-status') || 'all';
    renderHeaderAndToolbar();
    renderWorkspace();
  });
});

// Keyboard shortcuts: `/` focuses Farmer Name search; `Escape` closes topmost overlay
document.addEventListener('keydown', (e) => {
  const target = e.target;
  const isEditable =
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable);

  if (e.key === '/' && !isEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    e.stopPropagation();
    setTimeout(() => {
      searchInput.focus();
      searchInput.select();
    }, 0);
    return;
  }

  if (e.key === 'Escape') {
    if (!modalBackdrop.classList.contains('hidden')) {
      closeModal();
    } else if (versionDrawer.isOpen()) {
      versionDrawer.close();
    } else if (profileDrawer.isOpen()) {
      profileDrawer.close();
    } else if (document.activeElement === searchInput && searchQuery) {
      searchQuery = '';
      searchInput.value = '';
      renderHeaderAndToolbar();
      renderWorkspace();
    }
  }
});

// Guard against mouse-wheel drift if any input with numeric text is focused
document.addEventListener(
  'wheel',
  () => {
    if (document.activeElement && document.activeElement.getAttribute('inputmode') === 'decimal') {
      document.activeElement.blur();
    }
  },
  { passive: true }
);

window.addEventListener('hashchange', () => {
  const hash = (window.location.hash || '#supply').replace(/^#/, '');
  if (modules[hash] && hash !== activeModule) {
    switchModule(hash);
  }
});

// Subscribe to store updates & boot
store.subscribe(() => {
  renderHeaderAndToolbar();
  renderWorkspace();
  profileDrawer.refreshIfOpen();
  versionDrawer.refreshIfOpen();
});

async function bootstrap() {
  await store.init();
  const initialHash = (window.location.hash || '#supply').replace(/^#/, '');
  const initialModule = modules[initialHash] ? initialHash : 'supply';
  switchModule(initialModule);
}

bootstrap();
