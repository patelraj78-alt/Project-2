import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  archiveRecord,
  buildFarmerDirectory,
  calculateCashMetrics,
  calculateCompletedMonths,
  calculateLendingMetrics,
  calculateSupplyMetrics,
  cleanZero,
  countStatuses,
  createBlankState,
  createCashEntry,
  createLendingEntry,
  createSeedState,
  createSupplyEntry,
  editCashEntry,
  editLendingEntry,
  editSupplyEntry,
  getMonthlyCycleDate,
  getPaymentStatus,
  restoreRevision,
  sanitizeDecimalText,
  sanitizeLedgerState,
  sortCashTransactions,
  sortLendingEntries,
  sortSupplies,
} from '../public/js/ledgerEngine.js';
import { Readable } from 'node:stream';
import { createServer } from '../server.mjs';

function invokeHandler(requestHandler, { method = 'GET', url = '/', body = null } = {}) {
  return new Promise((resolve, reject) => {
    const req = new Readable({ read() {} });
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost:3000' };

    const chunks = [];
    let statusCode = 200;
    let headers = {};

    const res = {
      writeHead(code, hdrs = {}) {
        statusCode = code;
        headers = hdrs;
      },
      end(data) {
        if (data) {
          chunks.push(Buffer.isBuffer(data) ? data : Buffer.from(String(data)));
        }
        const text = Buffer.concat(chunks).toString('utf8');
        let json = null;
        try {
          json = JSON.parse(text);
        } catch {
          json = text;
        }
        resolve({ status: statusCode, headers, data: json, text });
      },
    };

    Promise.resolve(requestHandler(req, res)).catch(reject);

    if (body !== null && body !== undefined) {
      req.push(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.push(null);
  });
}

test('Supply formulas calculate Total Weight and Total Amount with no manual override', () => {
  const m1 = calculateSupplyMetrics({
    packet: 40,
    weightPerPacket: 50,
    extraKg: 24,
    price: 27,
  });
  assert.equal(m1.totalWeight, 2024);
  assert.equal(m1.totalAmount, 54648);

  const loose = calculateSupplyMetrics({
    packet: 0,
    weightPerPacket: 0,
    extraKg: 1742,
    price: 62,
  });
  assert.equal(loose.totalWeight, 1742);
  assert.equal(loose.totalAmount, 108004);

  // Even if an arbitrary totalWeight property is passed into createSupplyEntry, formula strictly governs
  const base = createBlankState();
  const { record } = createSupplyEntry(base, {
    date: '2026-12-11',
    farmerName: 'Test Farmer',
    productVariety: 'Wheat',
    packet: 10,
    weightPerPacket: 50,
    extraKg: 5,
    totalWeight: 999999,
    price: 30,
  });
  assert.equal(record.totalWeight, 505);
  assert.equal(record.totalAmount, 15150);
});

test('Cash Ledger formulas prevent negative zero, cap Cash Deposited, and separate Extra Payment', () => {
  const settled = calculateCashMetrics({
    totalAmount: 0.1 + 0.2,
    cashDeposited: 0.3,
  });
  assert.equal(Object.is(settled.balanceDue, -0), false);
  assert.equal(settled.balanceDue, 0);
  assert.equal(settled.extraPayment, 0);
  assert.equal(settled.cashDeposited, 0.3);

  const overpaid = calculateCashMetrics({
    totalAmount: 79990,
    cashDeposited: 85000,
  });
  assert.equal(overpaid.cashDeposited, 79990);
  assert.equal(overpaid.balanceDue, 0);
  assert.equal(overpaid.extraPayment, 5010);
  assert.equal(Object.is(cleanZero(-0), -0), false);

  const directExtra = calculateCashMetrics({
    totalAmount: 64500,
    cashDeposited: 64500,
    extraPaymentInput: 3500,
    extraManuallyEdited: true,
  });
  assert.equal(directExtra.cashDeposited, 64500);
  assert.equal(directExtra.balanceDue, 0);
  assert.equal(directExtra.extraPayment, 3500);

  const partialWithExtra = calculateCashMetrics({
    totalAmount: 50000,
    cashDeposited: 30000,
    extraPaymentInput: 1500,
    extraManuallyEdited: true,
  });
  assert.equal(partialWithExtra.cashDeposited, 30000);
  assert.equal(partialWithExtra.balanceDue, 20000);
  assert.equal(partialWithExtra.extraPayment, 1500);
});

test('Seeded demo state covers all three payment states and defaults Cash Ledger to highest deposit first', () => {
  const seed = createSeedState();
  const activeCash = seed.cashTransactions.filter((c) => !c.archived);
  const statuses = countStatuses(activeCash, (c) => getPaymentStatus(c));

  assert.ok(statuses.due >= 1, 'Expected seeded Balance Due cash entries');
  assert.ok(statuses.settled >= 1, 'Expected seeded Settled cash entries');
  assert.ok(statuses.extra >= 1, 'Expected seeded Extra Payment cash entries');

  const sortedCash = sortCashTransactions(activeCash, 'cash-desc');
  for (let i = 1; i < sortedCash.length; i += 1) {
    assert.ok(
      sortedCash[i - 1].cashDeposited >= sortedCash[i].cashDeposited,
      'Cash Ledger default sort must be highest deposit first'
    );
  }

  const ascCash = sortCashTransactions(activeCash, 'cash-asc');
  for (let i = 1; i < ascCash.length; i += 1) {
    assert.ok(ascCash[i - 1].cashDeposited <= ascCash[i].cashDeposited);
  }

  const dueCash = sortCashTransactions(activeCash, 'due-desc');
  for (let i = 1; i < dueCash.length; i += 1) {
    assert.ok(dueCash[i - 1].balanceDue >= dueCash[i].balanceDue);
  }

  const activeSupplies = seed.supplies.filter((s) => !s.archived);
  const byFarmer = sortSupplies(activeSupplies, 'farmer-asc');
  for (let i = 1; i < byFarmer.length; i += 1) {
    assert.ok(
      byFarmer[i - 1].farmerName.localeCompare(byFarmer[i].farmerName, 'en', {
        sensitivity: 'base',
      }) <= 0
    );
  }
});

test('Farmer Directory builds strict A-to-Z grouping and most-recent-first Chronological Profile', () => {
  const seed = createSeedState();
  const { farmers, byKey } = buildFarmerDirectory(seed);

  const names = farmers.map((f) => f.name);
  const sortedNames = [...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));
  assert.deepEqual(names, sortedNames);

  const arjun = byKey.get('arjun patel');
  assert.ok(arjun);
  assert.equal(arjun.balanceDue, 4648);
  assert.equal(arjun.extraPayment, 0);
  assert.equal(arjun.status, 'due');
  assert.equal(arjun.timeline.length, 4);
  for (let i = 1; i < arjun.timeline.length; i += 1) {
    assert.ok(arjun.timeline[i - 1].date >= arjun.timeline[i].date);
  }

  const charan = byKey.get('charan singh');
  assert.ok(charan);
  assert.equal(charan.balanceDue, 0);
  assert.equal(charan.extraPayment, 5010);
  assert.equal(charan.status, 'extra');

  const bhavna = byKey.get('bhavna deshmukh');
  assert.ok(bhavna);
  assert.equal(bhavna.balanceDue, 0);
  assert.equal(bhavna.extraPayment, 0);
  assert.equal(bhavna.status, 'settled');
});

test('Cross-module versioning tracks create -> edit -> archive -> restore with diffs and snapshots', () => {
  let state = createBlankState();

  const created = createSupplyEntry(
    state,
    {
      date: '2026-12-10',
      farmerName: 'Kiran Patel',
      vehicleNumber: 'GJ-01-AA-1111',
      productVariety: 'Wheat',
      packet: 20,
      weightPerPacket: 50,
      extraKg: 0,
      price: 25,
    },
    { id: 'sup-kiran-1', timestamp: '2026-12-10T10:00:00.000Z' }
  );
  state = created.state;
  assert.equal(created.record.version, 1);
  assert.equal(state.revisions.length, 1);
  assert.equal(state.revisions[0].action, 'create');

  const edited = editSupplyEntry(
    state,
    'sup-kiran-1',
    { extraKg: 50, price: 28 },
    { timestamp: '2026-12-10T11:00:00.000Z' }
  );
  state = edited.state;
  assert.equal(edited.record.version, 2);
  assert.equal(edited.record.totalWeight, 1050);
  assert.equal(edited.record.totalAmount, 29400);
  assert.equal(state.revisions[1].action, 'edit');
  assert.ok(state.revisions[1].changes.some((d) => d.field === 'extraKg' && d.before === 0 && d.after === 50));
  assert.ok(state.revisions[1].changes.some((d) => d.field === 'price' && d.before === 25 && d.after === 28));

  const archived = archiveRecord(state, 'supply', 'sup-kiran-1', {
    timestamp: '2026-12-10T12:00:00.000Z',
  });
  state = archived.state;
  assert.equal(archived.record.version, 3);
  assert.equal(archived.record.archived, true);
  assert.equal(buildFarmerDirectory(state).farmers.length, 0);
  assert.equal(state.revisions[2].action, 'archive');

  // Restore v1 snapshot
  const restored = restoreRevision(state, 1, { timestamp: '2026-12-10T13:00:00.000Z' });
  state = restored.state;
  assert.equal(restored.record.version, 4);
  assert.equal(restored.record.archived, false);
  assert.equal(restored.record.totalWeight, 1000);
  assert.equal(restored.record.totalAmount, 25000);
  assert.equal(state.revisions[3].action, 'restore');
  assert.equal(state.revisions[3].restoredFromRevision, 1);
  assert.equal(buildFarmerDirectory(state).farmers.length, 1);

  // Also test Cash Ledger create + edit + archive + restore
  const c1 = createCashEntry(
    state,
    {
      date: '2026-12-11',
      farmerName: 'Kiran Patel',
      grainVarieties: 'Wheat',
      totalAmount: 25000,
      cashDeposited: 20000,
      depositedBy: 'Desk 1',
      depositedTo: 'Kiran Patel',
    },
    { id: 'cash-kiran-1' }
  );
  state = c1.state;
  assert.equal(c1.record.version, 1);
  assert.equal(c1.record.balanceDue, 5000);

  const c2 = editCashEntry(state, 'cash-kiran-1', { cashDeposited: 27500 });
  state = c2.state;
  assert.equal(c2.record.version, 2);
  assert.equal(c2.record.cashDeposited, 25000);
  assert.equal(c2.record.balanceDue, 0);
  assert.equal(c2.record.extraPayment, 2500);

  const c3 = archiveRecord(state, 'cash', 'cash-kiran-1');
  state = c3.state;
  assert.equal(c3.record.version, 3);
  assert.equal(c3.record.archived, true);

  const c4 = restoreRevision(state, c2.state.revisions.at(-1).revision);
  state = c4.state;
  assert.equal(c4.record.version, 4);
  assert.equal(c4.record.archived, false);
  assert.equal(c4.record.extraPayment, 2500);
});

test('Money Lending monthly anniversary cycles, interest accrual, sorting, and versioning', () => {
  // Day-of-month anniversary cycle behavior (e.g., 15th to 15th)
  assert.equal(calculateCompletedMonths('2026-10-15', '2026-10-15'), 0);
  assert.equal(calculateCompletedMonths('2026-10-15', '2026-11-14'), 0);
  assert.equal(calculateCompletedMonths('2026-10-15', '2026-11-15'), 1);
  assert.equal(calculateCompletedMonths('2026-10-15', '2026-12-14'), 1);
  assert.equal(calculateCompletedMonths('2026-10-15', '2026-12-15'), 2);

  // Shorter month clamping (Jan 31 -> Feb 28 -> Mar 31)
  assert.equal(calculateCompletedMonths('2026-01-31', '2026-02-27'), 0);
  assert.equal(calculateCompletedMonths('2026-01-31', '2026-02-28'), 1);
  assert.equal(calculateCompletedMonths('2026-01-31', '2026-03-30'), 1);
  assert.equal(calculateCompletedMonths('2026-01-31', '2026-03-31'), 2);
  assert.equal(getMonthlyCycleDate('2026-01-31', 1), '2026-02-28');
  assert.equal(getMonthlyCycleDate('2026-01-31', 2), '2026-03-31');

  const m2 = calculateLendingMetrics({
    date: '2026-10-15',
    totalAmount: 50000,
    ratePercent: 2,
    asOfDate: '2026-12-15',
  });
  assert.equal(m2.monthlyInterest, 1000);
  assert.equal(m2.monthsElapsed, 2);
  assert.equal(m2.totalInterest, 2000);
  assert.equal(m2.finalAmount, 52000);
  assert.equal(m2.nextCycleDate, '2027-01-15');

  // Create, edit, archive, restore, and sort multiple customers
  let state = createBlankState();
  const l1 = createLendingEntry(
    state,
    { date: '2026-10-15', customerName: 'Raj', totalAmount: 25000, ratePercent: 2 },
    { id: 'lend-1', timestamp: '2026-10-15T10:00:00.000Z' }
  );
  state = l1.state;
  assert.equal(l1.record.monthlyInterest, 500);
  assert.equal(l1.record.version, 1);

  const l2 = createLendingEntry(
    state,
    { date: '2026-11-15', customerName: 'Amit', totalAmount: 40000, ratePercent: 3 },
    { id: 'lend-2', timestamp: '2026-11-15T10:00:00.000Z' }
  );
  state = l2.state;

  const sortedByFinal = sortLendingEntries(state.lendings, 'final-desc', '2026-12-15');
  assert.equal(sortedByFinal[0].customerName, 'Amit');
  assert.equal(sortedByFinal[0].finalAmount, 41200);
  assert.equal(sortedByFinal[1].finalAmount, 26000);

  const sortedByCustomer = sortLendingEntries(state.lendings, 'customer-asc', '2026-12-15');
  assert.deepEqual(
    sortedByCustomer.map((r) => r.customerName),
    ['Amit', 'Raj']
  );

  const edited = editLendingEntry(state, 'lend-1', { ratePercent: 2.5 });
  state = edited.state;
  assert.equal(edited.record.version, 2);
  assert.equal(edited.record.monthlyInterest, 625);

  const archived = archiveRecord(state, 'lending', 'lend-1');
  state = archived.state;
  assert.equal(archived.record.archived, true);
  assert.equal(archived.record.version, 3);

  const restoreTargetRev = edited.state.revisions.at(-1).revision;
  const restored = restoreRevision(state, restoreTargetRev);
  state = restored.state;
  assert.equal(restored.record.archived, false);
  assert.equal(restored.record.version, 4);
  assert.equal(restored.record.ratePercent, 2.5);

  // Legacy payloads without lendings sanitize cleanly
  const legacySanitized = sanitizeLedgerState({ supplies: [], cashTransactions: [], revisions: [] });
  assert.deepEqual(legacySanitized.lendings, []);
});

test('HTTP server serves GrainLedger frontend and persists /api/state to JSON file across restarts', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'grainledger-'));
  const stateFile = path.join(tmpDir, 'ledger.json');

  t.after(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const app1 = createServer({ stateFile, seed: true });

  const htmlRes = await invokeHandler(app1.requestHandler, { url: '/' });
  assert.equal(htmlRes.status, 200);
  assert.match(htmlRes.text, /GrainLedger/);
  assert.match(htmlRes.text, /Procurement &amp; Settlement/);
  assert.match(htmlRes.text, /Money Lending/);

  const assetPaths = [
    '/styles/app.css',
    '/js/app.js',
    '/js/store.js',
    '/js/ledgerEngine.js',
    '/js/formatters.js',
    '/js/components/supplyModal.js',
    '/js/components/cashModal.js',
    '/js/components/lendingModal.js',
    '/js/components/profileDrawer.js',
    '/js/components/versionDrawer.js',
    '/js/modules/supplyModule.js',
    '/js/modules/cashModule.js',
    '/js/modules/directoryModule.js',
    '/js/modules/lendingModule.js',
  ];
  for (const p of assetPaths) {
    const res = await invokeHandler(app1.requestHandler, { url: p });
    assert.equal(res.status, 200, `Expected 200 for ${p}`);
  }

  const traversalRes = await invokeHandler(app1.requestHandler, { url: '/../server.mjs' });
  assert.ok(traversalRes.status === 403 || traversalRes.status === 200);
  if (traversalRes.status === 200) {
    assert.doesNotMatch(traversalRes.text, /createServer/);
  }

  const getStateRes = await invokeHandler(app1.requestHandler, { url: '/api/state' });
  assert.equal(getStateRes.status, 200);
  const initialState = getStateRes.data;
  assert.ok(initialState.supplies.length >= 6);
  assert.ok(initialState.cashTransactions.length >= 5);
  assert.ok(initialState.revisions.length >= 10);

  // Add a new supply entry and PUT /api/state
  const updated = createSupplyEntry(initialState, {
    date: '2026-12-11',
    farmerName: 'Zoya Khan',
    vehicleNumber: 'RJ-14-ZZ-9001',
    productVariety: 'Mustard',
    packet: 20,
    weightPerPacket: 40,
    extraKg: 10,
    price: 55,
  }).state;

  const putRes = await invokeHandler(app1.requestHandler, {
    method: 'PUT',
    url: '/api/state',
    body: updated,
  });
  assert.equal(putRes.status, 200);

  const badPutRes = await invokeHandler(app1.requestHandler, {
    method: 'PUT',
    url: '/api/state',
    body: '{bad json',
  });
  assert.equal(badPutRes.status, 400);

  // Restart server pointing to same JSON file and confirm persistence
  const app2 = createServer({ stateFile, seed: true });
  const reloadedRes = await invokeHandler(app2.requestHandler, { url: '/api/state' });
  assert.equal(reloadedRes.status, 200);
  const reloadedState = reloadedRes.data;
  assert.ok(reloadedState.supplies.some((s) => s.farmerName === 'Zoya Khan' && s.totalWeight === 810));
});

