import {
  CASH_SORT_OPTIONS,
  cleanZero,
  countStatuses,
  getPaymentStatus,
  normalizeFarmerKey,
  round2,
  sortCashTransactions,
} from '../ledgerEngine.js';
import {
  escapeHtml,
  formatCurrency,
  formatDate,
  formatNumber,
} from '../formatters.js';

export function createCashModule(ctx) {
  let sortBy = 'cash-desc'; // Default: highest Cash Deposited first

  function getSearchFiltered(state, search) {
    const q = normalizeFarmerKey(search);
    return state.cashTransactions.filter((row) => {
      if (row.archived) return false;
      if (!q) return true;
      return normalizeFarmerKey(row.farmerName).includes(q);
    });
  }

  function getStatusCounts(state, search) {
    const matching = getSearchFiltered(state, search);
    return countStatuses(matching, (row) => getPaymentStatus(row));
  }

  function render(container, state, { search = '', status = 'all' } = {}) {
    const searchFiltered = getSearchFiltered(state, search);
    const statusFiltered = searchFiltered.filter((row) => {
      if (status === 'all') return true;
      return getPaymentStatus(row) === status;
    });

    const rows = sortCashTransactions(statusFiltered, sortBy);

    const totalAmount = round2(rows.reduce((acc, r) => acc + r.totalAmount, 0));
    const cashDeposited = round2(rows.reduce((acc, r) => acc + r.cashDeposited, 0));
    const balanceDue = cleanZero(round2(rows.reduce((acc, r) => acc + cleanZero(r.balanceDue), 0)));
    const extraPayment = cleanZero(
      round2(rows.reduce((acc, r) => acc + cleanZero(r.extraPayment), 0))
    );

    const sortOptionsHtml = CASH_SORT_OPTIONS.map(
      (opt) =>
        `<option value="${opt.value}" ${sortBy === opt.value ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`
    ).join('');

    const rowsHtml = rows.length
      ? rows
          .map((row) => {
            const due = cleanZero(row.balanceDue);
            const extra = cleanZero(row.extraPayment);

            return `
              <tr data-id="${escapeHtml(row.id)}">
                <td class="num cell-muted td-nowrap">${formatDate(row.date)}</td>
                <td>
                  <div class="farmer-cell">
                    <div class="farmer-cell-top">
                      <button type="button" class="farmer-link" data-open-farmer="${escapeHtml(row.farmerName)}">
                        ${escapeHtml(row.farmerName)}
                      </button>
                      <button type="button" class="ver-badge" data-open-version="${escapeHtml(row.id)}" title="View record revisions">
                        v${row.version}
                      </button>
                    </div>
                    <div class="row-inline-actions">
                      <button type="button" class="row-text-btn edit-cash-btn" data-id="${escapeHtml(row.id)}">Edit</button>
                      <button type="button" class="row-text-btn archive archive-cash-btn" data-id="${escapeHtml(row.id)}">Archive</button>
                    </div>
                  </div>
                </td>
                <td>${escapeHtml(row.grainVarieties || '—')}</td>
                <td class="td-right num cell-strong">${formatCurrency(row.totalAmount)}</td>
                <td class="cell-muted">${escapeHtml(row.depositedBy || '—')}</td>
                <td class="cell-muted">${escapeHtml(row.depositedTo || '—')}</td>
                <td class="td-right num cell-strong">${formatCurrency(row.cashDeposited)}</td>
                <td class="td-right num ${due > 0 ? 'cell-due' : 'cell-zero'}">${formatCurrency(due)}</td>
                <td class="td-right num ${extra > 0 ? 'cell-extra' : 'cell-muted'}">${formatCurrency(extra)}</td>
              </tr>
            `;
          })
          .join('')
      : `
        <tr>
          <td colspan="9" class="empty-state">
            No Cash Ledger transactions match the current filters.
          </td>
        </tr>
      `;

    container.innerHTML = `
      <div class="module-bar">
        <div class="module-heading-group">
          <h1 class="module-title">Cash Ledger</h1>
          <span class="module-caption num">${rows.length} showing</span>
        </div>
        <div class="sort-control">
          <label class="sort-label" for="cash-sort-select">Sort by</label>
          <select id="cash-sort-select" class="select">${sortOptionsHtml}</select>
        </div>
      </div>

      <div class="summary-strip">
        <div class="summary-card">
          <div class="summary-label">Transactions</div>
          <div class="summary-value num">${formatNumber(rows.length)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">Total Amount</div>
          <div class="summary-value num">${formatCurrency(totalAmount)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">Cash Deposited</div>
          <div class="summary-value num">${formatCurrency(cashDeposited)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">Balance Due</div>
          <div class="summary-value num ${balanceDue > 0 ? 'due' : 'settled'}">${formatCurrency(balanceDue)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">Extra Payment</div>
          <div class="summary-value num ${extraPayment > 0 ? 'extra' : ''}">${formatCurrency(extraPayment)}</div>
        </div>
      </div>

      <div class="table-shell">
        <table class="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Farmer Name</th>
              <th>Grain Varieties</th>
              <th class="th-right">Total Amount</th>
              <th>Deposited By</th>
              <th>Deposited To</th>
              <th class="th-right">Cash Deposited</th>
              <th class="th-right">Balance Due</th>
              <th class="th-right">Extra Payment</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    document.getElementById('cash-sort-select')?.addEventListener('change', (e) => {
      sortBy = e.target.value;
      ctx.rerender();
    });

    container.querySelectorAll('[data-open-farmer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.openProfile(btn.getAttribute('data-open-farmer'));
      });
    });

    container.querySelectorAll('[data-open-version]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.openVersionDrawer({
          module: 'cash',
          recordId: btn.getAttribute('data-open-version'),
        });
      });
    });

    container.querySelectorAll('.edit-cash-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const tx = ctx.store.getState().cashTransactions.find((r) => r.id === id);
        if (tx) ctx.openCashModal({ existing: tx });
      });
    });

    container.querySelectorAll('.archive-cash-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        const tx = ctx.store.getState().cashTransactions.find((r) => r.id === id);
        if (!tx) return;
        if (!window.confirm(`Archive cash transaction for ${tx.farmerName} on ${tx.date}?`)) {
          return;
        }
        try {
          await ctx.store.archiveCash(id);
          ctx.toast(`Archived transaction for ${tx.farmerName}`);
          ctx.onDataChanged();
        } catch (err) {
          ctx.toast(err.message || 'Archive failed', true);
        }
      });
    });
  }

  return {
    render,
    getStatusCounts,
  };
}
