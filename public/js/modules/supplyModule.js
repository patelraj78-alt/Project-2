import {
  SUPPLY_SORT_OPTIONS,
  buildFarmerDirectory,
  countStatuses,
  normalizeFarmerKey,
  round2,
  round3,
  sortSupplies,
} from '../ledgerEngine.js';
import {
  escapeHtml,
  formatCurrency,
  formatDate,
  formatNumber,
  formatWeight,
} from '../formatters.js';

export function createSupplyModule(ctx) {
  let sortBy = 'date-desc';

  function getSearchFiltered(state, search) {
    const q = normalizeFarmerKey(search);
    return state.supplies.filter((row) => {
      if (row.archived) return false;
      if (!q) return true;
      return normalizeFarmerKey(row.farmerName).includes(q);
    });
  }

  function getStatusForSupply(row, byKey) {
    const farmer = byKey.get(normalizeFarmerKey(row.farmerName));
    return farmer ? farmer.status : 'due';
  }

  function getStatusCounts(state, search) {
    const { byKey } = buildFarmerDirectory(state);
    const matching = getSearchFiltered(state, search);
    return countStatuses(matching, (row) => getStatusForSupply(row, byKey));
  }

  function render(container, state, { search = '', status = 'all' } = {}) {
    const { byKey } = buildFarmerDirectory(state);
    const searchFiltered = getSearchFiltered(state, search);

    const statusFiltered = searchFiltered.filter((row) => {
      if (status === 'all') return true;
      return getStatusForSupply(row, byKey) === status;
    });

    const rows = sortSupplies(statusFiltered, sortBy);

    const totalPackets = round3(rows.reduce((acc, r) => acc + r.packet, 0));
    const totalWeight = round3(rows.reduce((acc, r) => acc + r.totalWeight, 0));
    const totalAmount = round2(rows.reduce((acc, r) => acc + r.totalAmount, 0));

    const sortOptionsHtml = SUPPLY_SORT_OPTIONS.map(
      (opt) =>
        `<option value="${opt.value}" ${sortBy === opt.value ? 'selected' : ''}>${escapeHtml(opt.label)}</option>`
    ).join('');

    const rowsHtml = rows.length
      ? rows
          .map((row) => {
            const pktText = row.packet > 0 ? formatNumber(row.packet) : '—';
            const wppText = row.weightPerPacket > 0 ? formatWeight(row.weightPerPacket) : '—';
            const extraText =
              row.extraKg > 0
                ? formatWeight(row.extraKg)
                : row.packet > 0 || row.weightPerPacket > 0
                  ? '0 kg'
                  : '—';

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
                      <button type="button" class="row-text-btn edit-supply-btn" data-id="${escapeHtml(row.id)}">Edit</button>
                      <button type="button" class="row-text-btn archive archive-supply-btn" data-id="${escapeHtml(row.id)}">Archive</button>
                    </div>
                  </div>
                </td>
                <td class="num cell-muted">${escapeHtml(row.vehicleNumber || '—')}</td>
                <td>${escapeHtml(row.productVariety)}</td>
                <td class="td-right num">${pktText}</td>
                <td class="td-right num">${wppText}</td>
                <td class="td-right num">${extraText}</td>
                <td class="td-right num cell-strong">${formatWeight(row.totalWeight)}</td>
                <td class="td-right num">${formatCurrency(row.price)}</td>
                <td class="td-right num cell-strong">${formatCurrency(row.totalAmount)}</td>
              </tr>
            `;
          })
          .join('')
      : `
        <tr>
          <td colspan="10" class="empty-state">
            No Farmer Supply entries match the current filters.
          </td>
        </tr>
      `;

    container.innerHTML = `
      <div class="module-bar">
        <div class="module-heading-group">
          <h1 class="module-title">Farmer Supply</h1>
          <span class="module-caption num">${rows.length} showing</span>
        </div>
        <div class="sort-control">
          <label class="sort-label" for="supply-sort-select">Sort by</label>
          <select id="supply-sort-select" class="select">${sortOptionsHtml}</select>
        </div>
      </div>

      <div class="summary-strip">
        <div class="summary-card">
          <div class="summary-label">Entries</div>
          <div class="summary-value num">${formatNumber(rows.length)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">Packets</div>
          <div class="summary-value num">${formatNumber(totalPackets)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">Total Weight</div>
          <div class="summary-value num">${formatWeight(totalWeight)}</div>
        </div>
        <div class="summary-card">
          <div class="summary-label">Total Amount</div>
          <div class="summary-value num">${formatCurrency(totalAmount)}</div>
        </div>
      </div>

      <div class="table-shell">
        <table class="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Farmer Name</th>
              <th>Vehicle Number</th>
              <th>Product Variety</th>
              <th class="th-right">Packet</th>
              <th class="th-right">Weight / Packet</th>
              <th class="th-right">Extra KG</th>
              <th class="th-right">Total Weight</th>
              <th class="th-right">Price</th>
              <th class="th-right">Total Amount</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    document.getElementById('supply-sort-select')?.addEventListener('change', (e) => {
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
          module: 'supply',
          recordId: btn.getAttribute('data-open-version'),
        });
      });
    });

    container.querySelectorAll('.edit-supply-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const entry = ctx.store.getState().supplies.find((r) => r.id === id);
        if (entry) ctx.openSupplyModal({ existing: entry });
      });
    });

    container.querySelectorAll('.archive-supply-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        const entry = ctx.store.getState().supplies.find((r) => r.id === id);
        if (!entry) return;
        if (!window.confirm(`Archive supply entry for ${entry.farmerName} (${entry.productVariety})?`)) {
          return;
        }
        try {
          await ctx.store.archiveSupply(id);
          ctx.toast(`Archived supply entry for ${entry.farmerName}`);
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
