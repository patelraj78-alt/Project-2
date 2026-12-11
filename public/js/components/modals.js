import {
  computeSupplyMetrics,
  computeCashMetrics,
  normalizeFarmerKey,
} from '../domain.js';
import {
  escapeHtml,
  formatCurrency,
  formatWeight,
  ICONS,
} from '../format.js';

const DEFAULT_DATE = '2026-12-11';

function collectSuggestions(snapshot) {
  const farmerNames = snapshot.farmers.map((f) => f.farmerName);
  const varietiesSet = new Set([
    'Sharbati Wheat',
    'Lokwan Wheat',
    'Basmati 1121',
    'Soybean JS-335',
    'Yellow Maize',
    'Chana Kabuli',
    'Mustard Bold',
  ]);

  for (const s of snapshot.data.supplies) {
    if (!s.deleted && s.productVariety) varietiesSet.add(s.productVariety);
  }

  return {
    farmerNames,
    varieties: Array.from(varietiesSet).sort(),
  };
}

function sanitizeNumericInput(el, { allowDecimal = true } = {}) {
  const raw = String(el.value || '');
  const cleaned = allowDecimal
    ? raw.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1')
    : raw.replace(/[^0-9]/g, '');
  if (cleaned !== raw) {
    el.value = cleaned;
  }
}

