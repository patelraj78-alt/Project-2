import {
  LENDING_SORT_OPTIONS,
  calculateLendingMetrics,
  cleanZero,
  countStatuses,
  isValidIsoDate,
  normalizeFarmerKey,
  round2,
  sortLendingEntries,
  todayIsoDate,
} from '../ledgerEngine.js';
import { escapeHtml, formatCurrency, formatDate, formatNumber } from '../formatters.js';

export function createLendingModule(ctx) {
  let sortBy = 'date-desc';
  let asOfDate = todayIsoDate();

  function getSearchFiltered(state, search) {
    const q = normalizeFarmerKey(search);
    return (state.lendings || []).filter((row) => {
      if (row.archived) return false;
      if (!q) return true;
      return normalizeFarmerKey(row.customerName).includes(q);
    });
  }

  function enrichRow(row) {
    return {
      ...row,
      ...calculateLendingMetrics({
        date: row.date,
        totalAmount: row.totalAmount,
        ratePercent: row.ratePercent,
        asOfDate,
      }),
    };
  }

  function getStatusForLending(row) {
    return cleanZero(row.finalAmount) > 0 ? 'due' : 'settled';
  }

  function getStatusCounts(state, search) {
    const matching = getSearchFiltered(state, search).map(enrichRow);
    return countStatuses(matching, getStatusForLending);
  }

  function render(container, state, { search = '', status = 'all' } = {}) {
    const today = todayIsoDate();
    if (!isValidIsoDate(asOfDate)) {
      asOfDate = today;
    }

    const enriched = getSearchFiltered(state, search).map(enrichRow);
    const statusFiltered = enriched.filter((row) => {
      if (status === 'all') return true;
      return getStatusForLending(row) === status;
    });

    const rows = sortLendingEntries(statusFiltered, sortBy, asOfDate);

    const uniqueCustomers = new Set(rows.map((r) => normalizeFarmerKey(r.customerName))).size;
    const sumPrincipal = round2(rows.reduce((acc, r) => acc + r.totalAmount, 0));
    const sumMonthlyInterest = round2(rows.reduce((acc, r) => acc + r.monthlyInterest, 0));
    const sumTotalInterest = round2(rows.reduce((acc, r) => acc + r.totalInterest, 0));
    const sumFinalAmount = round2(rows.reduce((acc, r) => acc + r.finalAmount, 0));

    const sortOptionsHtml = LENDING_SORT_OPTIONS.map(
      (opt) =>
        `<option value="${opt.value}" ${sortBy === opt.value ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`
    ).join('');

    const rowsHtml = rows.length
      ? rows
          .map((row) => {
            const monthsLabel = `${formatNumber(row.monthsElapsed)} mo`;
            const cycleMeta = `${monthsLabel} · Next ${formatDate(row.nextCycleDate)}`;

            return `
              <tr data-id="${escapeHtml(row.id)}">
                <td class="td-nowrap">
                  <div class="num cell-muted">${formatDate(row.date)}</div>
                  <div class="cell-sub num">${escapeHtml(cycleMeta)}</div>
                </td>
                <td>
                  <div class="farmer-cell">
                    <div class="farmer-cell-top">
                      <span class="customer-name">${escapeHtml(row.customerName)}</span>
                      <button type="button" class="ver-badge" data-open-version="${escapeHtml(row.id)}" title="View record revisions">
                        v${row.version}
                      </button>
                    </div>
                    <div class="row-inline-actions">
                      <button type="button" class="row-text-btn edit-lending-btn" data-id="${escapeHtml(row.id)}">Edit</button>
                      <button type="button" class="row-text-btn archive archive-lending-btn" data-id="${escapeHtml(row.id)}">Archive</button>
                    </div>
                  </div>
                </td>
                <td class="td-right num cell-strong">${formatCurrency(row.totalAmount)}</td>
                <td class="td-right num">${formatNumber(row.ratePercent)}% <span class="cell-muted">/ mo</span></td>
                <td class="td-right num">${formatCurrency(row.monthlyInterest)}</td>
                <td class="td-right">
                  <div class="num ${row.totalInterest > 0 ? 'cell-due' : 'cell-zero'}">${formatCurrency(row.totalInterest)}</div>
                  <div class="cell-sub num">${monthsLabel} × ${formatCurrency(row.monthlyInterest)}</div>
                </td>
                <td class="td-right num cell-strong">${formatCurrency(row.finalAmount)}</td>
              </tr>
            `;
          })
          .join('')
      : `
        <tr>
          <td colspan="7" class="empty-state">
            No Money Lending entries match the current filters.
          </td>
        </tr>
      `;

    container.innerHTML = `
      <div class="module-bar">
        <div class="module-heading-group">
          <h1 class="module-title">Money Lending</h1>
          <span class="module-caption num">${rows.length} showing · ${uniqueCustomers} customer${uniqueCustomers === 1 ? '' : 's'}</span>
        </div>
        <div class="module-controls">
          <div class="sort-control">
            <label class="sort-label" for="lending-asof-input">As of</label>
            <input id="lending-asof-input" class="input num" type="date" value="${escapeHtml(asOfDate)}" />
            ${
              asOfDate !== today
                ? '<button type="button" id="lending-today-btn" class="btn btn-sm">Today</button>'
                : ''
            }
          </div>
          <div class="sort-control">
            <label class="sort-label" for="lending-sort-select">Sort by</label>
            <select id="lending-sort-select" class="select">${sortOptionsHtml}</select>
          </div>
          <button type="button" id="lending-add-inline-btn" class="btn btn-primary btn-sm">
            + Add Customer
          </button>
        </div>
      </div>

      <div class="summary-strip">
        <div class="summary-card">
          <div class="summary-label">Entries</div>
          <div class="summary-value num">${formatNumber(rows.length)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">Total Amount</div>
          <div class="summary-value num">${formatCurrency(sumPrincipal)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">Monthly Interest (Rate % × Amt)</div>
          <div class="summary-value num">${formatCurrency(sumMonthlyInterest)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">Total Interest</div>
          <div class="summary-value num ${sumTotalInterest > 0 ? 'due' : 'settled'}">${formatCurrency(sumTotalInterest)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">Final Amount</div>
          <div class="summary-value num">${formatCurrency(sumFinalAmount)}</div>
        </div>
      </div>

      <div class="table-shell">
        <table class="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Customer Name</th>
              <th class="th-right">Total Amount</th>
              <th class="th-right">Rate %</th>
              <th class="th-right">Rate % × Amount</th>
              <th class="th-right">Total Interest</th>
              <th class="th-right">Final Amount</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    document.getElementById('lending-sort-select')?.addEventListener('change', (e) => {
      sortBy = e.target.value;
      ctx.rerender();
    });

    document.getElementById('lending-asof-input')?.addEventListener('change', (e) => {
      const val = e.target.value.trim();
      asOfDate = isValidIsoDate(val) ? val : todayIsoDate();
      ctx.rerender();
    });

    document.getElementById('lending-today-btn')?.addEventListener('click', () => {
      asOfDate = todayIsoDate();
      ctx.rerender();
    });

    document.getElementById('lending-add-inline-btn')?.addEventListener('click', () => {
      ctx.openLendingModal({ asOfDate });
    });

    container.querySelectorAll('[data-open-version]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.openVersionDrawer({
          module: 'lending',
          recordId: btn.getAttribute('data-open-version'),
        });
      });
    });

    container.querySelectorAll('.edit-lending-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const entry = (ctx.store.getState().lendings || []).find((r) => r.id === id);
        if (entry) ctx.openLendingModal({ existing: entry, asOfDate });
      });
    });

    container.querySelectorAll('.archive-lending-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        const entry = (ctx.store.getState().lendings || []).find((r) => r.id === id);
        if (!entry) return;
        if (!window.confirm(`Archive lending entry for ${entry.customerName} (${entry.date})?`)) {
          return;
        }
        try {
          await ctx.store.archiveLending(id);
          ctx.toast(`Archived lending entry for ${entry.customerName}`);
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
    getAsOfDate: () => asOfDate,
  };
}
