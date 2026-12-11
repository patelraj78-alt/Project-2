import { buildFarmerDirectory, cleanZero, normalizeFarmerKey } from '../ledgerEngine.js';
import {
  escapeHtml,
  formatCurrency,
  formatDate,
  formatNumber,
  formatWeight,
} from '../formatters.js';

export function createProfileDrawer(ctx) {
  const backdrop = document.getElementById('profile-drawer-backdrop');
  const drawerEl = document.getElementById('profile-drawer');

  let activeFarmerKey = null;
  let activeSubTab = 'all'; // 'all' | 'supply' | 'cash'

  function isOpen() {
    return !backdrop.classList.contains('hidden');
  }

  function close() {
    activeFarmerKey = null;
    backdrop.classList.add('hidden');
    drawerEl.innerHTML = '';
  }

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  function open(farmerNameOrKey) {
    activeFarmerKey = normalizeFarmerKey(farmerNameOrKey);
    activeSubTab = 'all';
    render();
    backdrop.classList.remove('hidden');
  }

  function render() {
    if (!activeFarmerKey) return;
    const state = ctx.store.getState();
    const { byKey } = buildFarmerDirectory(state);
    const farmer = byKey.get(activeFarmerKey);

    if (!farmer) {
      drawerEl.innerHTML = `
        <div class="drawer-header">
          <div>
            <h2 class="drawer-title">Farmer Profile</h2>
            <div class="drawer-subtitle">No active records found for this farmer.</div>
          </div>
          <button type="button" class="close-btn" id="pd-close-btn" aria-label="Close">×</button>
        </div>
        <div class="drawer-body">
          <div class="empty-state">All entries for this farmer have been archived.</div>
        </div>
      `;
      document.getElementById('pd-close-btn')?.addEventListener('click', close);
      return;
    }

    const due = cleanZero(farmer.balanceDue);
    const extra = cleanZero(farmer.extraPayment);

    const items = farmer.timeline.filter((item) => {
      if (activeSubTab === 'all') return true;
      return item.entryType === activeSubTab;
    });

    const timelineHtml = items.length
      ? items
          .map((item) => {
            if (item.entryType === 'supply') {
              const breakdown =
                item.packet > 0
                  ? `${formatNumber(item.packet)} pkt × ${formatWeight(item.weightPerPacket)}${item.extraKg > 0 ? ` + ${formatWeight(item.extraKg)}` : ''}`
                  : item.extraKg > 0
                    ? `Loose ${formatWeight(item.extraKg)}`
                    : '';
              return `
                <div class="timeline-card">
                  <div class="timeline-card-head">
                    <div class="version-badges">
                      <span class="type-tag supply">Grain Supply</span>
                      <span class="cell-muted num">${formatDate(item.date)}</span>
                      <button type="button" class="ver-badge pd-ver-btn" data-module="supply" data-record-id="${escapeHtml(item.id)}">v${item.version}</button>
                    </div>
                    <button type="button" class="row-text-btn pd-edit-btn" data-module="supply" data-record-id="${escapeHtml(item.id)}">Edit</button>
                  </div>
                  <div class="timeline-card-title">
                    ${escapeHtml(item.productVariety)} · ${formatWeight(item.totalWeight)} @ ${formatCurrency(item.price)} = <span class="num">${formatCurrency(item.totalAmount)}</span>
                  </div>
                  <div class="timeline-card-meta num">
                    ${item.vehicleNumber ? `<span>Vehicle: ${escapeHtml(item.vehicleNumber)}</span>` : ''}
                    ${breakdown ? `<span>${escapeHtml(breakdown)}</span>` : ''}
                  </div>
                </div>
              `;
            }

            const rowDue = cleanZero(item.balanceDue);
            const rowExtra = cleanZero(item.extraPayment);
            return `
              <div class="timeline-card">
                <div class="timeline-card-head">
                  <div class="version-badges">
                    <span class="type-tag cash">Cash Ledger</span>
                    <span class="cell-muted num">${formatDate(item.date)}</span>
                    <button type="button" class="ver-badge pd-ver-btn" data-module="cash" data-record-id="${escapeHtml(item.id)}">v${item.version}</button>
                  </div>
                  <button type="button" class="row-text-btn pd-edit-btn" data-module="cash" data-record-id="${escapeHtml(item.id)}">Edit</button>
                </div>
                <div class="timeline-card-title">
                  ${escapeHtml(item.grainVarieties || 'Cash Settlement')} · Deposited <span class="num">${formatCurrency(item.cashDeposited)}</span> of <span class="num">${formatCurrency(item.totalAmount)}</span>
                </div>
                <div class="timeline-card-meta num">
                  ${item.depositedBy || item.depositedTo ? `<span>${escapeHtml(item.depositedBy || '—')} → ${escapeHtml(item.depositedTo || '—')}</span>` : ''}
                  <span>Balance Due: <strong class="${rowDue > 0 ? 'cell-due' : 'cell-zero'}">${formatCurrency(rowDue)}</strong></span>
                  ${rowExtra > 0 ? `<span>Extra Payment: <strong class="cell-extra">${formatCurrency(rowExtra)}</strong></span>` : ''}
                </div>
              </div>
            `;
          })
          .join('')
      : `<div class="empty-state">No entries under this activity tab.</div>`;

    drawerEl.innerHTML = `
      <div class="drawer-header">
        <div>
          <h2 class="drawer-title">${escapeHtml(farmer.name)}</h2>
          <div class="drawer-subtitle">
            ${farmer.varieties.length ? escapeHtml(farmer.varieties.join(', ')) : 'No varieties listed'} · Chronological Profile (Most Recent First)
          </div>
        </div>
        <button type="button" class="close-btn" id="pd-close-btn" aria-label="Close">×</button>
      </div>

      <div class="drawer-body">
        <div class="drawer-actions-row">
          <button type="button" class="btn btn-primary btn-sm" id="pd-add-supply-btn">+ Add Entry</button>
          <button type="button" class="btn btn-secondary btn-sm" id="pd-add-cash-btn">+ New Transaction</button>
        </div>

        <div class="profile-summary-grid">
          <div class="summary-card">
            <div class="summary-label">Total Supplied</div>
            <div class="summary-value num">${formatCurrency(farmer.totalSupplied)}</div>
            <div class="drawer-subtitle num">${formatWeight(farmer.totalSupplyWeight)}</div>
          </div>
          <div class="summary-card">
            <div class="summary-label">Cash Deposited</div>
            <div class="summary-value num">${formatCurrency(farmer.cashDeposited)}</div>
          </div>
          <div class="summary-card">
            <div class="summary-label">Balance Due</div>
            <div class="summary-value num ${due > 0 ? 'due' : 'settled'}">${formatCurrency(due)}</div>
          </div>
          <div class="summary-card">
            <div class="summary-label">Extra Payment</div>
            <div class="summary-value num ${extra > 0 ? 'extra' : ''}">${formatCurrency(extra)}</div>
          </div>
        </div>

        <div class="sub-tabs" role="tablist" aria-label="Farmer activity filter">
          <button type="button" class="sub-tab-btn ${activeSubTab === 'all' ? 'active' : ''}" data-subtab="all">
            All (${farmer.totalEntries})
          </button>
          <button type="button" class="sub-tab-btn ${activeSubTab === 'supply' ? 'active' : ''}" data-subtab="supply">
            Supplies (${farmer.supplyCount})
          </button>
          <button type="button" class="sub-tab-btn ${activeSubTab === 'cash' ? 'active' : ''}" data-subtab="cash">
            Cash (${farmer.cashCount})
          </button>
        </div>

        <div class="timeline-list">
          ${timelineHtml}
        </div>
      </div>
    `;

    document.getElementById('pd-close-btn')?.addEventListener('click', close);
    document.getElementById('pd-add-supply-btn')?.addEventListener('click', () => {
      ctx.openSupplyModal({ prefillFarmerName: farmer.name });
    });
    document.getElementById('pd-add-cash-btn')?.addEventListener('click', () => {
      ctx.openCashModal({ prefillFarmerName: farmer.name });
    });

    drawerEl.querySelectorAll('.sub-tab-btn[data-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSubTab = btn.getAttribute('data-subtab') || 'all';
        render();
      });
    });

    drawerEl.querySelectorAll('.pd-ver-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.openVersionDrawer({
          module: btn.getAttribute('data-module'),
          recordId: btn.getAttribute('data-record-id'),
        });
      });
    });

    drawerEl.querySelectorAll('.pd-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mod = btn.getAttribute('data-module');
        const id = btn.getAttribute('data-record-id');
        const latestState = ctx.store.getState();
        if (mod === 'supply') {
          const entry = latestState.supplies.find((s) => s.id === id);
          if (entry) ctx.openSupplyModal({ existing: entry });
        } else {
          const tx = latestState.cashTransactions.find((c) => c.id === id);
          if (tx) ctx.openCashModal({ existing: tx });
        }
      });
    });
  }

  return {
    open,
    close,
    isOpen,
    refreshIfOpen: () => {
      if (isOpen()) render();
    },
  };
}