export function renderModals(snapshot) {
  const { data, ui, farmerMap } = snapshot;
  const suggestions = collectSuggestions(snapshot);

  if (ui.supplyModal) {
    const isEdit = ui.supplyModal.mode === 'edit';
    const record = isEdit ? data.supplies.find((s) => s.id === ui.supplyModal.recordId) : null;
    if (isEdit && !record) return '';
    const prefillFarmer = ui.supplyModal.prefillFarmer || '';

    const initial = record || {
      date: DEFAULT_DATE,
      farmerName: prefillFarmer,
      vehicleNumber: '',
      productVariety: '',
      packet: '',
      weightPerPacket: '',
      extraKg: '',
      price: '',
    };

    const preview = computeSupplyMetrics(initial);

    return `
      <div class="modal-backdrop" data-action="close-modals" aria-hidden="true"></div>
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="supply-modal-title">
        <div class="modal-header">
          <div>
            <h2 id="supply-modal-title" class="modal-title">${isEdit ? 'Edit Supply Entry' : 'Add Farmer Supply Entry'}</h2>
            <p class="modal-subtitle">
              ${
                isEdit
                  ? `Editing v${record.version} · Saving creates v${(record.version || 1) + 1}`
                  : 'Total Weight auto-calculates from packets + extra kg.'
              }
            </p>
          </div>
          <button type="button" class="icon-btn" data-action="close-modals" aria-label="Close modal">${ICONS.close}</button>
        </div>

        <form id="supply-form" class="modal-form" data-edit-id="${isEdit ? escapeHtml(record.id) : ''}">
          <div class="form-grid">
            <label class="field">
              <span class="field-label">Date</span>
              <input type="date" name="date" required value="${escapeHtml(initial.date)}" />
            </label>

            <label class="field">
              <span class="field-label">Farmer Name</span>
              <input
                type="text"
                name="farmerName"
                list="farmer-suggestions"
                required
                placeholder="e.g. Ramesh Kumar"
                value="${escapeHtml(initial.farmerName)}"
                autocomplete="off"
              />
            </label>

            <label class="field">
              <span class="field-label">Vehicle Number</span>
              <input
                type="text"
                name="vehicleNumber"
                required
                placeholder="e.g. GJ-03-AT-4821"
                value="${escapeHtml(initial.vehicleNumber)}"
                style="text-transform: uppercase"
                autocomplete="off"
              />
            </label>

            <label class="field">
              <span class="field-label">Product Variety</span>
              <input
                type="text"
                name="productVariety"
                list="variety-suggestions"
                required
                placeholder="e.g. Sharbati Wheat"
                value="${escapeHtml(initial.productVariety)}"
                autocomplete="off"
              />
            </label>

            <label class="field">
              <span class="field-label">Packet (Bags)</span>
              <input
                type="text"
                inputmode="numeric"
                pattern="^[0-9]+$"
                name="packet"
                required
                placeholder="0"
                value="${initial.packet === '' ? '' : Number(initial.packet)}"
                autocomplete="off"
              />
            </label>

            <label class="field">
              <span class="field-label">Weight per Packet (kg)</span>
              <input
                type="text"
                inputmode="decimal"
                pattern="^[0-9]+(\\.[0-9]{1,2})?$"
                name="weightPerPacket"
                required
                placeholder="50"
                value="${initial.weightPerPacket === '' ? '' : Number(initial.weightPerPacket)}"
                autocomplete="off"
              />
            </label>

            <label class="field">
              <span class="field-label">Extra KG</span>
              <input
                type="text"
                inputmode="decimal"
                pattern="^[0-9]*(\\.[0-9]{1,2})?$"
                name="extraKg"
                placeholder="0"
                value="${initial.extraKg === '' ? '' : Number(initial.extraKg)}"
                autocomplete="off"
              />
            </label>

            <div class="field">
              <span class="field-label">Total Weight (kg)</span>
              <div id="supply-total-weight-display" class="readonly-metric tabular">
                ${formatWeight(preview.totalWeight)}
              </div>
            </div>

            <label class="field field-span-2">
              <span class="field-label">Price (per kg)</span>
              <input
                type="text"
                inputmode="decimal"
                pattern="^[0-9]+(\\.[0-9]{1,2})?$"
                name="price"
                required
                placeholder="0.00"
                value="${initial.price === '' ? '' : Number(initial.price)}"
                autocomplete="off"
              />
            </label>

            <div class="calc-preview-card">
              <div>
                <div class="calc-preview-label">Auto-Calculated Total Amount</div>
                <div id="supply-formula-hint" class="calc-preview-sub tabular">
                  ${formatWeight(preview.totalWeight)} × ${formatCurrency(preview.price)}
                </div>
              </div>
              <div id="supply-total-preview" class="calc-preview-amount tabular">
                ${formatCurrency(preview.totalAmount)}
              </div>
            </div>
          </div>

          <div class="modal-footer">
            <div class="modal-footer-left">
              ${
                isEdit
                  ? `
                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  data-action="open-record-history"
                  data-module="supply"
                  data-id="${escapeHtml(record.id)}"
                >${ICONS.history} Version History (v${record.version})</button>
                <button
                  type="button"
                  class="btn btn-danger-ghost btn-sm"
                  data-action="archive-supply"
                  data-id="${escapeHtml(record.id)}"
                >${ICONS.trash} Archive</button>
              `
                  : ''
              }
            </div>

            <div class="modal-footer-right">
              <button type="button" class="btn btn-ghost" data-action="close-modals">Cancel</button>
              <button type="submit" class="btn btn-primary">${isEdit ? 'Save Version' : 'Add Entry'}</button>
            </div>
          </div>
        </form>

        <datalist id="farmer-suggestions">
          ${suggestions.farmerNames.map((n) => `<option value="${escapeHtml(n)}"></option>`).join('')}
        </datalist>
        <datalist id="variety-suggestions">
          ${suggestions.varieties.map((v) => `<option value="${escapeHtml(v)}"></option>`).join('')}
        </datalist>
      </div>
    `;
  }

  if (ui.transactionModal) {
    const isEdit = ui.transactionModal.mode === 'edit';
    const record = isEdit
      ? data.transactions.find((t) => t.id === ui.transactionModal.recordId)
      : null;
    if (isEdit && !record) return '';

    const prefillFarmer = ui.transactionModal.prefillFarmer || '';
    const prefillFarmerProfile = prefillFarmer
      ? farmerMap.get(normalizeFarmerKey(prefillFarmer))
      : null;

    const initial = record || {
      date: DEFAULT_DATE,
      farmerName: prefillFarmer,
      grainVarieties: prefillFarmerProfile ? prefillFarmerProfile.varieties.join(', ') : '',
      totalAmount:
        prefillFarmerProfile && prefillFarmerProfile.balanceDue > 0
          ? prefillFarmerProfile.balanceDue
          : '',
      depositedBy: '',
      depositedTo: '',
      cashDeposited: '',
      isExtraOverridden: false,
      manualExtraPayment: null,
    };

    const preview = computeCashMetrics(initial);

    return `
      <div class="modal-backdrop" data-action="close-modals" aria-hidden="true"></div>
      <div class="modal-dialog" role="dialog" aria-modal="true" aria-labelledby="tx-modal-title">
        <div class="modal-header">
          <div>
            <h2 id="tx-modal-title" class="modal-title">${isEdit ? 'Edit Cash Transaction' : 'New Cash Transaction'}</h2>
            <p class="modal-subtitle">
              ${
                isEdit
                  ? `Editing v${record.version} · Saving creates v${(record.version || 1) + 1}`
                  : 'Balance Due never shows minus signs; excess deposits populate Extra Payment.'
              }
            </p>
          </div>
          <button type="button" class="icon-btn" data-action="close-modals" aria-label="Close modal">${ICONS.close}</button>
        </div>

        <form id="transaction-form" class="modal-form" data-edit-id="${isEdit ? escapeHtml(record.id) : ''}" data-is-edit="${isEdit ? '1' : '0'}">
          <div class="form-grid">
            <label class="field">
              <span class="field-label">Date</span>
              <input type="date" name="date" required value="${escapeHtml(initial.date)}" />
            </label>

            <label class="field">
              <span class="field-label">Farmer Name</span>
              <input
                type="text"
                name="farmerName"
                list="farmer-suggestions"
                required
                placeholder="Select or enter farmer name"
                value="${escapeHtml(initial.farmerName)}"
                autocomplete="off"
              />
            </label>

            <div id="farmer-ledger-hint" class="farmer-ledger-hint ${prefillFarmerProfile ? '' : 'is-hidden'}">
              ${
                prefillFarmerProfile
                  ? `Supply total: ${formatCurrency(prefillFarmerProfile.totalSupplyAmount)} · Paid: ${formatCurrency(
                      prefillFarmerProfile.totalCashDeposited
                    )} · Remaining due: ${formatCurrency(prefillFarmerProfile.balanceDue, {
                      nonNegative: true,
                    })}`
                  : ''
              }
            </div>

            <label class="field field-span-2">
              <span class="field-label">Grain Varieties</span>
              <input
                type="text"
                name="grainVarieties"
                required
                placeholder="e.g. Sharbati Wheat, Chana Kabuli"
                value="${escapeHtml(initial.grainVarieties)}"
                autocomplete="off"
              />
            </label>

            <label class="field">
              <span class="field-label">Total Amount (₹)</span>
              <input
                type="text"
                inputmode="decimal"
                pattern="^[0-9]+(\\.[0-9]{1,2})?$"
                name="totalAmount"
                required
                placeholder="0.00"
                value="${initial.totalAmount === '' ? '' : Number(initial.totalAmount)}"
                autocomplete="off"
              />
            </label>

            <label class="field">
              <span class="field-label">Cash Deposited (₹)</span>
              <input
                type="text"
                inputmode="decimal"
                pattern="^[0-9]+(\\.[0-9]{1,2})?$"
                name="cashDeposited"
                required
                placeholder="0.00"
                value="${initial.cashDeposited === '' ? '' : Number(initial.cashDeposited)}"
                autocomplete="off"
              />
            </label>

            <label class="field">
              <span class="field-label">Deposited By</span>
              <input
                type="text"
                name="depositedBy"
                required
                placeholder="Enter depositor name"
                value="${escapeHtml(initial.depositedBy)}"
                autocomplete="off"
              />
            </label>

            <label class="field">
              <span class="field-label">Deposited To</span>
              <input
                type="text"
                name="depositedTo"
                required
                placeholder="Enter recipient / account"
                value="${escapeHtml(initial.depositedTo)}"
                autocomplete="off"
              />
            </label>

            <div class="field">
              <span class="field-label">Balance Due (No minus sign)</span>
              <div id="tx-balance-preview" class="readonly-metric tabular ${preview.balanceDue > 0 ? 'is-due' : ''}">
                ${formatCurrency(preview.balanceDue, { nonNegative: true })}
              </div>
            </div>

            <label class="field">
              <span class="field-label">Extra Payment (Separate Field)</span>
              <input
                type="text"
                inputmode="decimal"
                pattern="^[0-9]*(\\.[0-9]{1,2})?$"
                name="extraPaymentInput"
                data-manual="${preview.isExtraOverridden ? '1' : '0'}"
                placeholder="0.00"
                value="${preview.extraPayment > 0 || isEdit ? preview.extraPayment : ''}"
                autocomplete="off"
              />
            </label>
          </div>

          <div class="modal-footer">
            <div class="modal-footer-left">
              ${
                isEdit
                  ? `
                <button
                  type="button"
                  class="btn btn-ghost btn-sm"
                  data-action="open-record-history"
                  data-module="ledger"
                  data-id="${escapeHtml(record.id)}"
                >${ICONS.history} Version History (v${record.version})</button>
                <button
                  type="button"
                  class="btn btn-danger-ghost btn-sm"
                  data-action="archive-transaction"
                  data-id="${escapeHtml(record.id)}"
                >${ICONS.trash} Archive</button>
              `
                  : ''
              }
            </div>

            <div class="modal-footer-right">
              <button type="button" class="btn btn-ghost" data-action="close-modals">Cancel</button>
              <button type="submit" class="btn btn-primary">${isEdit ? 'Save Version' : 'Record Transaction'}</button>
            </div>
          </div>
        </form>

        <datalist id="farmer-suggestions">
          ${suggestions.farmerNames.map((n) => `<option value="${escapeHtml(n)}"></option>`).join('')}
        </datalist>
      </div>
    `;
  }

  return '';
}

