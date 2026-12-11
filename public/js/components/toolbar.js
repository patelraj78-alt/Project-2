import { STATUS_FILTERS, matchesSearch, normalizeFarmerKey } from '../domain.js';
import { escapeHtml } from '../format.js';

function getModuleStatusCounts(snapshot) {
  const { data, ui, farmers, farmerMap } = snapshot;
  const q = ui.searchQuery || '';

  if (ui.activeModule === 'ledger') {
    const items = data.transactions.filter((t) => !t.deleted && matchesSearch(t.farmerName, q));
    return {
      all: items.length,
      balance_due: items.filter((t) => t.status === STATUS_FILTERS.BALANCE_DUE).length,
      settled: items.filter((t) => t.status === STATUS_FILTERS.SETTLED).length,
      extra_payment: items.filter((t) => t.status === STATUS_FILTERS.EXTRA_PAYMENT).length,
    };
  }

  if (ui.activeModule === 'directory') {
    const items = farmers.filter((f) => matchesSearch(f.farmerName, q));
    return {
      all: items.length,
      balance_due: items.filter((f) => f.status === STATUS_FILTERS.BALANCE_DUE).length,
      settled: items.filter((f) => f.status === STATUS_FILTERS.SETTLED).length,
      extra_payment: items.filter((f) => f.status === STATUS_FILTERS.EXTRA_PAYMENT).length,
    };
  }

  // Supply module: count supplies grouped by farmer's current settlement status
  const supplies = data.supplies.filter((s) => !s.deleted && matchesSearch(s.farmerName, q));
  return {
    all: supplies.length,
    balance_due: supplies.filter(
      (s) => farmerMap.get(normalizeFarmerKey(s.farmerName))?.status === STATUS_FILTERS.BALANCE_DUE
    ).length,
    settled: supplies.filter(
      (s) => farmerMap.get(normalizeFarmerKey(s.farmerName))?.status === STATUS_FILTERS.SETTLED
    ).length,
    extra_payment: supplies.filter(
      (s) => farmerMap.get(normalizeFarmerKey(s.farmerName))?.status === STATUS_FILTERS.EXTRA_PAYMENT
    ).length,
  };
}

export function renderToolbarFilters(snapshot) {
  const { ui } = snapshot;
  const counts = getModuleStatusCounts(snapshot);

  const filters = [
    { id: STATUS_FILTERS.ALL, label: 'All', count: counts.all },
    { id: STATUS_FILTERS.BALANCE_DUE, label: 'Balance Due', count: counts.balance_due, tone: 'due' },
    { id: STATUS_FILTERS.SETTLED, label: 'Settled', count: counts.settled, tone: 'settled' },
    { id: STATUS_FILTERS.EXTRA_PAYMENT, label: 'Extra Payment', count: counts.extra_payment, tone: 'extra' },
  ];

  return `
    <div class="filter-pills" role="tablist" aria-label="Filter by payment status">
      ${filters
        .map(
          (f) => `
        <button
          type="button"
          class="filter-pill ${f.tone ? `tone-${f.tone}` : ''} ${ui.statusFilter === f.id ? 'is-active' : ''}"
          data-action="set-status-filter"
          data-filter="${f.id}"
          role="tab"
          aria-selected="${ui.statusFilter === f.id ? 'true' : 'false'}"
        >
          <span>${escapeHtml(f.label)}</span>
          <span class="filter-count">${f.count}</span>
        </button>
      `
        )
        .join('')}
    </div>
  `;
}
