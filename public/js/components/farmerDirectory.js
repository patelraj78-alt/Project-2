import { filterFarmers } from '../domain.js';
import {
  escapeHtml,
  formatCurrency,
  formatDate,
  formatWeight,
  getInitials,
  getStatusMeta,
  ICONS,
} from '../format.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function renderFarmerDirectoryModule(snapshot) {
  const { ui, farmers } = snapshot;

  const filtered = filterFarmers(farmers, {
    searchQuery: ui.searchQuery,
    statusFilter: ui.statusFilter,
  });

  const groupsMap = new Map();
  for (const farmer of filtered) {
    if (!groupsMap.has(farmer.letter)) {
      groupsMap.set(farmer.letter, []);
    }
    groupsMap.get(farmer.letter).push(farmer);
  }

  const availableLetters = new Set(groupsMap.keys());
  const totalBalanceDue = filtered.reduce((sum, f) => sum + Math.max(0, f.balanceDue), 0);
  const totalExtra = filtered.reduce((sum, f) => sum + Math.max(0, f.extraPayment), 0);

  return `
    <section class="module-section" aria-labelledby="directory-heading">
      <div class="module-subheader">
        <div class="module-title-wrap">
          <h1 id="directory-heading" class="module-title">Farmer Directory</h1>
          <p class="module-desc">
            Alphabetical A-to-Z index. Click any farmer to view their chronological grain supplies and cash history.
          </p>
        </div>

        <div class="module-controls">
          <div class="summary-strip">
            <div class="summary-stat">
              <span class="stat-label">Farmers</span>
              <span class="stat-value tabular">${filtered.length}</span>
            </div>
            <div class="summary-stat due">
              <span class="stat-label">Total Due</span>
              <span class="stat-value tabular">${formatCurrency(totalBalanceDue, { nonNegative: true })}</span>
            </div>
            <div class="summary-stat extra">
              <span class="stat-label">Total Extra</span>
              <span class="stat-value tabular">${formatCurrency(totalExtra, { nonNegative: true })}</span>
            </div>
          </div>
        </div>
      </div>

      <div class="alpha-rail" role="navigation" aria-label="A to Z farmer index">
        ${ALPHABET.map((letter) => {
          const hasEntries = availableLetters.has(letter);
          return `
            <button
              type="button"
              class="alpha-btn ${hasEntries ? 'is-available' : 'is-disabled'}"
              ${hasEntries ? `data-action="jump-letter" data-letter="${letter}"` : 'disabled'}
              aria-label="Jump to ${letter}"
            >${letter}</button>
          `;
        }).join('')}
      </div>

      ${
        filtered.length === 0
          ? `
        <div class="table-card empty-card">
          <div class="empty-state">
            <p class="empty-title">No farmers match the current search or filter</p>
            <p class="empty-sub">Clear filters or add a new supply or transaction to create a farmer profile.</p>
          </div>
        </div>
      `
          : `
        <div class="directory-groups">
          ${Array.from(groupsMap.entries())
            .map(
              ([letter, items]) => `
            <div class="letter-group" id="letter-group-${escapeHtml(letter)}">
              <div class="letter-heading">
                <span class="letter-badge">${escapeHtml(letter)}</span>
                <span class="letter-count">${items.length} farmer${items.length === 1 ? '' : 's'}</span>
              </div>

              <div class="directory-list">
                ${items
                  .map((farmer) => {
                    const statusMeta = getStatusMeta(farmer.status);
                    const isSelected = ui.selectedFarmerKey === farmer.key;

                    return `
                  <button
                    type="button"
                    class="farmer-card ${isSelected ? 'is-selected' : ''}"
                    data-action="open-farmer-profile"
                    data-farmer-key="${escapeHtml(farmer.key)}"
                  >
                    <div class="farmer-card-main">
                      <div class="avatar-circle">${escapeHtml(getInitials(farmer.farmerName))}</div>
                      <div class="farmer-card-identity">
                        <div class="farmer-card-name-row">
                          <span class="farmer-card-name">${escapeHtml(farmer.farmerName)}</span>
                          <span class="status-badge ${statusMeta.cls}">${escapeHtml(statusMeta.label)}</span>
                        </div>
                        <div class="farmer-card-meta">
                          <span>${farmer.suppliesCount} suppl${farmer.suppliesCount === 1 ? 'y' : 'ies'} (${formatWeight(farmer.totalSupplyWeight)})</span>
                          <span aria-hidden="true">·</span>
                          <span>${farmer.transactionsCount} deposit${farmer.transactionsCount === 1 ? '' : 's'}</span>
                          ${
                            farmer.lastActivityDate
                              ? `<span aria-hidden="true">·</span><span>Latest ${formatDate(farmer.lastActivityDate)}</span>`
                              : ''
                          }
                        </div>
                        ${
                          farmer.varieties.length > 0
                            ? `<div class="farmer-card-varieties">${farmer.varieties
                                .map((v) => `<span class="variety-chip">${escapeHtml(v)}</span>`)
                                .join('')}</div>`
                            : ''
                        }
                      </div>
                    </div>

                    <div class="farmer-card-figures">
                      <div class="figure-col">
                        <span class="figure-label">Supplied</span>
                        <span class="figure-val tabular">${formatCurrency(farmer.totalSupplyAmount)}</span>
                      </div>
                      <div class="figure-col">
                        <span class="figure-label">Deposited</span>
                        <span class="figure-val tabular">${formatCurrency(farmer.totalCashDeposited)}</span>
                      </div>
                      <div class="figure-col">
                        <span class="figure-label">Balance Due</span>
                        <span class="figure-val tabular ${farmer.balanceDue > 0 ? 'text-due' : ''}">${formatCurrency(
                          farmer.balanceDue,
                          { nonNegative: true }
                        )}</span>
                      </div>
                      <div class="figure-col">
                        <span class="figure-label">Extra Payment</span>
                        <span class="figure-val tabular ${farmer.extraPayment > 0 ? 'text-extra' : 'muted'}">${formatCurrency(
                          farmer.extraPayment,
                          { nonNegative: true }
                        )}</span>
                      </div>
                      <span class="card-chevron" aria-hidden="true">${ICONS.chevronRight}</span>
                    </div>
                  </button>
                `;
                  })
                  .join('')}
              </div>
            </div>
          `
            )
            .join('')}
        </div>
      `
      }
    </section>
  `;
}
