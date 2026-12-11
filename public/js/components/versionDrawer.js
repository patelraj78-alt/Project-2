import { todayIsoDate } from '../ledgerEngine.js';
import {
  escapeHtml,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  formatWeight,
} from '../formatters.js';

function formatFieldVal(field, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (
    ['price', 'totalAmount', 'cashDeposited', 'balanceDue', 'extraPayment', 'monthlyInterest'].includes(
      field
    )
  ) {
    return formatCurrency(value);
  }
  if (field === 'ratePercent') {
    return `${formatNumber(value)}%`;
  }
  if (['weightPerPacket', 'extraKg', 'totalWeight'].includes(field)) {
    return formatWeight(value);
  }
  if (field === 'packet') {
    return formatNumber(value);
  }
  if (field === 'date') {
    return formatDate(value);
  }
  return escapeHtml(String(value));
}

function actionLabel(action) {
  switch (action) {
    case 'create':
      return 'Created';
    case 'edit':
      return 'Edited';
    case 'archive':
      return 'Archived';
    case 'restore':
      return 'Restored';
    default:
      return 'Updated';
  }
}

export function createVersionDrawer(ctx) {
  const backdrop = document.getElementById('version-drawer-backdrop');
  const drawerEl = document.getElementById('version-drawer');

  let moduleFilter = 'all'; // 'all' | 'supply' | 'cash'
  let recordFilter = 'all'; // 'all' | recordId

  function isOpen() {
    return !backdrop.classList.contains('hidden');
  }

  function close() {
    backdrop.classList.add('hidden');
    drawerEl.innerHTML = '';
  }

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });

  function open({ module = 'all', recordId = 'all' } = {}) {
    moduleFilter = module || 'all';
    recordFilter = recordId || 'all';
    render();
    backdrop.classList.remove('hidden');
  }

  function downloadBackup() {
    const state = ctx.store.getState();
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `grainledger-backup-${todayIsoDate()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    ctx.toast('JSON backup exported');
  }

  function render() {
    const state = ctx.store.getState();
    const revisions = (state.revisions || []).slice().sort((a, b) => b.revision - a.revision);

    // Distinct records for record dropdown (scoped by moduleFilter)
    const moduleLabels = {
      supply: 'Supply',
      cash: 'Cash',
      lending: 'Lending',
    };
    const moduleTitles = {
      supply: 'Farmer Supply',
      cash: 'Cash Ledger',
      lending: 'Money Lending',
    };

    const recordMap = new Map();
    for (const r of revisions) {
      if (moduleFilter !== 'all' && r.module !== moduleFilter) continue;
      if (!recordMap.has(r.recordId)) {
        const modTag = moduleLabels[r.module] || r.module;
        recordMap.set(r.recordId, `${modTag}: ${r.recordLabel || r.farmerName || r.recordId}`);
      }
    }

    if (recordFilter !== 'all' && !recordMap.has(recordFilter)) {
      recordFilter = 'all';
    }

    const recordOptions = Array.from(recordMap.entries())
      .map(
        ([id, label]) =>
          `<option value="${escapeHtml(id)}" ${recordFilter === id ? 'selected' : ''}>${escapeHtml(label)}</option>`
      )
      .join('');

    // Track latest revision number per (module, recordId) and current archived state
    const latestRevByRecord = new Map();
    for (const r of revisions) {
      const k = `${r.module}:${r.recordId}`;
      if (!latestRevByRecord.has(k)) {
        latestRevByRecord.set(k, r.revision);
      }
    }

    const activeLookup = new Map();
    for (const s of state.supplies) activeLookup.set(`supply:${s.id}`, s);
    for (const c of state.cashTransactions) activeLookup.set(`cash:${c.id}`, c);
    for (const l of state.lendings || []) activeLookup.set(`lending:${l.id}`, l);

    const filteredRevs = revisions.filter((r) => {
      if (moduleFilter !== 'all' && r.module !== moduleFilter) return false;
      if (recordFilter !== 'all' && r.recordId !== recordFilter) return false;
      return true;
    });

    const cardsHtml = filteredRevs.length
      ? filteredRevs
          .map((rev) => {
            const key = `${rev.module}:${rev.recordId}`;
            const currentRec = activeLookup.get(key);
            const isLatestRev = latestRevByRecord.get(key) === rev.revision;
            const canRestore = !(isLatestRev && currentRec && !currentRec.archived);

            let diffHtml = '';
            if (rev.action === 'create') {
              const snap = rev.snapshot || {};
              if (rev.module === 'supply') {
                diffHtml = `<span class="diff-chip">Initial: <strong>${formatWeight(snap.totalWeight)}</strong> @ <strong>${formatCurrency(snap.price)}</strong> = <strong>${formatCurrency(snap.totalAmount)}</strong></span>`;
              } else if (rev.module === 'lending') {
                diffHtml = `<span class="diff-chip">Initial: Principal <strong>${formatCurrency(snap.totalAmount)}</strong> @ <strong>${formatNumber(snap.ratePercent)}%/mo</strong> = <strong>${formatCurrency(snap.monthlyInterest)}/mo</strong></span>`;
              } else {
                diffHtml = `<span class="diff-chip">Initial: Total <strong>${formatCurrency(snap.totalAmount)}</strong> · Deposited <strong>${formatCurrency(snap.cashDeposited)}</strong> · Due <strong>${formatCurrency(snap.balanceDue)}</strong></span>`;
              }
            } else if (Array.isArray(rev.changes) && rev.changes.length > 0) {
              diffHtml = rev.changes
                .map(
                  (d) =>
                    `<span class="diff-chip">${escapeHtml(d.label)}: <strong>${formatFieldVal(d.field, d.before)} → ${formatFieldVal(d.field, d.after)}</strong></span>`
                )
                .join('');
            } else {
              diffHtml = `<span class="diff-chip">Snapshot recorded</span>`;
            }

            return `
              <div class="version-card">
                <div class="version-card-head">
                  <div class="version-badges">
                    <span class="ver-badge num">#${rev.revision}</span>
                    <span class="ver-badge num">v${rev.recordVersion}</span>
                    <span class="action-badge ${escapeHtml(rev.action)}">${actionLabel(rev.action)}</span>
                    <span class="type-tag ${escapeHtml(rev.module)}">${escapeHtml(moduleTitles[rev.module] || rev.module)}</span>
                  </div>
                  ${
                    canRestore
                      ? `<button type="button" class="btn btn-sm vd-restore-btn" data-rev="${rev.revision}">Restore v${rev.recordVersion}</button>`
                      : `<span class="cell-muted" style="font-size:11.5px;font-weight:600;">Current</span>`
                  }
                </div>
                <div class="version-record-title">${escapeHtml(rev.recordLabel || rev.farmerName)}</div>
                <div class="version-time num">
                  ${formatDateTime(rev.timestamp)}${rev.restoredFromRevision ? ` · Restored from #${rev.restoredFromRevision} (v${rev.restoredFromVersion})` : ''}
                </div>
                <div class="diff-list">${diffHtml}</div>
              </div>
            `;
          })
          .join('')
      : `<div class="empty-state">No revisions recorded for the selected filters.</div>`;

    drawerEl.innerHTML = `
      <div class="drawer-header">
        <div>
          <h2 class="drawer-title">Native Version History</h2>
          <div class="drawer-subtitle num">${revisions.length} immutable revision${revisions.length === 1 ? '' : 's'} across Supply, Cash &amp; Money Lending</div>
        </div>
        <button type="button" class="close-btn" id="vd-close-btn" aria-label="Close">×</button>
      </div>

      <div class="drawer-body">
        <div class="version-tools">
          <button type="button" class="btn btn-sm btn-secondary" id="vd-export-btn">Export JSON Backup</button>
          <button type="button" class="btn btn-sm" id="vd-reset-sample-btn">Reset Sample Data</button>
          <button type="button" class="btn btn-sm btn-danger-ghost" id="vd-reset-blank-btn">Blank Reset</button>
        </div>

        <div class="version-filter-row">
          <select id="vd-module-select" class="select" aria-label="Filter revisions by module">
            <option value="all" ${moduleFilter === 'all' ? 'selected' : ''}>All Modules</option>
            <option value="supply" ${moduleFilter === 'supply' ? 'selected' : ''}>Farmer Supply</option>
            <option value="cash" ${moduleFilter === 'cash' ? 'selected' : ''}>Cash Ledger</option>
            <option value="lending" ${moduleFilter === 'lending' ? 'selected' : ''}>Money Lending</option>
          </select>

          <select id="vd-record-select" class="select" aria-label="Filter revisions by record">
            <option value="all" ${recordFilter === 'all' ? 'selected' : ''}>All Records</option>
            ${recordOptions}
          </select>
        </div>

        <div>${cardsHtml}</div>
      </div>
    `;

    document.getElementById('vd-close-btn')?.addEventListener('click', close);
    document.getElementById('vd-export-btn')?.addEventListener('click', downloadBackup);

    document.getElementById('vd-reset-sample-btn')?.addEventListener('click', async () => {
      if (!window.confirm('Reset ledger to seeded demo data? Current entries will be replaced.')) {
        return;
      }
      await ctx.store.resetToSample();
      moduleFilter = 'all';
      recordFilter = 'all';
      ctx.toast('Sample demo data restored');
      ctx.onDataChanged();
      render();
    });

    document.getElementById('vd-reset-blank-btn')?.addEventListener('click', async () => {
      if (!window.confirm('Clear all entries and revisions to a blank ledger?')) {
        return;
      }
      await ctx.store.resetToBlank();
      moduleFilter = 'all';
      recordFilter = 'all';
      ctx.toast('Ledger cleared to blank state');
      ctx.onDataChanged();
      render();
    });

    document.getElementById('vd-module-select')?.addEventListener('change', (e) => {
      moduleFilter = e.target.value;
      recordFilter = 'all';
      render();
    });

    document.getElementById('vd-record-select')?.addEventListener('change', (e) => {
      recordFilter = e.target.value;
      render();
    });

    drawerEl.querySelectorAll('.vd-restore-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const revNum = Number(btn.getAttribute('data-rev'));
        try {
          await ctx.store.restoreVersion(revNum);
          ctx.toast(`Snapshot from #${revNum} restored`);
          ctx.onDataChanged();
          render();
        } catch (err) {
          ctx.toast(err.message || 'Restore failed', true);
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