/**
 * Attaches live input calculation handlers without re-rendering the form DOM,
 * preserving keyboard focus and cursor position cleanly.
 */
export function wireModalEvents(modalRoot, snapshot) {
  const supplyForm = modalRoot.querySelector('#supply-form');
  if (supplyForm) {
    const packetEl = supplyForm.elements.packet;
    const wtEl = supplyForm.elements.weightPerPacket;
    const extraEl = supplyForm.elements.extraKg;
    const priceEl = supplyForm.elements.price;
    const totalWeightDisplayEl = supplyForm.querySelector('#supply-total-weight-display');
    const formulaEl = supplyForm.querySelector('#supply-formula-hint');
    const totalPreviewEl = supplyForm.querySelector('#supply-total-preview');

    const updatePreview = () => {
      sanitizeNumericInput(packetEl, { allowDecimal: false });
      sanitizeNumericInput(wtEl, { allowDecimal: true });
      sanitizeNumericInput(extraEl, { allowDecimal: true });
      sanitizeNumericInput(priceEl, { allowDecimal: true });

      const metrics = computeSupplyMetrics({
        packet: packetEl.value,
        weightPerPacket: wtEl.value,
        extraKg: extraEl.value,
        price: priceEl.value,
      });

      totalWeightDisplayEl.textContent = formatWeight(metrics.totalWeight);
      formulaEl.textContent = `${formatWeight(metrics.totalWeight)} × ${formatCurrency(metrics.price)}`;
      totalPreviewEl.textContent = formatCurrency(metrics.totalAmount);
    };

    [packetEl, wtEl, extraEl, priceEl].forEach((el) =>
      el.addEventListener('input', updatePreview)
    );
  }

  const txForm = modalRoot.querySelector('#transaction-form');
  if (txForm) {
    const isEdit = txForm.dataset.isEdit === '1';
    const farmerEl = txForm.elements.farmerName;
    const varietiesEl = txForm.elements.grainVarieties;
    const totalEl = txForm.elements.totalAmount;
    const cashEl = txForm.elements.cashDeposited;
    const extraInputEl = txForm.elements.extraPaymentInput;
    const balancePreviewEl = txForm.querySelector('#tx-balance-preview');
    const hintEl = txForm.querySelector('#farmer-ledger-hint');

    let userEditedVarieties = Boolean(varietiesEl.value.trim());
    let userEditedTotal = Boolean(totalEl.value.trim());

    varietiesEl.addEventListener('input', () => {
      userEditedVarieties = true;
    });
    totalEl.addEventListener('input', () => {
      userEditedTotal = true;
    });

    const updateCashPreview = (source) => {
      sanitizeNumericInput(totalEl, { allowDecimal: true });
      sanitizeNumericInput(cashEl, { allowDecimal: true });
      sanitizeNumericInput(extraInputEl, { allowDecimal: true });

      if (source === 'extraInput') {
        extraInputEl.dataset.manual = extraInputEl.value.trim() === '' ? '0' : '1';
      }

      const isManualExtra = extraInputEl.dataset.manual === '1';
      const metrics = computeCashMetrics({
        totalAmount: totalEl.value,
        cashDeposited: cashEl.value,
        isExtraOverridden: isManualExtra,
        manualExtraPayment: extraInputEl.value,
      });

      if (!isManualExtra && source !== 'extraInput') {
        extraInputEl.value = metrics.autoExtraPayment > 0 ? metrics.autoExtraPayment : '';
      }

      balancePreviewEl.textContent = formatCurrency(metrics.balanceDue, { nonNegative: true });
      balancePreviewEl.classList.toggle('is-due', metrics.balanceDue > 0);
    };

    farmerEl.addEventListener('input', () => {
      const profile = snapshot.farmerMap.get(normalizeFarmerKey(farmerEl.value));
      if (profile) {
        hintEl.classList.remove('is-hidden');
        hintEl.textContent = `Supply total: ${formatCurrency(profile.totalSupplyAmount)} · Paid: ${formatCurrency(
          profile.totalCashDeposited
        )} · Remaining due: ${formatCurrency(profile.balanceDue, { nonNegative: true })}`;

        if (!isEdit) {
          if (!userEditedVarieties && profile.varieties.length > 0) {
            varietiesEl.value = profile.varieties.join(', ');
          }
          if (!userEditedTotal && profile.balanceDue > 0) {
            totalEl.value = profile.balanceDue;
            updateCashPreview('prefill');
          }
        }
      } else {
        hintEl.classList.add('is-hidden');
      }
    });

    [totalEl, cashEl].forEach((el) =>
      el.addEventListener('input', () => updateCashPreview('amounts'))
    );
    extraInputEl.addEventListener('input', () => updateCashPreview('extraInput'));
  }
}
