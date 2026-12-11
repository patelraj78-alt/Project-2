/**
 * Core domain logic, financial calculations, cross-module aggregation,
 * and native immutable version tracking for GrainLedger.
 */

export const STATUS_FILTERS = {
  ALL: 'all',
  BALANCE_DUE: 'balance_due',
  SETTLED: 'settled',
  EXTRA_PAYMENT: 'extra_payment',
};

export const SUPPLY_FIELD_LABELS = {
  date: 'Date',
  farmerName: 'Farmer Name',
  vehicleNumber: 'Vehicle Number',
  productVariety: 'Product Variety',
  packet: 'Packet',
  weightPerPacket: 'Weight / Packet',
  extraKg: 'Extra KG',
  totalWeight: 'Total Weight',
  price: 'Price',
  totalAmount: 'Total Amount',
};

export const LEDGER_FIELD_LABELS = {
  date: 'Date',
  farmerName: 'Farmer Name',
  grainVarieties: 'Grain Varieties',
  totalAmount: 'Total Amount',
  depositedBy: 'Deposited By',
  depositedTo: 'Deposited To',
  cashDeposited: 'Cash Deposited',
  balanceDue: 'Balance Due',
  extraPayment: 'Extra Payment',
  isExtraOverridden: 'Manual Extra Payment',
};

