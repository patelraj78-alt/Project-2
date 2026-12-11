import {
  buildFarmerDirectory,
  calculateLendingMetrics,
  isValidDecimalText,
  isValidIsoDate,
  sanitizeDecimalText,
  todayIsoDate,
} from '../ledgerEngine.js';
import { escapeHtml, formatCurrency, formatDate, formatNumber } from '../formatters.js';

export function openLendingModal(
  ctx,
  { existing = null, prefillCustomerName = '', asOfDate = todayIsoDate() } = {}
) {
  const isEdit = Boolean(existing);
  const state = ctx.store.getState();
  const { farmers } = buildFarmerDirectory(state);

  const nameMap = new Map();
  for (const f of farmers) {
    nameMap.set(f.key, f.name);
  }
  for (const l of state.lendings || []) {
    if (!l.archived && l.customerName) {
      nameMap.set(l.customerName.toLowerCase(), l.customerName);
    }
  }
  const customerOptions = Array.from(nameMap.values())
    .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
    .map((name) => `<option value="${escapeHtml(name)}"></option>`)
    .join('');

  // Rule: No pre-filled numeric values in add mode; only Date defaults to today
  const initDate = existing ? existing.date : todayIsoDate();
  const initCustomer = existing ? existing.customerName : prefillCustomerName || '';
  const initAmount = existing ? String(existing.totalAmount) : '';
  const initRate = existing ? String(existing.ratePercent) : '';
  const effectiveAsOf = isValidIsoDate(asOfDate) ? asOfDate : todayIsoDate();

  const initMetrics = calculateLendingMetrics({
    date: initDate,
    totalAmount: initAmount,
    ratePercent: initRate,
    asOfDate: effectiveAsOf,
  });

  ctx.openModal(`
    <div class="modal-header">
      <h2 class="modal-title">${isEdit ? 'Edit Money Lending Entry' : 'Add Money Lending Entry'}</h2>
      <button type="button" class="close-btn" id="lf-close-btn" aria-label="Close">×</button>
    </div>
    <form id="lending-modal-form" novalidate>
      <div class="modal-body">
        <div class="form-grid">
          <div class="form-field">
            <label class="form-label" for="lf-date">Date *</label>
            <input id="lf-date" class="input num" type="date" required value="${escapeHtml(initDate)}" />
          </div>

          <div class="form-field">
            <label class="form-label" for="lf-customer">Customer Name *</label>
            <input
              id="lf-customer"
              class="input"
              type="text"
              list="lf-customers-list"
              required
              autocomplete="off"
              value="${escapeHtml(initCustomer)}"
            />
            <datalist id="lf-customers-list">${customerOptions}</datalist>
          </div>

          <div class="form-field">
            <label class="form-label" for="lf-amount">Total Amount (₹) *</label>
            <input
              id="lf-amount"
              class="input num"
              type="text"
              inputmode="decimal"
              pattern="^\\d*(\\.\\d+)?$"
              required
              autocomplete="off"
              value="${escapeHtml(initAmount)}"
            />
          </div>

          <div class="form-field">
            <label class="form-label" for="lf-rate">Rate % (Per Month) *</label>
            <input
              id="lf-rate"
              class="input num"
              type="text"
              inputmode="decimal"
              pattern="^\\d*(\\.\\d+)?$"
              required
              autocomplete="off"
              value="${escapeHtml(initRate)}"
            />
          </div>

          <div class="readonly-metrics readonly-metrics-4" aria-live="polite">
            <div>
              <div class="readonly-item-label">Rate % × Amount (Monthly)</div>
              <div class="readonly-item-val num" id="lf-prev-monthly">${formatCurrency(initMetrics.monthlyInterest)}</div>
            </div>
            <div>
              <div class="readonly-item-label">Months Elapsed (as of ${escapeHtml(formatDate(effectiveAsOf))})</div>
              <div class="readonly-item-val num" id="lf-prev-months">${formatNumber(initMetrics.monthsElapsed)} mo</div>
            </div>
            <div>
              <div class="readonly-item-label">Total Interest</div>
              <div class="readonly-item-val num" id="lf-prev-interest">${formatCurrency(initMetrics.totalInterest)}</div>
            </div>
            <div>
              <div class="readonly-item-label">Final Amount</div>
              <div class="readonly-item-val num" id="lf-prev-final">${formatCurrency(initMetrics.finalAmount)}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn" id="lf-cancel-btn">Cancel</button>
        ${
          isEdit
            ? ''
            : '<button type="submit" class="btn btn-secondary" data-submit-mode="another">Save &amp; Add Another</button>'
        }
        <button type="submit" class="btn btn-primary" data-submit-mode="close">${
          isEdit ? 'Save Changes' : 'Save Lending'
        }</button>
      </div>
    </form>
  `);

  const dateEl = document.getElementById('lf-date');
  const customerEl = document.getElementById('lf-customer');
  const amountEl = document.getElementById('lf-amount');
  const rateEl = document.getElementById('lf-rate');
  const prevMonthlyEl = document.getElementById('lf-prev-monthly');
  const prevMonthsEl = document.getElementById('lf-prev-months');
  const prevInterestEl = document.getElementById('lf-prev-interest');
  const prevFinalEl = document.getElementById('lf-prev-final');

  function updateLendingPreview() {
    const metrics = calculateLendingMetrics({
      date: isValidIsoDate(dateEl.value.trim()) ? dateEl.value.trim() : todayIsoDate(),
      totalAmount: amountEl.value,
      ratePercent: rateEl.value,
      asOfDate: effectiveAsOf,
    });
    prevMonthlyEl.textContent = formatCurrency(metrics.monthlyInterest);
    prevMonthsEl.textContent = `${formatNumber(metrics.monthsElapsed)} mo`;
    prevInterestEl.textContent = formatCurrency(metrics.totalInterest);
    prevFinalEl.textContent = formatCurrency(metrics.finalAmount);
  }

  dateEl.addEventListener('change', updateLendingPreview);
  dateEl.addEventListener('input', updateLendingPreview);

  for (const numInput of [amountEl, rateEl]) {
    numInput.addEventListener('input', () => {
      const cleaned = sanitizeDecimalText(numInput.value);
      if (numInput.value !== cleaned) {
        numInput.value = cleaned;
      }
      updateLendingPreview();
    });
  }

  document.getElementById('lf-close-btn').addEventListener('click', ctx.closeModal);
  document.getElementById('lf-cancel-btn').addEventListener('click', ctx.closeModal);

  document.getElementById('lending-modal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitMode = e.submitter?.getAttribute('data-submit-mode') || 'close';

    const dateVal = dateEl.value.trim();
    const customerName = customerEl.value.trim();

    if (!isValidIsoDate(dateVal)) {
      ctx.toast('Please enter a valid date', true);
      dateEl.focus();
      return;
    }
    if (!customerName) {
      ctx.toast('Customer Name is required', true);
      customerEl.focus();
      return;
    }

    for (const [el, label] of [
      [amountEl, 'Total Amount'],
      [rateEl, 'Rate %'],
    ]) {
      if (!isValidDecimalText(el.value)) {
        ctx.toast(`${label} must be a valid non-negative number`, true);
        el.focus();
        return;
      }
    }

    if (amountEl.value.trim() === '') {
      ctx.toast('Total Amount is required', true);
      amountEl.focus();
      return;
    }
    if (rateEl.value.trim() === '') {
      ctx.toast('Rate % is required', true);
      rateEl.focus();
      return;
    }

    const payload = {
      date: dateVal,
      customerName,
      totalAmount: amountEl.value,
      ratePercent: rateEl.value,
    };

    try {
      if (isEdit) {
        await ctx.store.updateLending(existing.id, payload);
        ctx.toast(`Updated lending for ${customerName} (v${existing.version + 1})`);
        ctx.closeModal();
      } else {
        await ctx.store.addLending(payload);
        ctx.toast(`Added lending entry for ${customerName}`);
        if (submitMode === 'another') {
          openLendingModal(ctx, { asOfDate: effectiveAsOf });
          setTimeout(() => document.getElementById('lf-customer')?.focus(), 0);
        } else {
          ctx.closeModal();
        }
      }
      ctx.onDataChanged();
    } catch (err) {
      ctx.toast(err.message || 'Failed to save lending entry', true);
    }
  });
}
