import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STATUS_FILTERS,
  computeSupplyMetrics,
  computeCashMetrics,
  createEmptyState,
  addSupplyEntry,
  updateSupplyEntry,
  deleteSupplyEntry,
  addTransactionEntry,
  updateTransactionEntry,
  restoreRevision,
  buildFarmerDirectory,
  getFarmerStatusMap,
  filterSupplies,
  filterTransactions,
  sortTransactions,
  filterFarmers,
} from '../public/js/domain.js';
import { createSeedState } from '../public/js/seed.js';
import { formatCurrency } from '../public/js/format.js';

test('Module One calculates Total Weight and Total Amount from Packet, Weight/Packet, Extra KG, and Price', () => {
  const auto = computeSupplyMetrics({
    packet: 40,
    weightPerPacket: 50,
    extraKg: 15,
    price: 46,
  });

  assert.equal(auto.totalWeight, 2015);
  assert.equal(auto.totalAmount, 92690);

  const exact = computeSupplyMetrics({
    packet: 60,
    weightPerPacket: 50,
    extraKg: 40,
    price: 32,
  });

  assert.equal(exact.totalWeight, 3040);
  assert.equal(exact.totalAmount, 97280);
});

test('Module Two computes Balance Due without minus signs and routes excess to Extra Payment', () => {
  const partial = computeCashMetrics({ totalAmount: 50000, cashDeposited: 32000 });
  assert.equal(partial.balanceDue, 18000);
  assert.equal(partial.extraPayment, 0);
  assert.equal(partial.status, STATUS_FILTERS.BALANCE_DUE);

  const settled = computeCashMetrics({ totalAmount: 50000, cashDeposited: 50000 });
  assert.equal(settled.balanceDue, 0);
  assert.equal(settled.extraPayment, 0);
  assert.equal(settled.status, STATUS_FILTERS.SETTLED);

  const overpaid = computeCashMetrics({ totalAmount: 50000, cashDeposited: 57500 });
  assert.equal(overpaid.balanceDue, 0);
  assert.equal(overpaid.extraPayment, 7500);
  assert.equal(overpaid.status, STATUS_FILTERS.EXTRA_PAYMENT);
  assert.equal(formatCurrency(overpaid.balanceDue, { nonNegative: true }).includes('-'), false);

  const explicitExtra = computeCashMetrics({
    totalAmount: 50000,
    cashDeposited: 50000,
    isExtraOverridden: true,
    manualExtraPayment: 1200,
  });
  assert.equal(explicitExtra.balanceDue, 0);
  assert.equal(explicitExtra.extraPayment, 1200);
  assert.equal(explicitExtra.status, STATUS_FILTERS.EXTRA_PAYMENT);
});

test('Cash Ledger organizes transactions by Cash Deposited descending by default', () => {
  let state = createEmptyState();
  state = addTransactionEntry(state, {
    date: '2026-12-10',
    farmerName: 'Farmer A',
    grainVarieties: 'Wheat',
    totalAmount: 50000,
    depositedBy: 'Desk',
    depositedTo: 'Bank',
    cashDeposited: 12000,
  }).state;
  state = addTransactionEntry(state, {
    date: '2026-12-09',
    farmerName: 'Farmer B',
    grainVarieties: 'Maize',
    totalAmount: 90000,
    depositedBy: 'Desk',
    depositedTo: 'Bank',
    cashDeposited: 90000,
  }).state;
  state = addTransactionEntry(state, {
    date: '2026-12-11',
    farmerName: 'Farmer C',
    grainVarieties: 'Chana',
    totalAmount: 45000,
    depositedBy: 'Desk',
    depositedTo: 'Bank',
    cashDeposited: 45000,
  }).state;

  const sorted = sortTransactions(state.transactions, 'deposit_desc');
  assert.deepEqual(
    sorted.map((t) => t.cashDeposited),
    [90000, 45000, 12000]
  );
});

