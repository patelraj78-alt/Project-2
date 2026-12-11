/**
 * GrainLedger Pure Domain Engine
 * Shared between browser ES modules, Node.js server.mjs, and node:test suite.
 */

export const SUPPLY_SORT_OPTIONS = [
  { value: 'date-desc', label: 'Date (Newest)' },
  { value: 'amount-desc', label: 'Total Amount (High → Low)' },
  { value: 'weight-desc', label: 'Total Weight (High → Low)' },
  { value: 'farmer-asc', label: 'Farmer (A–Z)' },
];

export const CASH_SORT_OPTIONS = [
  { value: 'cash-desc', label: 'Cash Deposited (High → Low)' },
  { value: 'cash-asc', label: 'Cash Deposited (Low → High)' },
  { value: 'date-desc', label: 'Date (Newest)' },
  { value: 'due-desc', label: 'Balance Due (High → Low)' },
];

export const LENDING_SORT_OPTIONS = [
  { value: 'date-desc', label: 'Date (Newest)' },
  { value: 'final-desc', label: 'Final Amount (High → Low)' },
  { value: 'amount-desc', label: 'Total Amount (High → Low)' },
  { value: 'interest-desc', label: 'Total Interest (High → Low)' },
  { value: 'customer-asc', label: 'Customer (A–Z)' },
];

export const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'due', label: 'Balance Due' },
  { value: 'settled', label: 'Settled' },
  { value: 'extra', label: 'Extra Payment' },
];

export function cleanZero(value) {
  const num = Number(value);
  if (!Number.isFinite(num) || Object.is(num, -0) || Math.abs(num) < 1e-9) {
    return 0;
  }
  return num;
}

export function roundTo(value, decimals = 2) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return 0;
  }
  const factor = 10 ** decimals;
  const rounded = Math.round((num + Math.sign(num) * Number.EPSILON) * factor) / factor;
  return cleanZero(rounded);
}

export function round2(value) {
  const rounded = roundTo(value, 2);
  return Math.abs(rounded) < 0.005 ? 0 : rounded;
}

export function round3(value) {
  const rounded = roundTo(value, 3);
  return Math.abs(rounded) < 0.0005 ? 0 : rounded;
}

export function sanitizeDecimalText(raw) {
  if (raw === null || raw === undefined) return '';
  const str = String(raw).replace(/[^0-9.]/g, '');
  const dotIdx = str.indexOf('.');
  if (dotIdx === -1) return str;
  return str.slice(0, dotIdx + 1) + str.slice(dotIdx + 1).replace(/\./g, '');
}

export function isValidDecimalText(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return true;
  return /^\d+(\.\d+)?$/.test(trimmed) || /^\.\d+$/.test(trimmed);
}

export function parseNonNegativeNumber(raw, fallback = 0) {
  if (raw === null || raw === undefined || raw === '') return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return fallback;
  return cleanZero(num);
}

export function todayIsoDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isValidIsoDate(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return false;
  }
  const parsed = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === str;
}

export function normalizeText(str) {
  return typeof str === 'string' ? str.trim() : String(str ?? '').trim();
}

export function normalizeFarmerKey(name) {
  return normalizeText(name).toLowerCase();
}

export function deepClone(obj) {
  if (typeof structuredClone === 'function') {
    return structuredClone(obj);
  }
  return JSON.parse(JSON.stringify(obj));
}

