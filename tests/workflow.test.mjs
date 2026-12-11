import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STATUS_FILTERS,
  buildFarmerDirectory,
  getFarmerStatusMap,
  filterSupplies,
  filterTransactions,
  filterFarmers,
} from '../public/js/domain.js';
import { store } from '../public/js/store.js';
import { renderSupplyModule } from '../public/js/components/supplyTable.js';
import { renderCashLedgerModule } from '../public/js/components/cashLedger.js';
import { renderFarmerDirectoryModule } from '../public/js/components/farmerDirectory.js';
import { renderFarmerProfileDrawer } from '../public/js/components/farmerProfile.js';
import { renderVersionDrawer } from '../public/js/components/versionDrawer.js';

test('End-to-end store workflow across Supply, Cash Ledger, Directory, Filters, and Version Restore', () => {
  globalThis.localStorage = {
    _map: new Map(),
    getItem(k) {
      return this._map.get(k) ?? null;
    },
    setItem(k, v) {
      this._map.set(k, v);
    },
  };
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ ok: true }) });

  store.resetDemoData();

  const supRecord = store.saveSupply({
    date: '2026-12-11',
    farmerName: 'Deepak Choudhary',
    vehicleNumber: 'RJ-20-AB-1234',
    productVariety: 'Chana Desi',
    packet: 20,
    weightPerPacket: 50,
    extraKg: 10,
    price: 50,
  });

  assert.equal(supRecord.totalWeight, 1010);
  assert.equal(supRecord.totalAmount, 50500);
  assert.equal(supRecord.version, 1);

  const txRecord = store.saveTransaction({
    date: '2026-12-11',
    farmerName: 'Deepak Choudhary',
    grainVarieties: 'Chana Desi',
    totalAmount: 50500,
    depositedBy: 'Kisan Mandi Desk',
    depositedTo: 'Deepak Choudhary — SBI',
    cashDeposited: 55000,
  });

  assert.equal(txRecord.balanceDue, 0);
  assert.equal(txRecord.extraPayment, 4500);
  assert.equal(txRecord.status, STATUS_FILTERS.EXTRA_PAYMENT);

  const editedSup = store.saveSupply({ price: 52 }, supRecord.id);
  assert.equal(editedSup.version, 2);
  assert.equal(editedSup.totalAmount, 52520);

  let snap = store.getSnapshot();
  store.setUi({ versionDrawerOpen: true, versionFilterRecordId: supRecord.id });
  const versionHtml = renderVersionDrawer(store.getSnapshot());
  assert.match(versionHtml, /Restore v1/);
  assert.match(versionHtml, /Deepak Choudhary/);

  const v1Rev = snap.data.revisions.find(
    (r) => r.recordId === supRecord.id && r.versionAfter === 1
  );
  store.restoreFromRevision(v1Rev.id);

  snap = store.getSnapshot();
  const restoredRecord = snap.data.supplies.find((s) => s.id === supRecord.id);
  assert.equal(restoredRecord.version, 3);
  assert.equal(restoredRecord.totalAmount, 50500);

  store.setUi({
    versionDrawerOpen: false,
    activeModule: 'directory',
    selectedFarmerKey: 'deepak choudhary',
    searchQuery: 'Deepak',
    statusFilter: STATUS_FILTERS.EXTRA_PAYMENT,
  });

  snap = store.getSnapshot();
  const farmers = buildFarmerDirectory(snap.data);
  const farmerMap = getFarmerStatusMap(farmers);
  assert.equal(
    filterSupplies(snap.data.supplies, {
      searchQuery: 'Deepak',
      statusFilter: STATUS_FILTERS.EXTRA_PAYMENT,
      farmerMap,
    }).length,
    1
  );
  assert.equal(
    filterTransactions(snap.data.transactions, {
      searchQuery: 'Deepak',
      statusFilter: STATUS_FILTERS.EXTRA_PAYMENT,
    }).length,
    1
  );
  assert.equal(
    filterFarmers(farmers, {
      searchQuery: 'Deepak',
      statusFilter: STATUS_FILTERS.EXTRA_PAYMENT,
    }).length,
    1
  );

  const dirHtml = renderFarmerDirectoryModule(snap);
  assert.match(dirHtml, /Deepak Choudhary/);

  const profileHtml = renderFarmerProfileDrawer(snap);
  assert.match(profileHtml, /Most recent entry at the top/);
  assert.match(profileHtml, /Chana Desi/);
  assert.match(profileHtml, /₹4,500/);

  const supplyHtml = renderSupplyModule(snap);
  assert.match(supplyHtml, /Deepak Choudhary/);
  assert.match(supplyHtml, /1,010 kg/);

  const ledgerHtml = renderCashLedgerModule(snap);
  assert.match(ledgerHtml, /Deepak Choudhary/);
  assert.equal(/-₹|₹-/.test(ledgerHtml), false);

  store.resetDemoData();
});
