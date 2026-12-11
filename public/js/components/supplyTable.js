import { filterSupplies, sortSupplies, normalizeFarmerKey } from '../domain.js';
import {
  escapeHtml,
  formatCurrency,
  formatDate,
  formatNumber,
  formatWeight,
  getStatusMeta,
  ICONS,
} from '../format.js';

export function renderSupplyModule(snapshot) {
  const { data, ui, farmerMap } = snapshot;

  const filtered = filterSupplies(data.supplies, {
    searchQuery: ui.searchQuery,
    statusFilter: ui.statusFilter,
    farmerMap,
  });
  const rows = sortSupplies(filtered, ui.supplySort);

  const totalPackets = rows.reduce((sum, r) => sum + (Number(r.packet) || 0), 0);
  const totalWeight = rows.reduce((sum, r) => sum + (Number(r.totalWeight) || 0), 0);
  const totalValue = rows.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0);

  return `
    <section class="module-section" aria-labelledby="supply-heading">
      <div class="module-subheader">
        <div class="module-title-wrap">
          <h1 id="supply-heading" class="module-title">Farmer Supply</h1>
          <p class="module-desc">
            Inbound grain deliveries with automatic packet calculation and live total amount.
          </p>
        </div>

        <div class="module-controls">
          <div class="summary-strip">
            <div class="summary-stat">
              <span class="stat-label">Entries</span>
              <span class="stat-value tabular">${rows.length}</span>
            </div>
            <div class="summary-stat">
              <span class="stat-label">Packets</span>
              <span class="stat-value tabular">${formatNumber(totalPackets)}</span>
            </div>
            <div class="summary-stat">
              <span class="stat-label">Total Weight</span>
              <span class="stat-value tabular">${formatWeight(totalWeight)}</span>
            </div>
            <div class="summary-stat accent">
              <span class="stat-label">Total Amount</span>
              <span class="stat-value tabular">${formatCurrency(totalValue)}</span>
            </div>
          </div>

          <label class="sort-control">
            <span class="sort-label">${ICONS.sort} Sort</span>
            <select class="select-compact" data-action="change-supply-sort" aria-label="Sort supply entries">
              <option value="date_desc" ${ui.supplySort === 'date_desc' ? 'selected' : ''}>Date (Newest)</option>
              <option value="date_asc" ${ui.supplySort === 'date_asc' ? 'selected' : ''}>Date (Oldest)</option>
              <option value="amount_desc" ${ui.supplySort === 'amount_desc' ? 'selected' : ''}>Total Amount (High → Low)</option>
              <option value="weight_desc" ${ui.supplySort === 'weight_desc' ? 'selected' : ''}>Total Weight (High → Low)</option>
              <option value="farmer_asc" ${ui.supplySort === 'farmer_asc' ? 'selected' : ''}>Farmer (A → Z)</option>
            </select>
          </label>
        </div>
      </div>

      <div class="table-card">
        <div class="table-scroll">
          <table class="data-table supply-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Farmer Name</th>
                <th>Vehicle Number</th>
                <th>Product Variety</th>
                <th class="num">Packet</th>
                <th class="num">Weight / Packet</th>
                <th class="num">Extra KG</th>
                <th class="num">Total Weight</th>
                <th class="num">Price</th>
                <th class="num">Total Amount</th>
              </tr>
            </thead>
            <tbody>
              ${
                rows.length === 0
                  ? `
                <tr>
                  <td colspan="10" class="empty-cell">
                    <div class="empty-state">
                      <p class="empty-title">No supply entries match the current filters</p>
                      <p class="empty-sub">Clear your search/filter or click <strong>Add Entry</strong> to record a new grain arrival.</p>
                    </div>
                  </td>
                </tr>
              `
                  : rows
                      .map((row) => {
                        const farmer = farmerMap.get(normalizeFarmerKey(row.farmerName));
                        const statusMeta = getStatusMeta(farmer?.status || 'settled');
                        const isHighlighted = ui.highlightedRecordId === row.id;
                        const farmerKey = normalizeFarmerKey(row.farmerName);

                        return `
                      <tr
                        class="clickable-row ${isHighlighted ? 'is-highlighted' : ''}"
                        data-action="edit-supply"
                        data-id="${escapeHtml(row.id)}"
                        title="Click to edit entry"
                      >
                        <td class="cell-date">
                          <div class="date-cell-inner">
                            <span class="tabular">${formatDate(row.date)}</span>
                            <button
                              type="button"
                              class="version-chip ${row.version > 1 ? 'is-edited' : ''}"
                              data-action="open-record-history"
                              data-module="supply"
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
                            <span class="status-dot ${statusMeta.cls}" title="Account status: ${statusMeta.label}"></span>
                          </div>
                        </td>
                        <td><span class="mono-tag">${escapeHtml(row.vehicleNumber || '—')}</span></td>
                        <td><span class="variety-text">${escapeHtml(row.productVariety)}</span></td>
                        <td class="num tabular">${formatNumber(row.packet)}</td>
                        <td class="num tabular">${formatWeight(row.weightPerPacket)}</td>
                        <td class="num tabular">${row.extraKg > 0 ? formatWeight(row.extraKg) : '<span class="muted">0 kg</span>'}</td>
                        <td class="num tabular">
                          <span class="weight-strong">${formatWeight(row.totalWeight)}</span>
                        </td>
                        <td class="num tabular">${formatCurrency(row.price)}</td>
                        <td class="num tabular cell-amount">
                          <div class="amount-cell-inner">
                            <span class="amount-strong">${formatCurrency(row.totalAmount)}</span>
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
