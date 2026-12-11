import { escapeHtml, ICONS } from '../format.js';

export function renderHeader(snapshot) {
  const { data, ui } = snapshot;
  const activeSupplies = data.supplies.filter((s) => !s.deleted).length;
  const activeLedger = data.transactions.filter((t) => !t.deleted).length;
  const farmersCount = snapshot.farmers.length;
  const revCount = data.revisions.length;

  const tabs = [
    { id: 'supply', label: 'Farmer Supply', count: activeSupplies, icon: ICONS.wheat },
    { id: 'ledger', label: 'Cash Ledger', count: activeLedger, icon: ICONS.cash },
    { id: 'directory', label: 'Farmer Directory', count: farmersCount, icon: ICONS.users },
  ];

  return `
    <header class="app-header">
      <div class="header-inner">
        <div class="brand">
          <div class="brand-mark" aria-hidden="true">${ICONS.wheat}</div>
          <div>
            <div class="brand-title">GrainLedger</div>
            <div class="brand-sub">Procurement &amp; Settlement</div>
          </div>
        </div>

        <nav class="module-tabs" aria-label="Primary modules">
          ${tabs
            .map(
              (tab) => `
            <button
              type="button"
              class="module-tab ${ui.activeModule === tab.id ? 'is-active' : ''}"
              data-action="switch-module"
              data-module="${tab.id}"
            >
              <span class="tab-icon">${tab.icon}</span>
              <span>${escapeHtml(tab.label)}</span>
              <span class="tab-count">${tab.count}</span>
            </button>
          `
            )
            .join('')}
        </nav>

        <div class="header-actions">
          <button
            type="button"
            class="btn btn-ghost btn-version"
            data-action="open-version-drawer"
            title="Native cross-module version history"
          >
            ${ICONS.history}
            <span>Rev #${revCount}</span>
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            data-action="open-add-entry"
          >
            ${ICONS.plus}
            <span>Add Entry</span>
          </button>
          <button
            type="button"
            class="btn btn-primary"
            data-action="open-new-transaction"
          >
            ${ICONS.plus}
            <span>New Transaction</span>
          </button>
        </div>
      </div>
    </header>
  `;
}