test('Module Three builds A-to-Z directory with unified chronological profile newest first', () => {
  let state = createEmptyState();
  state = addSupplyEntry(
    state,
    {
      date: '2026-12-05',
      farmerName: 'Zara Khan',
      vehicleNumber: 'MH-01-AA-1111',
      productVariety: 'Wheat',
      packet: 20,
      weightPerPacket: 50,
      extraKg: 0,
      price: 30,
    },
    '2026-12-05T10:00:00.000Z'
  ).state;

  state = addSupplyEntry(
    state,
    {
      date: '2026-12-10',
      farmerName: 'Aarav Patel',
      vehicleNumber: 'GJ-01-BB-2222',
      productVariety: 'Soybean',
      packet: 10,
      weightPerPacket: 50,
      extraKg: 0,
      price: 40,
    },
    '2026-12-10T09:00:00.000Z'
  ).state;

  state = addTransactionEntry(
    state,
    {
      date: '2026-12-11',
      farmerName: 'Zara Khan',
      grainVarieties: 'Wheat',
      totalAmount: 30000,
      depositedBy: 'Mandi',
      depositedTo: 'Bank',
      cashDeposited: 35000,
    },
    '2026-12-11T11:00:00.000Z'
  ).state;

  state = addTransactionEntry(
    state,
    {
      date: '2026-12-08',
      farmerName: 'Zara Khan',
      grainVarieties: 'Wheat',
      totalAmount: 30000,
      depositedBy: 'Mandi',
      depositedTo: 'Cash',
      cashDeposited: 10000,
    },
    '2026-12-08T14:00:00.000Z'
  ).state;

  const directory = buildFarmerDirectory(state);
  assert.deepEqual(
    directory.map((f) => f.farmerName),
    ['Aarav Patel', 'Zara Khan']
  );

  const zara = directory[1];
  assert.equal(zara.totalSupplyAmount, 30000);
  assert.equal(zara.totalCashDeposited, 45000);
  assert.equal(zara.balanceDue, 0);
  assert.equal(zara.extraPayment, 15000);
  assert.equal(zara.status, STATUS_FILTERS.EXTRA_PAYMENT);

  assert.deepEqual(
    zara.timeline.map((item) => item.date),
    ['2026-12-11', '2026-12-08', '2026-12-05']
  );
  assert.deepEqual(
    zara.timeline.map((item) => item.kind),
    ['transaction', 'transaction', 'supply']
  );
});

test('Native version tracking records v1 -> v2 updates, archiving, and restores cleanly', () => {
  let state = createEmptyState();
  const added = addSupplyEntry(state, {
    id: 'sup_ver_1',
    date: '2026-12-11',
    farmerName: 'Kiran Joshi',
    vehicleNumber: 'RJ-14-AA-9999',
    productVariety: 'Chana',
    packet: 10,
    weightPerPacket: 50,
    extraKg: 0,
    price: 60,
  });
  state = added.state;
  assert.equal(added.record.version, 1);
  assert.equal(state.revisions.length, 1);
  assert.equal(state.revisions[0].action, 'created');

  const updated = updateSupplyEntry(state, 'sup_ver_1', { packet: 12, price: 65 });
  state = updated.state;
  assert.equal(updated.record.version, 2);
  assert.equal(updated.record.totalWeight, 600);
  assert.equal(updated.record.totalAmount, 39000);
  assert.equal(state.revisions.length, 2);
  assert.equal(state.revisions[0].action, 'updated');
  assert.ok(state.revisions[0].changes.some((c) => c.field === 'totalAmount'));

  state = deleteSupplyEntry(state, 'sup_ver_1').state;
  assert.equal(state.supplies[0].deleted, true);
  assert.equal(state.supplies[0].version, 3);
  assert.equal(buildFarmerDirectory(state).length, 0);

  const v1Revision = state.revisions.find((r) => r.versionAfter === 1);
  const restored = restoreRevision(state, v1Revision.id);
  state = restored.state;
  assert.equal(restored.record.deleted, false);
  assert.equal(restored.record.version, 4);
  assert.equal(restored.record.packet, 10);
  assert.equal(restored.record.totalAmount, 30000);
  assert.equal(state.revisions[0].action, 'restored');
  assert.equal(buildFarmerDirectory(state).length, 1);
});

test('Seed dataset reconciles cleanly across all filters and contains zero negative balances', () => {
  const seed = createSeedState();
  const farmers = buildFarmerDirectory(seed);
  const farmerMap = getFarmerStatusMap(farmers);

  assert.equal(farmers.length, 6);
  for (const tx of seed.transactions) {
    assert.ok(tx.balanceDue >= 0);
    assert.ok(tx.extraPayment >= 0);
  }
  for (const f of farmers) {
    assert.ok(f.balanceDue >= 0);
    assert.ok(f.extraPayment >= 0);
  }

  assert.ok(filterFarmers(farmers, { statusFilter: STATUS_FILTERS.BALANCE_DUE }).length > 0);
  assert.ok(filterFarmers(farmers, { statusFilter: STATUS_FILTERS.SETTLED }).length > 0);
  assert.ok(filterFarmers(farmers, { statusFilter: STATUS_FILTERS.EXTRA_PAYMENT }).length > 0);

  const harpreetSupplies = filterSupplies(seed.supplies, {
    searchQuery: 'harpreet',
    statusFilter: STATUS_FILTERS.EXTRA_PAYMENT,
    farmerMap,
  });
  assert.equal(harpreetSupplies.length, 1);

  const maheshTxs = filterTransactions(seed.transactions, {
    searchQuery: 'mahesh',
    statusFilter: STATUS_FILTERS.BALANCE_DUE,
  });
  assert.equal(maheshTxs.length, 2);
});