export function round2(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function clampNonNeg(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return round2(n);
}

export function normalizeFarmerKey(name) {
  return String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function normalizeVarietiesList(input) {
  if (Array.isArray(input)) {
    return input
      .map((item) => String(item || '').trim())
      .filter(Boolean);
  }
  return String(input || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function generateId(prefix = 'rec') {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Module One calculation:
 * - Total Weight = (Packet * Weight per Packet) + Extra KG
 * - Total Amount = Total Weight * Price
 */
export function computeSupplyMetrics(input) {
  const packet = Math.max(0, Math.round(Number(input.packet) || 0));
  const weightPerPacket = clampNonNeg(input.weightPerPacket);
  const extraKg = clampNonNeg(input.extraKg);
  const totalWeight = round2(packet * weightPerPacket + extraKg);
  const price = clampNonNeg(input.price);
  const totalAmount = round2(totalWeight * price);

  return {
    packet,
    weightPerPacket,
    extraKg,
    totalWeight,
    price,
    totalAmount,
  };
}

/**
 * Module Two calculation:
 * - Balance Due = max(0, Total Amount - Cash Deposited) -> NEVER negative (no minus signs)
 * - Auto Extra Payment = max(0, Cash Deposited - Total Amount)
 * - Supports explicit separate manual Extra Payment override if provided
 */
export function computeCashMetrics(input) {
  const totalAmount = clampNonNeg(input.totalAmount);
  const cashDeposited = clampNonNeg(input.cashDeposited);
  const balanceDue = Math.max(0, round2(totalAmount - cashDeposited));
  const autoExtraPayment = Math.max(0, round2(cashDeposited - totalAmount));

  const hasManualExtra =
    Boolean(input.isExtraOverridden) &&
    input.manualExtraPayment !== null &&
    input.manualExtraPayment !== undefined &&
    input.manualExtraPayment !== '';

  const extraPayment = hasManualExtra
    ? clampNonNeg(input.manualExtraPayment)
    : autoExtraPayment;

  let status = 'settled';
  if (extraPayment > 0) {
    status = 'extra_payment';
  } else if (balanceDue > 0) {
    status = 'balance_due';
  }

  return {
    totalAmount,
    cashDeposited,
    balanceDue,
    autoExtraPayment,
    isExtraOverridden: hasManualExtra,
    manualExtraPayment: hasManualExtra ? extraPayment : null,
    extraPayment,
    status,
  };
}

function buildSupplyPayload(raw, existing = null) {
  const metrics = computeSupplyMetrics(raw);
  return {
    id: existing ? existing.id : raw.id || generateId('sup'),
    date: String(raw.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
    farmerName: String(raw.farmerName || '').trim().replace(/\s+/g, ' '),
    vehicleNumber: String(raw.vehicleNumber || '').trim().toUpperCase(),
    productVariety: String(raw.productVariety || '').trim().replace(/\s+/g, ' '),
    ...metrics,
    deleted: false,
  };
}

function buildTransactionPayload(raw, existing = null) {
  const metrics = computeCashMetrics(raw);
  const varieties = normalizeVarietiesList(raw.grainVarieties);
  return {
    id: existing ? existing.id : raw.id || generateId('tx'),
    date: String(raw.date || new Date().toISOString().slice(0, 10)).slice(0, 10),
    farmerName: String(raw.farmerName || '').trim().replace(/\s+/g, ' '),
    grainVarieties: varieties.join(', '),
    depositedBy: String(raw.depositedBy || '').trim().replace(/\s+/g, ' '),
    depositedTo: String(raw.depositedTo || '').trim().replace(/\s+/g, ' '),
    ...metrics,
    deleted: false,
  };
}

function computeFieldDiffs(prevRecord, nextRecord, labelsMap) {
  const diffs = [];
  for (const [field, label] of Object.entries(labelsMap)) {
    const before = prevRecord ? prevRecord[field] : undefined;
    const after = nextRecord ? nextRecord[field] : undefined;
    if (before !== after) {
      diffs.push({ field, label, before, after });
    }
  }
  return diffs;
}

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function createEmptyState() {
  return {
    supplies: [],
    transactions: [],
    revisions: [],
    nextRevisionNumber: 1,
  };
}

function appendRevision(state, { module, recordId, farmerName, action, versionAfter, timestamp, summary, changes, snapshot }) {
  const revisionNumber = state.nextRevisionNumber || state.revisions.length + 1;
  const revision = {
    id: generateId('rev'),
    revisionNumber,
    module,
    recordId,
    farmerName,
    action,
    versionAfter,
    timestamp,
    summary,
    changes,
    snapshot: clone(snapshot),
  };
  return {
    revisions: [revision, ...state.revisions],
    nextRevisionNumber: revisionNumber + 1,
  };
}

export function addSupplyEntry(state, rawInput, timestamp = new Date().toISOString()) {
  const base = buildSupplyPayload(rawInput);
  const record = {
    ...base,
    version: 1,
    createdAt: rawInput.createdAt || timestamp,
    updatedAt: timestamp,
  };
  const revUpdate = appendRevision(state, {
    module: 'supply',
    recordId: record.id,
    farmerName: record.farmerName,
    action: 'created',
    versionAfter: 1,
    timestamp,
    summary: `Added ${record.productVariety} supply (${record.totalWeight} kg)`,
    changes: Object.entries(SUPPLY_FIELD_LABELS)
      .filter(([field]) => record[field] !== undefined && record[field] !== false && record[field] !== '')
      .map(([field, label]) => ({ field, label, before: null, after: record[field] })),
    snapshot: record,
  });

  return {
    state: {
      ...state,
      supplies: [record, ...state.supplies],
      ...revUpdate,
    },
    record,
  };
}

export function updateSupplyEntry(state, id, rawInput, timestamp = new Date().toISOString()) {
  const existing = state.supplies.find((item) => item.id === id);
  if (!existing) {
    throw new Error(`Supply entry ${id} not found`);
  }
  const base = buildSupplyPayload({ ...existing, ...rawInput }, existing);
  const diffs = computeFieldDiffs(existing, base, SUPPLY_FIELD_LABELS);
  if (diffs.length === 0 && !existing.deleted) {
    return { state, record: existing, changed: false };
  }

  const nextVersion = (existing.version || 1) + 1;
  const updated = {
    ...existing,
    ...base,
    version: nextVersion,
    updatedAt: timestamp,
    deleted: false,
  };

  const revUpdate = appendRevision(state, {
    module: 'supply',
    recordId: updated.id,
    farmerName: updated.farmerName,
    action: 'updated',
    versionAfter: nextVersion,
    timestamp,
    summary: `Updated ${updated.productVariety} supply (${diffs.length} field${diffs.length === 1 ? '' : 's'})`,
    changes: diffs,
    snapshot: updated,
  });

  return {
    state: {
      ...state,
      supplies: state.supplies.map((item) => (item.id === id ? updated : item)),
      ...revUpdate,
    },
    record: updated,
    changed: true,
  };
}

export function deleteSupplyEntry(state, id, timestamp = new Date().toISOString()) {
  const existing = state.supplies.find((item) => item.id === id);
  if (!existing || existing.deleted) {
    return { state, changed: false };
  }
  const nextVersion = (existing.version || 1) + 1;
  const archived = {
    ...existing,
    deleted: true,
    version: nextVersion,
    updatedAt: timestamp,
  };

  const revUpdate = appendRevision(state, {
    module: 'supply',
    recordId: archived.id,
    farmerName: archived.farmerName,
    action: 'deleted',
    versionAfter: nextVersion,
    timestamp,
    summary: `Archived ${archived.productVariety} supply (${archived.totalWeight} kg)`,
    changes: [{ field: 'deleted', label: 'Status', before: 'Active', after: 'Archived' }],
    snapshot: archived,
  });

  return {
    state: {
      ...state,
      supplies: state.supplies.map((item) => (item.id === id ? archived : item)),
      ...revUpdate,
    },
    record: archived,
    changed: true,
  };
}

export function addTransactionEntry(state, rawInput, timestamp = new Date().toISOString()) {
  const base = buildTransactionPayload(rawInput);
  const record = {
    ...base,
    version: 1,
    createdAt: rawInput.createdAt || timestamp,
    updatedAt: timestamp,
  };
  const revUpdate = appendRevision(state, {
    module: 'ledger',
    recordId: record.id,
    farmerName: record.farmerName,
    action: 'created',
    versionAfter: 1,
    timestamp,
    summary: `Recorded deposit of ${record.cashDeposited} for ${record.grainVarieties || 'grain'}`,
    changes: Object.entries(LEDGER_FIELD_LABELS)
      .filter(([field]) => record[field] !== undefined && record[field] !== false && record[field] !== '')
      .map(([field, label]) => ({ field, label, before: null, after: record[field] })),
    snapshot: record,
  });

  return {
    state: {
      ...state,
      transactions: [record, ...state.transactions],
      ...revUpdate,
    },
    record,
  };
}

export function updateTransactionEntry(state, id, rawInput, timestamp = new Date().toISOString()) {
  const existing = state.transactions.find((item) => item.id === id);
  if (!existing) {
    throw new Error(`Transaction ${id} not found`);
  }
  const base = buildTransactionPayload({ ...existing, ...rawInput }, existing);
  const diffs = computeFieldDiffs(existing, base, LEDGER_FIELD_LABELS);
  if (diffs.length === 0 && !existing.deleted) {
    return { state, record: existing, changed: false };
  }

  const nextVersion = (existing.version || 1) + 1;
  const updated = {
    ...existing,
    ...base,
    version: nextVersion,
    updatedAt: timestamp,
    deleted: false,
  };

  const revUpdate = appendRevision(state, {
    module: 'ledger',
    recordId: updated.id,
    farmerName: updated.farmerName,
    action: 'updated',
    versionAfter: nextVersion,
    timestamp,
    summary: `Updated cash transaction (${diffs.length} field${diffs.length === 1 ? '' : 's'})`,
    changes: diffs,
    snapshot: updated,
  });

  return {
    state: {
      ...state,
      transactions: state.transactions.map((item) => (item.id === id ? updated : item)),
      ...revUpdate,
    },
    record: updated,
    changed: true,
  };
}

export function deleteTransactionEntry(state, id, timestamp = new Date().toISOString()) {
  const existing = state.transactions.find((item) => item.id === id);
  if (!existing || existing.deleted) {
    return { state, changed: false };
  }
  const nextVersion = (existing.version || 1) + 1;
  const archived = {
    ...existing,
    deleted: true,
    version: nextVersion,
    updatedAt: timestamp,
  };

  const revUpdate = appendRevision(state, {
    module: 'ledger',
    recordId: archived.id,
    farmerName: archived.farmerName,
    action: 'deleted',
    versionAfter: nextVersion,
    timestamp,
    summary: `Archived cash deposit of ${archived.cashDeposited}`,
    changes: [{ field: 'deleted', label: 'Status', before: 'Active', after: 'Archived' }],
    snapshot: archived,
  });

  return {
    state: {
      ...state,
      transactions: state.transactions.map((item) => (item.id === id ? archived : item)),
      ...revUpdate,
    },
    record: archived,
    changed: true,
  };
}

/**
 * Restores a record to any target revision snapshot across modules while
 * preserving full immutable version history (creates a new 'restored' version).
 */
export function restoreRevision(state, revisionId, timestamp = new Date().toISOString()) {
  const targetRev = state.revisions.find((r) => r.id === revisionId);
  if (!targetRev) {
    throw new Error(`Revision ${revisionId} not found`);
  }

  const isSupply = targetRev.module === 'supply';
  const collectionKey = isSupply ? 'supplies' : 'transactions';
  const labelsMap = isSupply ? SUPPLY_FIELD_LABELS : LEDGER_FIELD_LABELS;
  const existing = state[collectionKey].find((item) => item.id === targetRev.recordId);
  const currentVersion = existing ? existing.version || 1 : targetRev.versionAfter || 1;
  const nextVersion = currentVersion + 1;

  const restoredSnapshot = {
    ...clone(targetRev.snapshot),
    deleted: false,
    version: nextVersion,
    updatedAt: timestamp,
  };

  const diffs = existing
    ? computeFieldDiffs(existing, restoredSnapshot, labelsMap)
    : [{ field: 'restored', label: 'Restored', before: 'Missing', after: `v${targetRev.versionAfter}` }];

  if (existing && existing.deleted) {
    diffs.unshift({ field: 'deleted', label: 'Status', before: 'Archived', after: 'Active' });
  }

  const nextCollection = existing
    ? state[collectionKey].map((item) => (item.id === targetRev.recordId ? restoredSnapshot : item))
    : [restoredSnapshot, ...state[collectionKey]];

  const revUpdate = appendRevision(state, {
    module: targetRev.module,
    recordId: targetRev.recordId,
    farmerName: restoredSnapshot.farmerName,
    action: 'restored',
    versionAfter: nextVersion,
    timestamp,
    summary: `Restored ${restoredSnapshot.farmerName} entry to v${targetRev.versionAfter}`,
    changes: diffs,
    snapshot: restoredSnapshot,
  });

  return {
    state: {
      ...state,
      [collectionKey]: nextCollection,
      ...revUpdate,
    },
    record: restoredSnapshot,
  };
}

function compareDateDesc(a, b) {
  const dateCmp = String(b.date || '').localeCompare(String(a.date || ''));
  if (dateCmp !== 0) return dateCmp;
  const timeCmp = String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  if (timeCmp !== 0) return timeCmp;
  return String(b.id || '').localeCompare(String(a.id || ''));
}

/**
 * Module Three: Builds an A-to-Z sorted directory of all farmers, aggregating
 * their supplies, cash deposits, clean non-negative Balance Due, Extra Payment,
 * and unified chronological timeline (most recent entry at the top).
 */
export function buildFarmerDirectory(state) {
  const activeSupplies = (state.supplies || []).filter((s) => !s.deleted);
  const activeTransactions = (state.transactions || []).filter((t) => !t.deleted);
  const map = new Map();

  function ensureFarmer(name) {
    const key = normalizeFarmerKey(name);
    if (!key) return null;
    if (!map.has(key)) {
      const displayName = String(name).trim().replace(/\s+/g, ' ');
      const firstChar = displayName.charAt(0).toUpperCase();
      const letter = /^[A-Z]$/.test(firstChar) ? firstChar : '#';
      map.set(key, {
        key,
        farmerName: displayName,
        letter,
        supplies: [],
        transactions: [],
        varietiesSet: new Set(),
      });
    }
    return map.get(key);
  }

  for (const sup of activeSupplies) {
    const entry = ensureFarmer(sup.farmerName);
    if (!entry) continue;
    entry.supplies.push(sup);
    if (sup.productVariety) {
      entry.varietiesSet.add(sup.productVariety);
    }
  }

  for (const tx of activeTransactions) {
    const entry = ensureFarmer(tx.farmerName);
    if (!entry) continue;
    entry.transactions.push(tx);
    for (const v of normalizeVarietiesList(tx.grainVarieties)) {
      entry.varietiesSet.add(v);
    }
  }

  const farmers = [];
  for (const item of map.values()) {
    const totalSupplyWeight = round2(
      item.supplies.reduce((acc, s) => acc + clampNonNeg(s.totalWeight), 0)
    );
    const totalPackets = item.supplies.reduce((acc, s) => acc + (Number(s.packet) || 0), 0);
    const totalSupplyAmount = round2(
      item.supplies.reduce((acc, s) => acc + clampNonNeg(s.totalAmount), 0)
    );
    const totalCashDeposited = round2(
      item.transactions.reduce((acc, t) => acc + clampNonNeg(t.cashDeposited), 0)
    );
    const ledgerBilledTotal = round2(
      item.transactions.reduce((acc, t) => acc + clampNonNeg(t.totalAmount), 0)
    );

    const referenceTotal = totalSupplyAmount > 0 ? totalSupplyAmount : ledgerBilledTotal;
    const balanceDue = Math.max(0, round2(referenceTotal - totalCashDeposited));
    const overpaidExtra = Math.max(0, round2(totalCashDeposited - referenceTotal));
    const manualExtraDelta = round2(
      item.transactions.reduce((acc, t) => {
        if (!t.isExtraOverridden) return acc;
        const autoExtra = Math.max(0, round2(t.cashDeposited - t.totalAmount));
        return acc + Math.max(0, round2(t.extraPayment - autoExtra));
      }, 0)
    );
    const extraPayment = round2(overpaidExtra + manualExtraDelta);

    let status = 'settled';
    if (extraPayment > 0) {
      status = 'extra_payment';
    } else if (balanceDue > 0) {
      status = 'balance_due';
    }

    const timeline = [
      ...item.supplies.map((sup) => ({
        kind: 'supply',
        id: sup.id,
        date: sup.date,
        createdAt: sup.createdAt,
        version: sup.version || 1,
        record: sup,
      })),
      ...item.transactions.map((tx) => ({
        kind: 'transaction',
        id: tx.id,
        date: tx.date,
        createdAt: tx.createdAt,
        version: tx.version || 1,
        record: tx,
      })),
    ].sort(compareDateDesc);

    farmers.push({
      key: item.key,
      farmerName: item.farmerName,
      letter: item.letter,
      varieties: Array.from(item.varietiesSet),
      suppliesCount: item.supplies.length,
      transactionsCount: item.transactions.length,
      totalPackets,
      totalSupplyWeight,
      totalSupplyAmount,
      totalCashDeposited,
      referenceTotal,
      balanceDue,
      extraPayment,
      status,
      lastActivityDate: timeline[0]?.date || '',
      timeline,
    });
  }

  farmers.sort((a, b) =>
    a.farmerName.localeCompare(b.farmerName, 'en', { sensitivity: 'base' })
  );

  return farmers;
}

export function getFarmerStatusMap(farmers) {
  const statusMap = new Map();
  for (const farmer of farmers) {
    statusMap.set(farmer.key, farmer);
  }
  return statusMap;
}

export function matchesSearch(name, searchQuery) {
  const q = normalizeFarmerKey(searchQuery);
  if (!q) return true;
  return normalizeFarmerKey(name).includes(q);
}

export function filterSupplies(supplies, { searchQuery = '', statusFilter = STATUS_FILTERS.ALL, farmerMap }) {
  return supplies
    .filter((s) => !s.deleted)
    .filter((s) => matchesSearch(s.farmerName, searchQuery))
    .filter((s) => {
      if (statusFilter === STATUS_FILTERS.ALL) return true;
      const farmer = farmerMap.get(normalizeFarmerKey(s.farmerName));
      return farmer ? farmer.status === statusFilter : false;
    });
}

export function sortSupplies(supplies, sortBy = 'date_desc') {
  const list = [...supplies];
  list.sort((a, b) => {
    switch (sortBy) {
      case 'date_asc':
        return String(a.date).localeCompare(String(b.date));
      case 'amount_desc':
        return b.totalAmount - a.totalAmount || compareDateDesc(a, b);
      case 'weight_desc':
        return b.totalWeight - a.totalWeight || compareDateDesc(a, b);
      case 'farmer_asc':
        return a.farmerName.localeCompare(b.farmerName, 'en', { sensitivity: 'base' });
      case 'date_desc':
      default:
        return compareDateDesc(a, b);
    }
  });
  return list;
}

export function filterTransactions(transactions, { searchQuery = '', statusFilter = STATUS_FILTERS.ALL }) {
  return transactions
    .filter((t) => !t.deleted)
    .filter((t) => matchesSearch(t.farmerName, searchQuery))
    .filter((t) => {
      if (statusFilter === STATUS_FILTERS.ALL) return true;
      return t.status === statusFilter;
    });
}

/**
 * Module Two organizes entries by deposit amount (default: Cash Deposited high -> low).
 */
export function sortTransactions(transactions, sortBy = 'deposit_desc') {
  const list = [...transactions];
  list.sort((a, b) => {
    switch (sortBy) {
      case 'deposit_asc':
        return a.cashDeposited - b.cashDeposited || compareDateDesc(a, b);
      case 'date_desc':
        return compareDateDesc(a, b);
      case 'balance_desc':
        return b.balanceDue - a.balanceDue || b.cashDeposited - a.cashDeposited;
      case 'deposit_desc':
      default:
        return b.cashDeposited - a.cashDeposited || compareDateDesc(a, b);
    }
  });
  return list;
}

export function filterFarmers(farmers, { searchQuery = '', statusFilter = STATUS_FILTERS.ALL }) {
  return farmers
    .filter((f) => matchesSearch(f.farmerName, searchQuery))
    .filter((f) => {
      if (statusFilter === STATUS_FILTERS.ALL) return true;
      return f.status === statusFilter;
    });
}