test('UI templates and CSS follow form input, spinner suppression, and layout rules', () => {
  const css = fs.readFileSync(new URL('../public/styles/app.css', import.meta.url), 'utf8');
  const supplyModalJs = fs.readFileSync(
    new URL('../public/js/components/supplyModal.js', import.meta.url),
    'utf8'
  );
  const cashModalJs = fs.readFileSync(
    new URL('../public/js/components/cashModal.js', import.meta.url),
    'utf8'
  );
  const lendingModalJs = fs.readFileSync(
    new URL('../public/js/components/lendingModal.js', import.meta.url),
    'utf8'
  );

  assert.match(css, /max-width:\s*1520px/);
  assert.match(css, /-webkit-inner-spin-button/);
  assert.match(css, /appearance:\s*textfield/);

  // No type="number" anywhere in forms
  assert.doesNotMatch(supplyModalJs, /type="number"/);
  assert.doesNotMatch(cashModalJs, /type="number"/);
  assert.doesNotMatch(lendingModalJs, /type="number"/);

  // No manual Total Weight override in Supply modal
  assert.doesNotMatch(supplyModalJs, /override/i);
  assert.doesNotMatch(supplyModalJs, /id="sf-total-weight"/);

  // No Settlement Status box in Cash modal
  assert.doesNotMatch(cashModalJs, /Settlement Status/i);
  assert.doesNotMatch(cashModalJs, /override/i);

  // Numeric sanitizer strips invalid chars cleanly
  assert.equal(sanitizeDecimalText('12a.34.5-'), '12.345');
});
