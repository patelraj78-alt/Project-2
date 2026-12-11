import {
  escapeHtml,
  formatCurrency,
  formatDate,
  formatNumber,
  formatWeight,
  getInitials,
  getStatusMeta,
  ICONS,
} from '../format.js';

export function renderFarmerProfileDrawer(snapshot) {
  const { ui, farmerMap } = snapshot;
  if (!ui.selectedFarmerKey) return '';

  const farmer = farmerMap.get(ui.selectedFarmerKey);
  if (!farmer) return '';

  const statusMeta = getStatusMeta(farmer.status);
  const filteredTimeline = farmer.timeline.filter((item) => {
    if (ui.profileTab === 'supply') return item.kind === 'supply';
    if (ui.profileTab === 'ledger') return item.kind === 'transaction';
    return true;
  });

  return `
    <div class="drawer-backdrop" data-action="close-farmer-profile" aria-hidden="true"></div>
    <aside
      class="drawer-panel drawer-wide"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-farmer-name"
    >
      <div class="drawer-header">
        <div class="profile-header-id">
          <div class="avatar-circle avatar-lg">${escapeHtml(getInitials(farmer.farmerName))}</div>
          <div>
            <div class="profile-title-row">
              <h2 id="profile-farmer-name" class="drawer-title">${escapeHtml(farmer.farmerName)}</h2>
              <span class="status-badge ${statusMeta.cls}">${escapeHtml(statusMeta.label)}</span>
            </div>
            <p class="drawer-subtitle">
              ${farmer.suppliesCount} grain suppl${farmer.suppliesCount === 1 ? 'y' : 'ies'} (${formatWeight(
    farmer.totalSupplyWeight
  )}) · ${farmer.transactionsCount} cash transaction${farmer.transactionsCount === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        <button
          type="button"
          class="icon-btn"
          data-action="close-farmer-profile"
          aria-label="Close farmer profile"
        >${ICONS.close}</button>
      </div>

      <div class="profile-summary-grid">
        <div class="profile-stat">
          <span class="stat-label">Total Supplied</span>
          <span class="stat-value tabular">${formatCurrency(farmer.totalSupplyAmount)}</span>
        </div>
        <div class="profile-stat">
          <span class="stat-label">Cash Deposited</span>
          <span class="stat-value tabular">${formatCurrency(farmer.totalCashDeposited)}</span>
        </div>
        <div class="profile-stat ${farmer.balanceDue > 0 ? 'is-due' : ''}">
          <span class="stat-label">Balance Due</span>
          <span class="stat-value tabular">${formatCurrency(farmer.balanceDue, { nonNegative: true })}</span>
        </div>
        <div class="profile-stat ${farmer.extraPayment > 0 ? 'is-extra' : ''}">
          <span class="stat-label">Extra Payment</span>
          <span class="stat-value tabular">${formatCurrency(farmer.extraPayment, { nonNegative: true })}</span>
        </div>
      </div>

      <div class="profile-actions-bar">
        <div class="profile-subtabs" role="tablist" aria-label="Timeline filter">
          <button
            type="button"
            class="subtab-btn ${ui.profileTab === 'all' ? 'is-active' : ''}"
            data-action="set-profile-tab"
            data-tab="all"
          >All (${farmer.timeline.length})</button>
          <button
            type="button"
            class="subtab-btn ${ui.profileTab === 'supply' ? 'is-active' : ''}"
            data-action="set-profile-tab"
            data-tab="supply"
          >Supplies (${farmer.suppliesCount})</button>
          <button
            type="button"
            class="subtab-btn ${ui.profileTab === 'ledger' ? 'is-active' : ''}"
            data-action="set-profile-tab"
            data-tab="ledger"
          >Cash (${farmer.transactionsCount})</button>
        </div>

        <div class="profile-quick-btns">
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-action="open-add-entry"
            data-farmer-name="${escapeHtml(farmer.farmerName)}"
          >${ICONS.plus} Add Entry</button>
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-action="open-new-transaction"
            data-farmer-name="${escapeHtml(farmer.farmerName)}"
          >${ICONS.plus} New Transaction</button>
        </div>
      </div>

      <div class="drawer-body">
        <div class="timeline-caption">Chronological profile · Most recent entry at the top</div>
        ${
          filteredTimeline.length === 0
            ? `<div class="empty-state"><p class="empty-title">No entries in this category</p></div>`
            : `
          <div class="timeline-list">
            ${filteredTimeline
              .map((entry) => {
                if (entry.kind === 'supply') {
                  const s = entry.record;
                  return `
                    <article class="timeline-card kind-supply">
                      <div class="timeline-card-top">
                        <div class="timeline-kind-wrap">
                          <span class="kind-pill kind-supply">${ICONS.wheat} Grain Supply</span>
                          <span class="timeline-date tabular">${formatDate(s.date)}</span>
                          <button
                            type="button"
                            class="version-chip ${s.version > 1 ? 'is-edited' : ''}"
                            data-action="open-record-history"
                            data-module="supply"
                            data-id="${escapeHtml(s.id)}"
                          >v${s.version || 1}</button>
                        </div>
                        <div class="timeline-right">
                          <span class="timeline-amount tabular">${formatCurrency(s.totalAmount)}</span>
                          <button
                            type="button"
                            class="icon-btn-sm"
                            data-action="edit-supply"
                            data-id="${escapeHtml(s.id)}"
                            title="Edit supply entry"
                          >${ICONS.edit}</button>
                        </div>
                      </div>

                      <div class="timeline-details-grid">
                        <div>
                          <span class="detail-label">Variety</span>
                          <span class="detail-val">${escapeHtml(s.productVariety)}</span>
                        </div>
                        <div>
                          <span class="detail-label">Vehicle</span>
                          <span class="detail-val mono-inline">${escapeHtml(s.vehicleNumber || '—')}</span>
                        </div>
                        <div>
                          <span class="detail-label">Load Breakdown</span>
                          <span class="detail-val tabular">${formatNumber(s.packet)} pkt × ${formatWeight(
                    s.weightPerPacket
                  )}${s.extraKg > 0 ? ` + ${formatWeight(s.extraKg)}` : ''}</span>
                        </div>
                        <div>
                          <span class="detail-label">Total Weight &amp; Price</span>
                          <span class="detail-val tabular">
                            <strong>${formatWeight(s.totalWeight)}</strong>
                            × ${formatCurrency(s.price)}/kg
                          </span>
                        </div>
                      </div>
                    </article>
                  `;
                }

                const t = entry.record;
                const rowStatus = getStatusMeta(t.status);
                const cleanDue = Math.max(0, Number(t.balanceDue) || 0);
                const cleanExtra = Math.max(0, Number(t.extraPayment) || 0);

                return `
                  <article class="timeline-card kind-ledger">
                    <div class="timeline-card-top">
                      <div class="timeline-kind-wrap">
                        <span class="kind-pill kind-ledger">${ICONS.cash} Cash Transaction</span>
                        <span class="timeline-date tabular">${formatDate(t.date)}</span>
                        <span class="status-badge ${rowStatus.cls}">${escapeHtml(rowStatus.label)}</span>
                        <button
                          type="button"
                          class="version-chip ${t.version > 1 ? 'is-edited' : ''}"
                          data-action="open-record-history"
                          data-module="ledger"
                          data-id="${escapeHtml(t.id)}"
                        >v${t.version || 1}</button>
                      </div>
                      <div class="timeline-right">
                        <span class="timeline-amount tabular">${formatCurrency(t.cashDeposited, {
                          nonNegative: true,
                        })}</span>
                        <button
                          type="button"
                          class="icon-btn-sm"
                          data-action="edit-transaction"
                          data-id="${escapeHtml(t.id)}"
                          title="Edit cash transaction"
                        >${ICONS.edit}</button>
                      </div>
                    </div>

                    <div class="timeline-details-grid">
                      <div>
                        <span class="detail-label">Grain Varieties</span>
                        <span class="detail-val">${escapeHtml(t.grainVarieties || '—')}</span>
                      </div>
                      <div>
                        <span class="detail-label">Deposited By → To</span>
                        <span class="detail-val">${escapeHtml(t.depositedBy || '—')} → ${escapeHtml(
                  t.depositedTo || '—'
                )}</span>
                      </div>
                      <div>
                        <span class="detail-label">Total Amount / Balance Due</span>
                        <span class="detail-val tabular">
                          ${formatCurrency(t.totalAmount, { nonNegative: true })} · Due:
                          <strong class="${cleanDue > 0 ? 'text-due' : ''}">${formatCurrency(cleanDue, {
                  nonNegative: true,
                })}</strong>
                        </span>
                      </div>
                      <div>
                        <span class="detail-label">Extra Payment</span>
                        <span class="detail-val tabular ${cleanExtra > 0 ? 'text-extra' : 'muted'}">
                          ${formatCurrency(cleanExtra, { nonNegative: true })}
                        </span>
                      </div>
                    </div>
                  </article>
                `;
              })
              .join('')}
          </div>
        `
        }
      </div>
    </aside>
  `;
}
