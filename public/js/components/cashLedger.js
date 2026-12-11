import { filterTransactions, sortTransactions, normalizeFarmerKey } from '../domain.js';
import {
  escapeHtml,
  formatCurrency,
  formatDate,
  getStatusMeta,
  ICONS,
} from '../format.js';

export function renderCashLedgerModule(snapshot) {
  const { data, ui } = snapshot;

  const filtered = filterTransactions(data.transactions, {
    searchQuery: ui.searchQuery,
    statusFilter: ui.statusFilter,
  });
  const rows = sortTransactions(filtered, ui.ledgerSort);

  const totalCashDeposited = rows.reduce((sum, r) => sum + (Number(r.cashDeposited) || 0), 0);
  const totalBalanceDue = rows.reduce((sum, r) => sum + Math.max(0, Number(r.balanceDue) || 0), 0);
  const totalExtraPayment = rows.reduce((sum, r) => sum + Math.max(0, Number(r.extraPayment) || 0), 0);

  return `
    <section class="module-section" aria-labelledby="ledger-heading">
      <div class="module-subheader">
        <div class="module-title-wrap">
          <h1 id="ledger-heading" class="module-title">Cash Ledger</h1>
          <p class="module-desc">
            Entries organized by deposit amount with non-negative balance tracking and separate extra payments.
          </p>
        </div>

        <div class="module-controls">
          <div class="summary-strip">
            <div class="summary-stat">
              <span class="stat-label">Transactions</span>
              <span class="stat-value tabular">${rows.length}</span>
            </div>
            <div class="summary-stat accent">
              <span class="stat-label">Cash Deposited</span>
              <span class="stat-value tabular">${formatCurrency(totalCashDeposited)}</span>
            </div>
            <div class="summary-stat due">
              <span class="stat-label">Balance Due</span>
              <span class="stat-value tabular">${formatCurrency(totalBalanceDue, { nonNegative: true })}</span>
            </div>
            <div class="summary-stat extra">
              <span class="stat-label">Extra Payment</span>
              <span class="stat-value tabular">${formatCurrency(totalExtraPayment, { nonNegative: true })}</span>
            </div>
          </div>

          <label class="sort-control">
            <span class="sort-label">${ICONS.sort} Organize by</span>
            <select class="select-compact" data-action="change-ledger-sort" aria-label="Organize cash ledger">
              <option value="deposit_desc" ${ui.ledgerSort === 'deposit_desc' ? 'selected' : ''}>Deposit Amount (High → Low)</option>
              <option value="deposit_asc" ${ui.ledgerSort === 'deposit_asc' ? 'selected' : ''}>Deposit Amount (Low → High)</option>
              <option value="date_desc" ${ui.ledgerSort === 'date_desc' ? 'selected' : ''}>Date (Newest)</option>
              <option value="balance_desc" ${ui.ledgerSort === 'balance_desc' ? 'selected' : ''}>Balance Due (High → Low)</option>
            </select>
          </label>
        </div>
      </div>

      <div class="table-card">
        <div class="table-scroll">
          <table class="data-table ledger-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Farmer Name</th>
                <th>Grain Varieties</th>
                <th class="num">Total Amount</th>
                <th>Deposited By</th>
                <th>Deposited To</th>
                <th class="num th-deposit">Cash Deposited</th>
                <th class="num">Balance Due</th>
                <th class="num">Extra Payment</th>
              </tr>
            </thead>
            <tbody>
              ${
                rows.length === 0
                  ? `
                <tr>
                  <td colspan="9" class="empty-cell">
                    <div class="empty-state">
                      <p class="empty-title">No cash transactions match the current filters</p>
                      <p class="empty-sub">Adjust filters or click <strong>New Transaction</strong> to log a deposit.</p>
                    </div>
                  </td>
                </tr>
              `
                  : rows
                      .map((row) => {
                        const statusMeta = getStatusMeta(row.status);
                        const isHighlighted = ui.highlightedRecordId === row.id;
                        const farmerKey = normalizeFarmerKey(row.farmerName);
                        const varieties = String(row.grainVarieties || '')
                          .split(',')
                          .map((v) => v.trim())
                          .filter(Boolean);

                        const cleanDue = Math.max(0, Number(row.balanceDue) || 0);
                        const cleanExtra = Math.max(0, Number(row.extraPayment) || 0);

                        return `
                      <tr
                        class="clickable-row ${isHighlighted ? 'is-highlighted' : ''}"
                        data-action="edit-transaction"
                        data-id="${escapeHtml(row.id)}"
                        title="Click to edit transaction"
                      >
                        <td class="cell-date">
                          <div class="date-cell-inner">
                            <span class="tabular">${formatDate(row.date)}</span>
                            <button
                              type="button"
                              class="version-chip ${row.version > 1 ? 'is-edited' : ''}"
                              data-action="open-record-history"
                              data-module="ledger"
                              data-id="${escapeHtml(row.id)}"
                              title="View version history (v${row.version})"
                            >v${row.version || 1}</button>
                          </div>
                        </td>
                        <td>
                          <div class="farmer-cell">
                            <button
                              type="button"
                              class="farmer-link"
                              data-action="open-farmer-profile"
                              data-farmer-key="${escapeHtml(farmerKey)}"
                              title="Open ${escapeHtml(row.farmerName)} profile"
                            >${escapeHtml(row.farmerName)}</button>
                            <span class="status-dot ${statusMeta.cls}" title="${statusMeta.label}"></span>
                          </div>
                        </td>
                        <td>
                          <div class="variety-chips">
                            ${
                              varieties.length > 0
                                ? varieties.map((v) => `<span class="variety-chip">${escapeHtml(v)}</span>`).join('')
                                : '<span class="muted">—</span>'
                            }
                          </div>
                        </td>
                        <td class="num tabular">${formatCurrency(row.totalAmount, { nonNegative: true })}</td>
                        <td><span class="party-text">${escapeHtml(row.depositedBy || '—')}</span></td>
                        <td><span class="party-text">${escapeHtml(row.depositedTo || '—')}</span></td>
                        <td class="num tabular cell-deposit">
                          <span class="deposit-strong">${formatCurrency(row.cashDeposited, { nonNegative: true })}</span>
                        </td>
                        <td class="num tabular">
                          ${
                            cleanDue > 0
                              ? `<span class="due-pill">${formatCurrency(cleanDue, { nonNegative: true })}</span>`
                              : `<span class="zero-settled">${formatCurrency(0, { nonNegative: true })}</span>`
                          }
                        </td>
                        <td class="num tabular cell-amount">
                          <div class="amount-cell-inner">
                            ${
                              cleanExtra > 0
                                ? `<span class="extra-pill">${formatCurrency(cleanExtra, { nonNegative: true })}</span>`
                                : `<span class="muted">${formatCurrency(0, { nonNegative: true })}</span>`
                            }
                            <span class="row-edit-hint" aria-hidden="true">${ICONS.edit}</span>
                          </div>
                        </td>
                      </tr>
                    `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>
      </div>
    </section>
  `;
}
