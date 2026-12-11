import {
  buildFarmerDirectory,
  calculateSupplyMetrics,
  isValidDecimalText,
  isValidIsoDate,
  sanitizeDecimalText,
  todayIsoDate,
} from '../ledgerEngine.js';
import { escapeHtml, formatCurrency, formatWeight } from '../formatters.js';

export function openSupplyModal(ctx, { existing = null, prefillFarmerName = '' } = {}) {
  const isEdit = Boolean(existing);
  const state = ctx.store.getState();
  const { farmers } = buildFarmerDirectory(state);

  const varietySet = new Set();
  for (const s of state.supplies) {
    if (!s.archived && s.productVariety) varietySet.add(s.productVariety);
  }

  const farmerOptions = farmers
    .map((f) => `<option value="${escapeHtml(f.name)}"></option>`)
    .join('');
  const varietyOptions = Array.from(varietySet)
    .sort((a, b) => a.localeCompare(b))
    .map((v) => `<option value="${escapeHtml(v)}"></option>`)
    .join('');

  // Rule: No pre-filled default input values in add mode; only Date defaults to today
  const initDate = existing ? existing.date : todayIsoDate();
  const initFarmer = existing ? existing.farmerName : prefillFarmerName || '';
  const initVehicle = existing ? existing.vehicleNumber : '';
  const initVariety = existing ? existing.productVariety : '';
  const initPacket = existing ? (existing.packet > 0 ? String(existing.packet) : '') : '';
  const initWpp = existing
    ? existing.weightPerPacket > 0
      ? String(existing.weightPerPacket)
      : ''
    : '';
  const initExtra = existing ? (existing.extraKg > 0 ? String(existing.extraKg) : '') : '';
  const initPrice = existing ? String(existing.price) : '';

  const initMetrics = calculateSupplyMetrics({
    packet: initPacket,
    weightPerPacket: initWpp,
    extraKg: initExtra,
    price: initPrice,
  });

  ctx.openModal(`
    <div class="modal-header">
      <h2 class="modal-title">${isEdit ? 'Edit Supply Entry' : 'Add Supply Entry'}</h2>
      <button type="button" class="close-btn" id="sf-close-btn" aria-label="Close">×</button>
    </div>
    <form id="supply-modal-form" novalidate>
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-field">
            <label class="form-label" for="sf-date">Date *</label>
            <input id="sf-date" class="input num" type="date" required value="${escapeHtml(initDate)}" />
          </div>

          <div class="form-field">
            <label class="form-label" for="sf-farmer">Farmer Name *</label>
            <input
              id="sf-farmer"
              class="input"
              type="text"
              list="sf-farmers-list"
              required
              autocomplete="off"
              value="${escapeHtml(initFarmer)}"
            />
            <datalist id="sf-farmers-list">${farmerOptions}</datalist>
          </div>

          <div class="form-field">
            <label class="form-label" for="sf-vehicle">Vehicle Number</label>
            <input
              id="sf-vehicle"
              class="input"
              type="text"
              autocomplete="off"
              value="${escapeHtml(initVehicle)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="sf-variety">Product Variety *</label>
            <input
              id="sf-variety"
              class="input"
              type="text"
              list="sf-varieties-list"
              required
              autocomplete="off"
              value="${escapeHtml(initVariety)}"
            />
            <datalist id="sf-varieties-list">${varietyOptions}</datalist>
          </div>

          <div class="form-field">
            <label class="form-label" for="sf-packet">Packet</label>
            <input
              id="sf-packet"
              class="input num"
              type="text"
              inputmode="decimal"
              pattern="^\\d*(\\.\\d+)?$"
              autocomplete="off"
              value="${escapeHtml(initPacket)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="sf-wpp">Weight / Packet (kg)</label>
            <input
              id="sf-wpp"
              class="input num"
              type="text"
              inputmode="decimal"
              pattern="^\\d*(\\.\\d+)?$"
              autocomplete="off"
              value="${escapeHtml(initWpp)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="sf-extra">Extra KG</label>
            <input
              id="sf-extra"
              class="input num"
              type="text"
              inputmode="decimal"
              pattern="^\\d*(\\.\\d+)?$"
              autocomplete="off"
              value="${escapeHtml(initExtra)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="sf-price">Price (₹ / kg) *</label>
            <input
              id="sf-price"
              class="input num"
              type="text"
              inputmode="decimal"
              pattern="^\\d*(\\.\\d+)?$"
              required
              autocomplete="off"
              value="${escapeHtml(initPrice)}"
            />
          </div>

          <div class="readonly-metrics" aria-live="polite">
            <div>
              <div class="readonly-item-label">Total Weight (Auto-Calculated)</div>
              <div class="readonly-item-val num" id="sf-calc-weight">${formatWeight(initMetrics.totalWeight)}</div>
            </div>
            <div>
              <div class="readonly-item-label">Total Amount (Total Weight × Price)</div>
              <div class="readonly-item-val num" id="sf-calc-amount">${formatCurrency(initMetrics.totalAmount)}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn" id="sf-cancel-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Save Entry'}</button>
      </div>
    </form>
  `);

  const dateEl = document.getElementById('sf-date');
  const farmerEl = document.getElementById('sf-farmer');
  const vehicleEl = document.getElementById('sf-vehicle');
  const varietyEl = document.getElementById('sf-variety');
  const packetEl = document.getElementById('sf-packet');
  const wppEl = document.getElementById('sf-wpp');
  const extraEl = document.getElementById('sf-extra');
  const priceEl = document.getElementById('sf-price');
  const weightOutEl = document.getElementById('sf-calc-weight');
  const amountOutEl = document.getElementById('sf-calc-amount');

  function updateCalculatedPreview() {
    const metrics = calculateSupplyMetrics({
      packet: packetEl.value,
      weightPerPacket: wppEl.value,
      extraKg: extraEl.value,
      price: priceEl.value,
    });
    weightOutEl.textContent = formatWeight(metrics.totalWeight);
    amountOutEl.textContent = formatCurrency(metrics.totalAmount);
  }

  for (const numInput of [packetEl, wppEl, extraEl, priceEl]) {
    numInput.addEventListener('input', () => {
      const cleaned = sanitizeDecimalText(numInput.value);
      if (numInput.value !== cleaned) {
        numInput.value = cleaned;
      }
      updateCalculatedPreview();
    });
  }

  document.getElementById('sf-close-btn').addEventListener('click', ctx.closeModal);
  document.getElementById('sf-cancel-btn').addEventListener('click', ctx.closeModal);

  document.getElementById('supply-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const dateVal = dateEl.value.trim();
    const farmerName = farmerEl.value.trim();
    const productVariety = varietyEl.value.trim();

    if (!isValidIsoDate(dateVal)) {
      ctx.toast('Please enter a valid date', true);
      dateEl.focus();
      return;
    }
    if (!farmerName) {
      ctx.toast('Farmer Name is required', true);
      farmerEl.focus();
      return;
    }
    if (!productVariety) {
      ctx.toast('Product Variety is required', true);
      varietyEl.focus();
      return;
    }

    for (const [el, label] of [
      [packetEl, 'Packet'],
      [wppEl, 'Weight / Packet'],
      [extraEl, 'Extra KG'],
      [priceEl, 'Price'],
    ]) {
      if (!isValidDecimalText(el.value)) {
        ctx.toast(`${label} must be a valid non-negative number`, true);
        el.focus();
        return;
      }
    }

    if (
      packetEl.value.trim() === '' &&
      wppEl.value.trim() === '' &&
      extraEl.value.trim() === ''
    ) {
      ctx.toast('Enter Packet & Weight / Packet or Extra KG', true);
      packetEl.focus();
      return;
    }

    if (priceEl.value.trim() === '') {
      ctx.toast('Price is required', true);
      priceEl.focus();
      return;
    }

    const payload = {
      date: dateVal,
      farmerName,
      vehicleNumber: vehicleEl.value.trim(),
      productVariety,
      packet: packetEl.value,
      weightPerPacket: wppEl.value,
      extraKg: extraEl.value,
      price: priceEl.value,
    };

    try {
      if (isEdit) {
        await ctx.store.updateSupply(existing.id, payload);
        ctx.toast(`Updated ${farmerName} (v${existing.version + 1})`);
      } else {
        await ctx.store.addSupply(payload);
        ctx.toast(`Added supply entry for ${farmerName}`);
      }
      ctx.closeModal();
      ctx.onDataChanged();
    } catch (err) {
      ctx.toast(err.message || 'Failed to save supply entry', true);
    }
  });
}
