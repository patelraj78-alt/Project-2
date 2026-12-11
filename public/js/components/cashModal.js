import {
  buildFarmerDirectory,
  calculateCashMetrics,
  cleanZero,
  isValidDecimalText,
  isValidIsoDate,
  normalizeFarmerKey,
  parseNonNegativeNumber,
  round2,
  sanitizeDecimalText,
  todayIsoDate,
} from '../ledgerEngine.js';
import { escapeHtml, formatCurrency } from '../formatters.js';

export function openCashModal(ctx, { existing = null, prefillFarmerName = '' } = {}) {
  const isEdit = Boolean(existing);
  const state = ctx.store.getState();
  const { farmers, byKey } = buildFarmerDirectory(state);

  const farmerOptions = farmers
    .map((f) => `<option value="${escapeHtml(f.name)}"></option>`)
    .join('');

  // Rule: No pre-filled default input values in add mode; only Date defaults to today
  const initDate = existing ? existing.date : todayIsoDate();
  const initFarmer = existing ? existing.farmerName : prefillFarmerName || '';
  const initVarieties = existing ? existing.grainVarieties : '';
  const initTotal = existing ? String(existing.totalAmount) : '';
  const initCash = existing ? String(existing.cashDeposited) : '';
  const initExtra = existing ? (existing.extraPayment > 0 ? String(existing.extraPayment) : '') : '';
  const initBy = existing ? existing.depositedBy : '';
  const initTo = existing ? existing.depositedTo : '';

  const initMetrics = calculateCashMetrics({
    totalAmount: initTotal,
    cashDeposited: initCash,
    extraPaymentInput: initExtra,
    extraManuallyEdited: isEdit && Number(existing?.extraPayment || 0) > 0,
  });

  ctx.openModal(`
    <div class="modal-header">
      <h2 class="modal-title">${isEdit ? 'Edit Cash Transaction' : 'New Cash Transaction'}</h2>
      <button type="button" class="close-btn" id="cf-close-btn" aria-label="Close">×</button>
    </div>
    <form id="cash-modal-form" novalidate>
      <div class="modal-body">
        <div id="cf-smart-lookup" class="smart-lookup-card hidden"></div>

        <div class="form-grid">
          <div class="form-field">
            <label class="form-label" for="cf-date">Date *</label>
            <input id="cf-date" class="input num" type="date" required value="${escapeHtml(initDate)}" />
          </div>

          <div class="form-field">
            <label class="form-label" for="cf-farmer">Farmer Name *</label>
            <input
              id="cf-farmer"
              class="input"
              type="text"
              list="cf-farmers-list"
              required
              autocomplete="off"
              value="${escapeHtml(initFarmer)}"
            />
            <datalist id="cf-farmers-list">${farmerOptions}</datalist>
          </div>

          <div class="form-field form-field-full">
            <label class="form-label" for="cf-varieties">Grain Varieties</label>
            <input
              id="cf-varieties"
              class="input"
              type="text"
              autocomplete="off"
              value="${escapeHtml(initVarieties)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="cf-total">Total Amount (₹) *</label>
            <input
              id="cf-total"
              class="input num"
              type="text"
              inputmode="decimal"
              pattern="^\\d*(\\.\\d+)?$"
              required
              autocomplete="off"
              value="${escapeHtml(initTotal)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="cf-cash">Cash Deposited (₹) *</label>
            <input
              id="cf-cash"
              class="input num"
              type="text"
              inputmode="decimal"
              pattern="^\\d*(\\.\\d+)?$"
              required
              autocomplete="off"
              value="${escapeHtml(initCash)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="cf-by">Deposited By</label>
            <input
              id="cf-by"
              class="input"
              type="text"
              autocomplete="off"
              value="${escapeHtml(initBy)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="cf-to">Deposited To</label>
            <input
              id="cf-to"
              class="input"
              type="text"
              autocomplete="off"
              value="${escapeHtml(initTo)}"
            />
          </div>

          <div class="form-field form-field-full">
            <label class="form-label" for="cf-extra">Extra Payment (₹)</label>
            <input
              id="cf-extra"
              class="input num"
              type="text"
              inputmode="decimal"
              pattern="^\\d*(\\.\\d+)?$"
              autocomplete="off"
              value="${escapeHtml(initExtra)}"
            />
          </div>

          <div class="cash-calc-strip" aria-live="polite">
            <div>
              <div class="readonly-item-label">Applied Cash Deposited</div>
              <div class="readonly-item-val num" id="cf-prev-cash">${formatCurrency(initMetrics.cashDeposited)}</div>
            </div>
            <div>
              <div class="readonly-item-label">Balance Due</div>
              <div class="readonly-item-val num" id="cf-prev-due">${formatCurrency(initMetrics.balanceDue)}</div>
            </div>
            <div>
              <div class="readonly-item-label">Extra Payment</div>
              <div class="readonly-item-val num" id="cf-prev-extra">${formatCurrency(initMetrics.extraPayment)}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn" id="cf-cancel-btn">Cancel</button>
        <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Save Transaction'}</button>
      </div>
    </form>
  `);

  const dateEl = document.getElementById('cf-date');
  const farmerEl = document.getElementById('cf-farmer');
  const varietiesEl = document.getElementById('cf-varieties');
  const totalEl = document.getElementById('cf-total');
  const cashEl = document.getElementById('cf-cash');
  const byEl = document.getElementById('cf-by');
  const toEl = document.getElementById('cf-to');
  const extraEl = document.getElementById('cf-extra');
  const lookupEl = document.getElementById('cf-smart-lookup');
  const prevCashEl = document.getElementById('cf-prev-cash');
  const prevDueEl = document.getElementById('cf-prev-due');
  const prevExtraEl = document.getElementById('cf-prev-extra');

  let extraManuallyEdited = isEdit && Number(existing?.extraPayment || 0) > 0;

  function updateCashPreview() {
    const totalNum = parseNonNegativeNumber(totalEl.value, 0);
    const cashNum = parseNonNegativeNumber(cashEl.value, 0);
    const overpayment = cleanZero(Math.max(0, round2(cashNum - totalNum)));

    if (!extraManuallyEdited) {
      extraEl.value = overpayment > 0 ? String(overpayment) : '';
    }

    const metrics = calculateCashMetrics({
      totalAmount: totalEl.value,
      cashDeposited: cashEl.value,
      extraPaymentInput: extraEl.value,
      extraManuallyEdited,
    });

    prevCashEl.textContent = formatCurrency(metrics.cashDeposited);
    prevDueEl.textContent = formatCurrency(metrics.balanceDue);
    prevExtraEl.textContent = formatCurrency(metrics.extraPayment);
  }

  function renderSmartLookup() {
    const key = normalizeFarmerKey(farmerEl.value);
    const match = key ? byKey.get(key) : null;
    if (!match) {
      lookupEl.classList.add('hidden');
      lookupEl.innerHTML = '';
      return;
    }

    const varietyChips = match.varieties
      .map(
        (v) =>
          `<button type="button" class="chip-btn cf-variety-chip" data-variety="${escapeHtml(v)}">+ ${escapeHtml(v)}</button>`
      )
      .join('');

    const remainingDue = cleanZero(match.balanceDue);

    lookupEl.classList.remove('hidden');
    lookupEl.innerHTML = `
      <div class="smart-lookup-top">
        <strong>${escapeHtml(match.name)}</strong>
        ${
          !isEdit && remainingDue > 0
            ? `<button type="button" class="btn btn-sm" id="cf-fill-due-btn">Use Due (${formatCurrency(remainingDue)})</button>`
            : ''
        }
      </div>
      <div class="smart-lookup-stats num">
        <span>Supplied: <strong>${formatCurrency(match.totalSupplied)}</strong></span>
        <span>Paid: <strong>${formatCurrency(match.totalPaidOut)}</strong></span>
        <span>Due: <strong>${formatCurrency(remainingDue)}</strong></span>
      </div>
      ${
        varietyChips
          ? `<div class="smart-suggestions">
               <span class="form-label" style="margin-right:2px;">Varieties:</span>
               ${varietyChips}
             </div>`
          : ''
      }
    `;

    lookupEl.querySelectorAll('.cf-variety-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = chip.getAttribute('data-variety') || '';
        const currentTokens = varietiesEl.value
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        if (!currentTokens.some((t) => t.toLowerCase() === val.toLowerCase())) {
          currentTokens.push(val);
          varietiesEl.value = currentTokens.join(', ');
        }
      });
    });

    document.getElementById('cf-fill-due-btn')?.addEventListener('click', () => {
      totalEl.value = String(remainingDue);
      if (!varietiesEl.value.trim() && match.varieties.length > 0) {
        varietiesEl.value = match.varieties.join(', ');
      }
      updateCashPreview();
    });
  }

  for (const el of [totalEl, cashEl]) {
    el.addEventListener('input', () => {
      const cleaned = sanitizeDecimalText(el.value);
      if (el.value !== cleaned) el.value = cleaned;
      updateCashPreview();
    });
  }

  extraEl.addEventListener('input', () => {
    const cleaned = sanitizeDecimalText(extraEl.value);
    if (extraEl.value !== cleaned) extraEl.value = cleaned;
    extraManuallyEdited = extraEl.value.trim() !== '';
    updateCashPreview();
  });

  farmerEl.addEventListener('input', renderSmartLookup);
  if (initFarmer) {
    renderSmartLookup();
  }

  document.getElementById('cf-close-btn').addEventListener('click', ctx.closeModal);
  document.getElementById('cf-cancel-btn').addEventListener('click', ctx.closeModal);

  document.getElementById('cash-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const dateVal = dateEl.value.trim();
    const farmerName = farmerEl.value.trim();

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

    for (const [el, label] of [
      [totalEl, 'Total Amount'],
      [cashEl, 'Cash Deposited'],
      [extraEl, 'Extra Payment'],
    ]) {
      if (!isValidDecimalText(el.value)) {
        ctx.toast(`${label} must be a valid non-negative number`, true);
        el.focus();
        return;
      }
    }

    if (totalEl.value.trim() === '') {
      ctx.toast('Total Amount is required', true);
      totalEl.focus();
      return;
    }
    if (cashEl.value.trim() === '' && extraEl.value.trim() === '') {
      ctx.toast('Enter Cash Deposited or Extra Payment', true);
      cashEl.focus();
      return;
    }

    const payload = {
      date: dateVal,
      farmerName,
      grainVarieties: varietiesEl.value.trim(),
      totalAmount: totalEl.value,
      cashDeposited: cashEl.value,
      extraPaymentInput: extraEl.value,
      extraManuallyEdited,
      depositedBy: byEl.value.trim(),
      depositedTo: toEl.value.trim(),
    };

    try {
      if (isEdit) {
        await ctx.store.updateCash(existing.id, payload);
        ctx.toast(`Updated transaction for ${farmerName} (v${existing.version + 1})`);
      } else {
        await ctx.store.addCash(payload);
        ctx.toast(`Recorded transaction for ${farmerName}`);
      }
      ctx.closeModal();
      ctx.onDataChanged();
    } catch (err) {
      ctx.toast(err.message || 'Failed to save cash transaction', true);
    }
  });
}