function generateId(prefix) {
  const rand = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Computes Farmer Supply metrics.
 * Total Weight is strictly calculated as (Packet * Weight per Packet) + Extra KG.
 * No manual override controls exist.
 */
export function calculateSupplyMetrics({
  packet = 0,
  weightPerPacket = 0,
  extraKg = 0,
  price = 0,
} = {}) {
  const cleanPacket = round3(parseNonNegativeNumber(packet, 0));
  const cleanWeightPerPacket = round3(parseNonNegativeNumber(weightPerPacket, 0));
  const cleanExtraKg = round3(parseNonNegativeNumber(extraKg, 0));
  const cleanPrice = round2(parseNonNegativeNumber(price, 0));

  const totalWeight = round3(cleanPacket * cleanWeightPerPacket + cleanExtraKg);
  const totalAmount = round2(totalWeight * cleanPrice);

  return {
    packet: cleanPacket,
    weightPerPacket: cleanWeightPerPacket,
    extraKg: cleanExtraKg,
    totalWeight,
    price: cleanPrice,
    totalAmount,
  };
}

/**
 * Computes Cash Ledger metrics.
 * - Balance Due = max(0, Total Amount - Cash Deposited) (never negative / -0)
 * - Overpayments max(0, raw Cash Deposited - Total Amount) separate cleanly into Extra Payment
 * - Supports direct Extra Payment input without override toggle buttons
 */
export function calculateCashMetrics({
  totalAmount = 0,
  cashDeposited = 0,
  extraPaymentInput = '',
  extraManuallyEdited = false,
} = {}) {
  const cleanTotal = round2(parseNonNegativeNumber(totalAmount, 0));
  const rawDeposited = round2(parseNonNegativeNumber(cashDeposited, 0));

  const appliedDeposit = cleanTotal > 0 ? round2(Math.min(cleanTotal, rawDeposited)) : 0;
  const balanceDue = cleanZero(Math.max(0, round2(cleanTotal - appliedDeposit)));
  const overpayment = cleanZero(Math.max(0, round2(rawDeposited - cleanTotal)));

  let extraPayment = overpayment;
  const hasDirectInput =
    extraPaymentInput !== '' && extraPaymentInput !== null && extraPaymentInput !== undefined;

  if (extraManuallyEdited) {
    const directExtra = round2(parseNonNegativeNumber(extraPaymentInput, 0));
    extraPayment = round2(Math.max(overpayment, directExtra));
  } else if (hasDirectInput) {
    const directExtra = round2(parseNonNegativeNumber(extraPaymentInput, 0));
    extraPayment = round2(Math.max(overpayment, directExtra));
  }

  return {
    totalAmount: cleanTotal,
    cashDeposited: cleanZero(appliedDeposit),
    balanceDue,
    extraPayment: cleanZero(extraPayment),
  };
}

export function getPaymentStatus({ balanceDue = 0, extraPayment = 0 } = {}) {
  if (cleanZero(balanceDue) > 0) return 'due';
  if (cleanZero(extraPayment) > 0) return 'extra';
  return 'settled';
}

function parseIsoDateParts(dateStr) {
  if (!isValidIsoDate(dateStr)) return null;
  const [year, month, day] = dateStr.split('-').map(Number);
  return { year, month, day };
}

function daysInUtcMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function formatIsoDateParts(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/**
 * Returns the monthly anniversary date `cycleIndex` months after `startDateStr`,
 * clamping to the last day of shorter months (e.g. Jan 31 -> Feb 28/29).
 */
export function getMonthlyCycleDate(startDateStr, cycleIndex) {
  const start = parseIsoDateParts(startDateStr);
  if (!start) return '';
  const offset = Math.max(0, Number.parseInt(cycleIndex, 10) || 0);
  const totalMonths = start.year * 12 + (start.month - 1) + offset;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const targetDay = Math.min(start.day, daysInUtcMonth(targetYear, targetMonth));
  return formatIsoDateParts(targetYear, targetMonth, targetDay);
}

/**
 * Counts completed calendar-month anniversary cycles between `startDateStr` and `asOfDateStr`.
 * A new month of interest activates immediately on the same day of each following month.
 */
export function calculateCompletedMonths(startDateStr, asOfDateStr = todayIsoDate()) {
  const start = parseIsoDateParts(startDateStr);
  const end = parseIsoDateParts(asOfDateStr);
  if (!start || !end || asOfDateStr <= startDateStr) {
    return 0;
  }

  let months = (end.year - start.year) * 12 + (end.month - start.month);
  const anniversaryDay = Math.min(start.day, daysInUtcMonth(end.year, end.month));
  if (end.day < anniversaryDay) {
    months -= 1;
  }
  return Math.max(0, months);
}

/**
 * Computes Money Lending interest and final payable metrics for an evaluation date.
 */
export function calculateLendingMetrics({
  date = todayIsoDate(),
  totalAmount = 0,
  ratePercent = 0,
  asOfDate = todayIsoDate(),
} = {}) {
  const cleanAmount = round2(parseNonNegativeNumber(totalAmount, 0));
  const cleanRate = round3(parseNonNegativeNumber(ratePercent, 0));
  const startDate = isValidIsoDate(date) ? date : todayIsoDate();
  const effectiveAsOf = isValidIsoDate(asOfDate) ? asOfDate : todayIsoDate();

  const monthlyInterest = round2((cleanAmount * cleanRate) / 100);
  const monthsElapsed = calculateCompletedMonths(startDate, effectiveAsOf);
  const totalInterest = round2(monthlyInterest * monthsElapsed);
  const finalAmount = round2(cleanAmount + totalInterest);
  const nextCycleDate = getMonthlyCycleDate(startDate, monthsElapsed + 1);

  return {
    totalAmount: cleanAmount,
    ratePercent: cleanRate,
    monthlyInterest,
    monthsElapsed,
    totalInterest,
    finalAmount,
    nextCycleDate,
  };
}

export function normalizeSupplyRecord(raw, now = new Date().toISOString()) {
  const metrics = calculateSupplyMetrics({
    packet: raw.packet,
    weightPerPacket: raw.weightPerPacket,
    extraKg: raw.extraKg,
    price: raw.price,
  });

  const date = isValidIsoDate(raw.date) ? raw.date : todayIsoDate();
  const createdAt = raw.createdAt || now;
  const updatedAt = raw.updatedAt || createdAt;

  return {
    id: String(raw.id || generateId('sup')),
    date,
    farmerName: normalizeText(raw.farmerName),
    vehicleNumber: normalizeText(raw.vehicleNumber),
    productVariety: normalizeText(raw.productVariety),
    ...metrics,
    version: Math.max(1, Number.parseInt(raw.version, 10) || 1),
    archived: Boolean(raw.archived),
    createdAt,
    updatedAt,
  };
}

export function normalizeCashRecord(raw, now = new Date().toISOString()) {
  const hasExplicitExtra =
    raw.extraPayment !== undefined && raw.extraPayment !== null && raw.extraPayment !== '';
  const metrics = calculateCashMetrics({
    totalAmount: raw.totalAmount,
    cashDeposited: raw.cashDeposited,
    extraPaymentInput:
      raw.extraPaymentInput !== undefined
        ? raw.extraPaymentInput
        : hasExplicitExtra
          ? raw.extraPayment
          : '',
    extraManuallyEdited: Boolean(raw.extraManuallyEdited),
  });

  const date = isValidIsoDate(raw.date) ? raw.date : todayIsoDate();
  const createdAt = raw.createdAt || now;
  const updatedAt = raw.updatedAt || createdAt;

  return {
    id: String(raw.id || generateId('cash')),
    date,
    farmerName: normalizeText(raw.farmerName),
    grainVarieties: normalizeText(raw.grainVarieties),
    totalAmount: metrics.totalAmount,
    depositedBy: normalizeText(raw.depositedBy),
    depositedTo: normalizeText(raw.depositedTo),
    cashDeposited: metrics.cashDeposited,
    balanceDue: metrics.balanceDue,
    extraPayment: metrics.extraPayment,
    version: Math.max(1, Number.parseInt(raw.version, 10) || 1),
    archived: Boolean(raw.archived),
    createdAt,
    updatedAt,
  };
}

export function normalizeLendingRecord(raw, now = new Date().toISOString()) {
  const date = isValidIsoDate(raw.date) ? raw.date : todayIsoDate();
  const cleanAmount = round2(parseNonNegativeNumber(raw.totalAmount, 0));
  const cleanRate = round3(parseNonNegativeNumber(raw.ratePercent, 0));
  const monthlyInterest = round2((cleanAmount * cleanRate) / 100);
  const createdAt = raw.createdAt || now;
  const updatedAt = raw.updatedAt || createdAt;

  return {
    id: String(raw.id || generateId('lend')),
    date,
    customerName: normalizeText(raw.customerName),
    totalAmount: cleanAmount,
    ratePercent: cleanRate,
    monthlyInterest,
    version: Math.max(1, Number.parseInt(raw.version, 10) || 1),
    archived: Boolean(raw.archived),
    createdAt,
    updatedAt,
  };
}

const SUPPLY_FIELDS = [
  { key: 'date', label: 'Date' },
  { key: 'farmerName', label: 'Farmer Name' },
  { key: 'vehicleNumber', label: 'Vehicle Number' },
  { key: 'productVariety', label: 'Product Variety' },
  { key: 'packet', label: 'Packet' },
  { key: 'weightPerPacket', label: 'Weight / Packet' },
  { key: 'extraKg', label: 'Extra KG' },
  { key: 'totalWeight', label: 'Total Weight' },
  { key: 'price', label: 'Price' },
  { key: 'totalAmount', label: 'Total Amount' },
  { key: 'archived', label: 'Record Status', format: (v) => (v ? 'Archived' : 'Active') },
];

const CASH_FIELDS = [
  { key: 'date', label: 'Date' },
  { key: 'farmerName', label: 'Farmer Name' },
  { key: 'grainVarieties', label: 'Grain Varieties' },
  { key: 'totalAmount', label: 'Total Amount' },
  { key: 'depositedBy', label: 'Deposited By' },
  { key: 'depositedTo', label: 'Deposited To' },
  { key: 'cashDeposited', label: 'Cash Deposited' },
  { key: 'balanceDue', label: 'Balance Due' },
  { key: 'extraPayment', label: 'Extra Payment' },
  { key: 'archived', label: 'Record Status', format: (v) => (v ? 'Archived' : 'Active') },
];

const LENDING_FIELDS = [
  { key: 'date', label: 'Date' },
  { key: 'customerName', label: 'Customer Name' },
  { key: 'totalAmount', label: 'Total Amount' },
  { key: 'ratePercent', label: 'Rate %' },
  { key: 'monthlyInterest', label: 'Monthly Interest' },
  { key: 'archived', label: 'Record Status', format: (v) => (v ? 'Archived' : 'Active') },
];

const MODULE_META = {
  supply: {
    listKey: 'supplies',
    fields: SUPPLY_FIELDS,
    normalize: normalizeSupplyRecord,
  },
  cash: {
    listKey: 'cashTransactions',
    fields: CASH_FIELDS,
    normalize: normalizeCashRecord,
  },
  lending: {
    listKey: 'lendings',
    fields: LENDING_FIELDS,
    normalize: normalizeLendingRecord,
  },
};

function getModuleMeta(moduleName) {
  const meta = MODULE_META[moduleName];
  if (!meta) throw new Error(`Unknown module: ${moduleName}`);
  return meta;
}

export function computeRecordDiffs(moduleName, beforeRecord, afterRecord) {
  const { fields: fieldList } = getModuleMeta(moduleName);
  const diffs = [];

  for (const field of fieldList) {
    const rawBefore = beforeRecord ? beforeRecord[field.key] : undefined;
    const rawAfter = afterRecord ? afterRecord[field.key] : undefined;
    const beforeVal = field.format ? field.format(rawBefore) : rawBefore ?? '';
    const afterVal = field.format ? field.format(rawAfter) : rawAfter ?? '';

    if (String(beforeVal) !== String(afterVal)) {
      diffs.push({
        field: field.key,
        label: field.label,
        before: beforeVal,
        after: afterVal,
      });
    }
  }

  return diffs;
}

function getNextRevisionNumber(revisions) {
  if (!Array.isArray(revisions) || revisions.length === 0) return 1;
  let maxRev = 0;
  for (const r of revisions) {
    if (Number(r.revision) > maxRev) maxRev = Number(r.revision);
  }
  return maxRev + 1;
}

function makeRecordLabel(moduleName, record) {
  if (moduleName === 'supply') {
    return `${record.farmerName} · ${record.productVariety || 'Grain'} (${record.date})`;
  }
  if (moduleName === 'lending') {
    return `${record.customerName} · ${record.ratePercent}%/mo (${record.date})`;
  }
  return `${record.farmerName} · ${record.grainVarieties || 'Cash'} (${record.date})`;
}

function appendRevision(state, { module, record, action, changes, timestamp, extraMeta = {} }) {
  const revision = getNextRevisionNumber(state.revisions);
  const entry = {
    revision,
    module,
    recordId: record.id,
    recordVersion: record.version,
    action,
    timestamp,
    farmerName: record.farmerName || record.customerName || '',
    recordLabel: makeRecordLabel(module, record),
    changes: changes || [],
    snapshot: deepClone(record),
    ...extraMeta,
  };
  return [...state.revisions, entry];
}

export function createBlankState() {
  return {
    supplies: [],
    cashTransactions: [],
    lendings: [],
    revisions: [],
    meta: {
      app: 'GrainLedger',
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function createSupplyEntry(state, input, options = {}) {
  const now = options.timestamp || new Date().toISOString();
  const farmerName = normalizeText(input.farmerName);
  const productVariety = normalizeText(input.productVariety);
  if (!farmerName) throw new Error('Farmer Name is required');
  if (!productVariety) throw new Error('Product Variety is required');

  const record = normalizeSupplyRecord(
    {
      ...input,
      id: options.id || generateId('sup'),
      farmerName,
      productVariety,
      version: 1,
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
    now
  );

  const revisions = appendRevision(state, {
    module: 'supply',
    record,
    action: 'create',
    changes: [],
    timestamp: now,
  });

  return {
    record,
    state: {
      ...state,
      supplies: [...state.supplies, record],
      revisions,
      meta: { ...state.meta, updatedAt: now },
    },
  };
}

export function editSupplyEntry(state, id, updates, options = {}) {
  const now = options.timestamp || new Date().toISOString();
  const idx = state.supplies.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error('Supply entry not found');

  const current = state.supplies[idx];
  const merged = {
    ...current,
    ...updates,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: now,
    version: current.version + 1,
  };

  if (!normalizeText(merged.farmerName)) throw new Error('Farmer Name is required');
  if (!normalizeText(merged.productVariety)) throw new Error('Product Variety is required');

  const updated = normalizeSupplyRecord(merged, now);
  const changes = computeRecordDiffs('supply', current, updated);
  const nextSupplies = state.supplies.slice();
  nextSupplies[idx] = updated;

  const revisions = appendRevision(state, {
    module: 'supply',
    record: updated,
    action: 'edit',
    changes,
    timestamp: now,
  });

  return {
    record: updated,
    state: {
      ...state,
      supplies: nextSupplies,
      revisions,
      meta: { ...state.meta, updatedAt: now },
    },
  };
}

export function createCashEntry(state, input, options = {}) {
  const now = options.timestamp || new Date().toISOString();
  const farmerName = normalizeText(input.farmerName);
  if (!farmerName) throw new Error('Farmer Name is required');

  const record = normalizeCashRecord(
    {
      ...input,
      id: options.id || generateId('cash'),
      farmerName,
      version: 1,
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
    now
  );

  const revisions = appendRevision(state, {
    module: 'cash',
    record,
    action: 'create',
    changes: [],
    timestamp: now,
  });

  return {
    record,
    state: {
      ...state,
      cashTransactions: [...state.cashTransactions, record],
      revisions,
      meta: { ...state.meta, updatedAt: now },
    },
  };
}

export function editCashEntry(state, id, updates, options = {}) {
  const now = options.timestamp || new Date().toISOString();
  const idx = state.cashTransactions.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error('Cash transaction not found');

  const current = state.cashTransactions[idx];
  const merged = {
    ...current,
    ...updates,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: now,
    version: current.version + 1,
  };

  if (!normalizeText(merged.farmerName)) throw new Error('Farmer Name is required');

  const updated = normalizeCashRecord(merged, now);
  const changes = computeRecordDiffs('cash', current, updated);
  const nextCash = state.cashTransactions.slice();
  nextCash[idx] = updated;

  const revisions = appendRevision(state, {
    module: 'cash',
    record: updated,
    action: 'edit',
    changes,
    timestamp: now,
  });

  return {
    record: updated,
    state: {
      ...state,
      cashTransactions: nextCash,
      revisions,
      meta: { ...state.meta, updatedAt: now },
    },
  };
}

export function createLendingEntry(state, input, options = {}) {
  const now = options.timestamp || new Date().toISOString();
  const customerName = normalizeText(input.customerName);
  if (!customerName) throw new Error('Customer Name is required');

  const record = normalizeLendingRecord(
    {
      ...input,
      id: options.id || generateId('lend'),
      customerName,
      version: 1,
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
    now
  );

  const revisions = appendRevision(state, {
    module: 'lending',
    record,
    action: 'create',
    changes: [],
    timestamp: now,
  });

  return {
    record,
    state: {
      ...state,
      lendings: [...(state.lendings || []), record],
      revisions,
      meta: { ...state.meta, updatedAt: now },
    },
  };
}

export function editLendingEntry(state, id, updates, options = {}) {
  const now = options.timestamp || new Date().toISOString();
  const lendings = state.lendings || [];
  const idx = lendings.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error('Lending entry not found');

  const current = lendings[idx];
  const merged = {
    ...current,
    ...updates,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: now,
    version: current.version + 1,
  };

  if (!normalizeText(merged.customerName)) throw new Error('Customer Name is required');

  const updated = normalizeLendingRecord(merged, now);
  const changes = computeRecordDiffs('lending', current, updated);
  const nextLendings = lendings.slice();
  nextLendings[idx] = updated;

  const revisions = appendRevision(state, {
    module: 'lending',
    record: updated,
    action: 'edit',
    changes,
    timestamp: now,
  });

  return {
    record: updated,
    state: {
      ...state,
      lendings: nextLendings,
      revisions,
      meta: { ...state.meta, updatedAt: now },
    },
  };
}

export function archiveRecord(state, moduleName, id, options = {}) {
  const now = options.timestamp || new Date().toISOString();
  const { listKey } = getModuleMeta(moduleName);
  const list = state[listKey] || [];
  const idx = list.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error('Record not found');

  const current = list[idx];
  if (current.archived) {
    throw new Error('Record is already archived');
  }

  const archivedRecord = {
    ...current,
    archived: true,
    version: current.version + 1,
    updatedAt: now,
  };

  const changes = computeRecordDiffs(moduleName, current, archivedRecord);
  const nextList = list.slice();
  nextList[idx] = archivedRecord;

  const revisions = appendRevision(state, {
    module: moduleName,
    record: archivedRecord,
    action: 'archive',
    changes,
    timestamp: now,
  });

  return {
    record: archivedRecord,
    state: {
      ...state,
      [listKey]: nextList,
      revisions,
      meta: { ...state.meta, updatedAt: now },
    },
  };
}

export function restoreRevision(state, revisionNumber, options = {}) {
  const now = options.timestamp || new Date().toISOString();
  const targetRev = state.revisions.find((r) => Number(r.revision) === Number(revisionNumber));
  if (!targetRev) throw new Error(`Revision #${revisionNumber} not found`);

  const moduleName = targetRev.module;
  const { listKey, normalize } = getModuleMeta(moduleName);
  const list = state[listKey] || [];
  const idx = list.findIndex((r) => r.id === targetRev.recordId);

  const current = idx !== -1 ? list[idx] : null;
  const nextVersion = current ? current.version + 1 : (targetRev.recordVersion || 1) + 1;

  const snapshotBase = {
    ...deepClone(targetRev.snapshot),
    id: targetRev.recordId,
    archived: false,
    version: nextVersion,
    createdAt: current?.createdAt || targetRev.snapshot?.createdAt || now,
    updatedAt: now,
  };

  const restoredRecord = normalize(snapshotBase, now);

  const changes = computeRecordDiffs(moduleName, current, restoredRecord);
  const nextList = list.slice();
  if (idx !== -1) {
    nextList[idx] = restoredRecord;
  } else {
    nextList.push(restoredRecord);
  }

  const revisions = appendRevision(state, {
    module: moduleName,
    record: restoredRecord,
    action: 'restore',
    changes,
    timestamp: now,
    extraMeta: {
      restoredFromRevision: targetRev.revision,
      restoredFromVersion: targetRev.recordVersion,
    },
  });

  return {
    record: restoredRecord,
    state: {
      ...state,
      [listKey]: nextList,
      revisions,
      meta: { ...state.meta, updatedAt: now },
    },
  };
}

/**
 * Sanitizes and normalizes an entire state payload (used by /api/state and localStorage loader).
 */
export function sanitizeLedgerState(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid ledger state payload');
  }

  const supplies = Array.isArray(raw.supplies)
    ? raw.supplies.map((s) => normalizeSupplyRecord(s))
    : [];
  const cashTransactions = Array.isArray(raw.cashTransactions)
    ? raw.cashTransactions.map((c) => normalizeCashRecord(c))
    : [];
  const lendings = Array.isArray(raw.lendings)
    ? raw.lendings.map((l) => normalizeLendingRecord(l))
    : [];

  const revisions = Array.isArray(raw.revisions)
    ? raw.revisions
        .filter((r) => r && MODULE_META[r.module] && r.snapshot)
        .map((r, idx) => ({
          revision: Number.parseInt(r.revision, 10) || idx + 1,
          module: r.module,
          recordId: String(r.recordId || r.snapshot.id || ''),
          recordVersion: Math.max(1, Number.parseInt(r.recordVersion, 10) || 1),
          action: ['create', 'edit', 'archive', 'restore'].includes(r.action) ? r.action : 'edit',
          timestamp: r.timestamp || new Date().toISOString(),
          farmerName: normalizeText(r.farmerName || r.snapshot.farmerName || r.snapshot.customerName),
          recordLabel: normalizeText(r.recordLabel || ''),
          changes: Array.isArray(r.changes) ? r.changes : [],
          snapshot: MODULE_META[r.module].normalize(r.snapshot),
          ...(r.restoredFromRevision ? { restoredFromRevision: Number(r.restoredFromRevision) } : {}),
          ...(r.restoredFromVersion ? { restoredFromVersion: Number(r.restoredFromVersion) } : {}),
        }))
    : [];

  return {
    supplies,
    cashTransactions,
    lendings,
    revisions,
    meta: {
      app: 'GrainLedger',
      schemaVersion: 1,
      updatedAt: raw.meta?.updatedAt || new Date().toISOString(),
    },
  };
}

/**
 * Builds A-to-Z Farmer Directory aggregation across active Supply and Cash records.
 */
export function buildFarmerDirectory(state) {
  const farmerMap = new Map();

  function ensureFarmer(displayName) {
    const cleanName = normalizeText(displayName);
    const key = normalizeFarmerKey(cleanName);
    if (!farmerMap.has(key)) {
      const firstChar = cleanName.charAt(0).toUpperCase();
      const letter = /^[A-Z]$/.test(firstChar) ? firstChar : '#';
      farmerMap.set(key, {
        key,
        name: cleanName,
        letter,
        supplies: [],
        cashTransactions: [],
        varietySet: new Set(),
      });
    }
    return farmerMap.get(key);
  }

  for (const s of state.supplies) {
    if (s.archived) continue;
    const entry = ensureFarmer(s.farmerName);
    entry.supplies.push(s);
    if (s.productVariety) entry.varietySet.add(s.productVariety);
  }

  for (const c of state.cashTransactions) {
    if (c.archived) continue;
    const entry = ensureFarmer(c.farmerName);
    entry.cashTransactions.push(c);
    if (c.grainVarieties) {
      for (const token of c.grainVarieties.split(',')) {
        const clean = token.trim();
        if (clean) entry.varietySet.add(clean);
      }
    }
  }

  const farmers = Array.from(farmerMap.values()).map((entry) => {
    const totalSupplyWeight = round3(entry.supplies.reduce((acc, s) => acc + s.totalWeight, 0));
    const totalSupplied = round2(entry.supplies.reduce((acc, s) => acc + s.totalAmount, 0));
    const totalCashBilled = round2(
      entry.cashTransactions.reduce((acc, c) => acc + c.totalAmount, 0)
    );
    const cashDeposited = round2(
      entry.cashTransactions.reduce((acc, c) => acc + c.cashDeposited, 0)
    );
    const totalCashExtra = round2(
      entry.cashTransactions.reduce((acc, c) => acc + c.extraPayment, 0)
    );
    const totalPaidOut = round2(cashDeposited + totalCashExtra);

    const effectiveBilled = entry.supplies.length > 0 ? totalSupplied : totalCashBilled;
    const netDiff = round2(effectiveBilled - totalPaidOut);
    const balanceDue = cleanZero(netDiff > 0 ? netDiff : 0);
    const extraPayment = cleanZero(netDiff < 0 ? Math.abs(netDiff) : 0);
    const status = getPaymentStatus({ balanceDue, extraPayment });

    const timeline = [
      ...entry.supplies.map((s) => ({
        entryType: 'supply',
        sortKey: `${s.date}|${s.updatedAt || s.createdAt}|${s.id}`,
        ...s,
      })),
      ...entry.cashTransactions.map((c) => ({
        entryType: 'cash',
        sortKey: `${c.date}|${c.updatedAt || c.createdAt}|${c.id}`,
        ...c,
      })),
    ].sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = (b.updatedAt || b.createdAt || '').localeCompare(
        a.updatedAt || a.createdAt || ''
      );
      if (timeCmp !== 0) return timeCmp;
      return String(b.id).localeCompare(String(a.id));
    });

    return {
      key: entry.key,
      name: entry.name,
      letter: entry.letter,
      supplyCount: entry.supplies.length,
      cashCount: entry.cashTransactions.length,
      totalEntries: timeline.length,
      totalSupplyWeight,
      totalSupplied,
      cashDeposited,
      totalPaidOut,
      balanceDue,
      extraPayment,
      status,
      varieties: Array.from(entry.varietySet).sort((a, b) => a.localeCompare(b)),
      latestDate: timeline[0]?.date || '',
      timeline,
    };
  });

  farmers.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

  const byKey = new Map();
  const letterCounts = {};
  for (const f of farmers) {
    byKey.set(f.key, f);
    letterCounts[f.letter] = (letterCounts[f.letter] || 0) + 1;
  }

  return { farmers, byKey, letterCounts };
}

export function sortSupplies(entries, sortBy = 'date-desc') {
  const list = entries.slice();
  switch (sortBy) {
    case 'amount-desc':
      return list.sort(
        (a, b) => b.totalAmount - a.totalAmount || b.date.localeCompare(a.date)
      );
    case 'weight-desc':
      return list.sort(
        (a, b) => b.totalWeight - a.totalWeight || b.date.localeCompare(a.date)
      );
    case 'farmer-asc':
      return list.sort(
        (a, b) =>
          a.farmerName.localeCompare(b.farmerName, 'en', { sensitivity: 'base' }) ||
          b.date.localeCompare(a.date)
      );
    case 'date-desc':
    default:
      return list.sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
      );
  }
}

export function sortCashTransactions(entries, sortBy = 'cash-desc') {
  const list = entries.slice();
  switch (sortBy) {
    case 'cash-asc':
      return list.sort(
        (a, b) => a.cashDeposited - b.cashDeposited || b.date.localeCompare(a.date)
      );
    case 'date-desc':
      return list.sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
      );
    case 'due-desc':
      return list.sort(
        (a, b) => b.balanceDue - a.balanceDue || b.cashDeposited - a.cashDeposited
      );
    case 'cash-desc':
    default:
      return list.sort(
        (a, b) => b.cashDeposited - a.cashDeposited || b.date.localeCompare(a.date)
      );
  }
}

export function sortLendingEntries(entries, sortBy = 'date-desc', asOfDate = todayIsoDate()) {
  const enriched = entries.map((entry) => {
    if (entry.finalAmount !== undefined && entry.totalInterest !== undefined) {
      return entry;
    }
    return {
      ...entry,
      ...calculateLendingMetrics({
        date: entry.date,
        totalAmount: entry.totalAmount,
        ratePercent: entry.ratePercent,
        asOfDate,
      }),
    };
  });

  switch (sortBy) {
    case 'final-desc':
      return enriched.sort(
        (a, b) => b.finalAmount - a.finalAmount || b.date.localeCompare(a.date)
      );
    case 'amount-desc':
      return enriched.sort(
        (a, b) => b.totalAmount - a.totalAmount || b.date.localeCompare(a.date)
      );
    case 'interest-desc':
      return enriched.sort(
        (a, b) => b.totalInterest - a.totalInterest || b.finalAmount - a.finalAmount
      );
    case 'customer-asc':
      return enriched.sort(
        (a, b) =>
          a.customerName.localeCompare(b.customerName, 'en', { sensitivity: 'base' }) ||
          b.date.localeCompare(a.date)
      );
    case 'date-desc':
    default:
      return enriched.sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
      );
  }
}

export function countStatuses(items, getStatusFn) {
  const counts = { all: items.length, due: 0, settled: 0, extra: 0 };
  for (const item of items) {
    const st = getStatusFn(item);
    if (st === 'due') counts.due += 1;
    else if (st === 'settled') counts.settled += 1;
    else if (st === 'extra') counts.extra += 1;
  }
  return counts;
}

/**
 * Generates seeded demo data covering Balance Due, Settled, and Extra Payment states
 * plus realistic v1/v2 edit revisions.
 */
export function createSeedState() {
  let state = createBlankState();

  // 1. Arjun Patel — Supply 1 (Wheat Lokwan) with v1 -> v2 edit
  let res = createSupplyEntry(
    state,
    {
      date: '2026-12-04',
      farmerName: 'Arjun Patel',
      vehicleNumber: 'GJ-23-AB-4412',
      productVariety: 'Wheat (Lokwan)',
      packet: 40,
      weightPerPacket: 50,
      extraKg: 18,
      price: 26.5,
    },
    { id: 'sup-arjun-1', timestamp: '2026-12-04T09:15:00.000Z' }
  );
  state = res.state;

  res = editSupplyEntry(
    state,
    'sup-arjun-1',
    { extraKg: 24, price: 27 },
    { timestamp: '2026-12-04T11:20:00.000Z' }
  );
  state = res.state;

  // 2. Arjun Patel — Supply 2 (Mustard)
  res = createSupplyEntry(
    state,
    {
      date: '2026-12-08',
      farmerName: 'Arjun Patel',
      vehicleNumber: 'GJ-23-XY-1098',
      productVariety: 'Mustard',
      packet: 25,
      weightPerPacket: 40,
      extraKg: 20,
      price: 58,
    },
    { id: 'sup-arjun-2', timestamp: '2026-12-08T10:30:00.000Z' }
  );
  state = res.state;

  // 3. Bhavna Deshmukh — Supply (Soybean) -> Settled
  res = createSupplyEntry(
    state,
    {
      date: '2026-12-05',
      farmerName: 'Bhavna Deshmukh',
      vehicleNumber: 'GJ-07-TR-8821',
      productVariety: 'Soybean',
      packet: 30,
      weightPerPacket: 50,
      extraKg: 10,
      price: 46,
    },
    { id: 'sup-bhavna-1', timestamp: '2026-12-05T14:20:00.000Z' }
  );
  state = res.state;

  // 4. Charan Singh — Supply (Basmati Paddy) -> Extra Payment
  res = createSupplyEntry(
    state,
    {
      date: '2026-12-06',
      farmerName: 'Charan Singh',
      vehicleNumber: 'HR-24-G-5590',
      productVariety: 'Basmati Paddy',
      packet: 60,
      weightPerPacket: 35,
      extraKg: 5,
      price: 38,
    },
    { id: 'sup-charan-1', timestamp: '2026-12-06T10:05:00.000Z' }
  );
  state = res.state;

  // 5. Deepak Verma — Supply (Chickpea loose weight via Extra KG) -> Balance Due
  res = createSupplyEntry(
    state,
    {
      date: '2026-12-09',
      farmerName: 'Deepak Verma',
      vehicleNumber: 'MP-37-CA-7123',
      productVariety: 'Chickpea (Chana)',
      packet: 0,
      weightPerPacket: 0,
      extraKg: 1742,
      price: 62,
    },
    { id: 'sup-deepak-1', timestamp: '2026-12-09T08:40:00.000Z' }
  );
  state = res.state;

  // 6. Meera Kumari — Supply (Paddy PR-126) -> Unpaid Balance Due
  res = createSupplyEntry(
    state,
    {
      date: '2026-12-10',
      farmerName: 'Meera Kumari',
      vehicleNumber: 'HR-05-K-3304',
      productVariety: 'Paddy (PR-126)',
      packet: 50,
      weightPerPacket: 40,
      extraKg: 15,
      price: 24,
    },
    { id: 'sup-meera-1', timestamp: '2026-12-10T09:10:00.000Z' }
  );
  state = res.state;

  // 7. Raghavendra Joshi — Supply (Durum Wheat) -> Settled
  res = createSupplyEntry(
    state,
    {
      date: '2026-12-07',
      farmerName: 'Raghavendra Joshi',
      vehicleNumber: 'KA-25-M-4019',
      productVariety: 'Durum Wheat',
      packet: 32,
      weightPerPacket: 50,
      extraKg: 0,
      price: 27.5,
    },
    { id: 'sup-raghav-1', timestamp: '2026-12-07T11:00:00.000Z' }
  );
  state = res.state;

  // 8. Vikram Chauhan — Supply (Maize) -> Extra Payment
  res = createSupplyEntry(
    state,
    {
      date: '2026-12-11',
      farmerName: 'Vikram Chauhan',
      vehicleNumber: 'RJ-20-CG-7714',
      productVariety: 'Yellow Maize',
      packet: 50,
      weightPerPacket: 60,
      extraKg: 0,
      price: 21.5,
    },
    { id: 'sup-vikram-1', timestamp: '2026-12-11T08:15:00.000Z' }
  );
  state = res.state;

  // Cash Ledger entries covering Settled, Balance Due, and Extra Payment
  res = createCashEntry(
    state,
    {
      date: '2026-12-05',
      farmerName: 'Bhavna Deshmukh',
      grainVarieties: 'Soybean',
      totalAmount: 69460,
      depositedBy: 'R. Mehta',
      depositedTo: 'Bhavna Deshmukh (HDFC)',
      cashDeposited: 69460,
    },
    { id: 'cash-bhavna-1', timestamp: '2026-12-05T16:45:00.000Z' }
  );
  state = res.state;

  res = createCashEntry(
    state,
    {
      date: '2026-12-06',
      farmerName: 'Arjun Patel',
      grainVarieties: 'Wheat (Lokwan)',
      totalAmount: 54648,
      depositedBy: 'Cash Counter 1',
      depositedTo: 'Arjun Patel',
      cashDeposited: 40000,
    },
    { id: 'cash-arjun-1', timestamp: '2026-12-06T15:10:00.000Z' }
  );
  state = res.state;

  res = editCashEntry(
    state,
    'cash-arjun-1',
    { cashDeposited: 50000 },
    { timestamp: '2026-12-06T17:05:00.000Z' }
  );
  state = res.state;

  // Charan Singh: Total 79,990, Cash Deposited 85,000 -> Cash Deposited 79,990 + Balance Due 0 + Extra Payment 5,010
  res = createCashEntry(
    state,
    {
      date: '2026-12-07',
      farmerName: 'Charan Singh',
      grainVarieties: 'Basmati Paddy',
      totalAmount: 79990,
      depositedBy: 'A. Nair',
      depositedTo: 'Charan Singh (SBI)',
      cashDeposited: 85000,
    },
    { id: 'cash-charan-1', timestamp: '2026-12-07T13:05:00.000Z' }
  );
  state = res.state;

  res = createCashEntry(
    state,
    {
      date: '2026-12-08',
      farmerName: 'Raghavendra Joshi',
      grainVarieties: 'Durum Wheat',
      totalAmount: 44000,
      depositedBy: 'R. Mehta',
      depositedTo: 'Raghavendra Joshi (ICICI)',
      cashDeposited: 44000,
    },
    { id: 'cash-raghav-1', timestamp: '2026-12-08T15:30:00.000Z' }
  );
  state = res.state;

  res = createCashEntry(
    state,
    {
      date: '2026-12-09',
      farmerName: 'Arjun Patel',
      grainVarieties: 'Mustard',
      totalAmount: 59160,
      depositedBy: 'R. Mehta',
      depositedTo: 'Arjun Patel',
      cashDeposited: 59160,
    },
    { id: 'cash-arjun-2', timestamp: '2026-12-09T17:20:00.000Z' }
  );
  state = res.state;

  res = createCashEntry(
    state,
    {
      date: '2026-12-10',
      farmerName: 'Deepak Verma',
      grainVarieties: 'Chickpea (Chana)',
      totalAmount: 108004,
      depositedBy: 'Cash Counter 2',
      depositedTo: 'Deepak Verma',
      cashDeposited: 60000,
    },
    { id: 'cash-deepak-1', timestamp: '2026-12-10T12:15:00.000Z' }
  );
  state = res.state;

  // Vikram Chauhan: Total 64,500, Cash Deposited 64,500, direct Extra Payment 3,500
  res = createCashEntry(
    state,
    {
      date: '2026-12-11',
      farmerName: 'Vikram Chauhan',
      grainVarieties: 'Yellow Maize',
      totalAmount: 64500,
      depositedBy: 'A. Nair',
      depositedTo: 'Vikram Chauhan (BOB)',
      cashDeposited: 64500,
      extraPaymentInput: 3500,
      extraManuallyEdited: true,
    },
    { id: 'cash-vikram-1', timestamp: '2026-12-11T11:45:00.000Z' }
  );
  state = res.state;

  // Money Lending sample entries demonstrating 2-month, 1-month, and current-cycle accruals
  res = createLendingEntry(
    state,
    {
      date: '2026-10-10',
      customerName: 'Raj Patel',
      totalAmount: 50000,
      ratePercent: 2,
    },
    { id: 'lend-raj-1', timestamp: '2026-10-10T10:00:00.000Z' }
  );
  state = res.state;

  res = createLendingEntry(
    state,
    {
      date: '2026-11-11',
      customerName: 'Suresh Yadav',
      totalAmount: 30000,
      ratePercent: 2.5,
    },
    { id: 'lend-suresh-1', timestamp: '2026-11-11T11:30:00.000Z' }
  );
  state = res.state;

  res = createLendingEntry(
    state,
    {
      date: '2026-12-11',
      customerName: 'Kavita Verma',
      totalAmount: 20000,
      ratePercent: 1.5,
    },
    { id: 'lend-kavita-1', timestamp: '2026-12-11T09:30:00.000Z' }
  );
  state = res.state;

  return state;
}
