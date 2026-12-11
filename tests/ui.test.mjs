import test from 'node:test';
import assert from 'node:assert/strict';

import { buildFarmerDirectory, getFarmerStatusMap, STATUS_FILTERS } from '../public/js/domain.js';
import { createSeedState } from '../public/js/seed.js';
import { renderHeader } from '../public/js/components/header.js';
import { renderToolbarFilters } from '../public/js/components/toolbar.js';
import { renderSupplyModule } from '../public/js/components/supplyTable.js';
import { renderCashLedgerModule } from '../public/js/components/cashLedger.js';
import { renderFarmerDirectoryModule } from '../public/js/components/farmerDirectory.js';
import { renderFarmerProfileDrawer } from '../public/js/components/farmerProfile.js';
import { renderModals } from '../public/js/components/modals.js';
import { renderVersionDrawer } from '../public/js/components/versionDrawer.js';

function makeSnapshot(uiOverrides = {}) {
  const data = createSeedState();
  const farmers = buildFarmerDirectory(data);
  const farmerMap = getFarmerStatusMap(farmers);
  return {
    data,
    farmers,
    farmerMap,
    ui: {
      activeModule: 'supply',
      searchQuery: '',
      statusFilter: STATUS_FILTERS.ALL,
      supplySort: 'date_desc',
      ledgerSort: 'deposit_desc',
      selectedFarmerKey: null,
      profileTab: 'all',
      versionDrawerOpen: false,
      versionFilterModule: 'all',
      versionFilterRecordId: null,
      supplyModal: null,
      transactionModal: null,
      highlightedRecordId: null,
      toast: null,
      initialized: true,
      ...uiOverrides,
    },
  };
}

test('Header and toolbar render Add Entry, New Transaction, and payment status filters', () => {
  const snap = makeSnapshot();
  const headerHtml = renderHeader(snap);
  assert.match(headerHtml, /Add Entry/);
  assert.match(headerHtml, /New Transaction/);
  assert.match(headerHtml, /Farmer Supply/);
  assert.match(headerHtml, /Cash Ledger/);
  assert.match(headerHtml, /Farmer Directory/);
  assert.match(headerHtml, /Rev #/);

  const filtersHtml = renderToolbarFilters(snap);
  assert.match(filtersHtml, /Balance Due/);
  assert.match(filtersHtml, /Settled/);
  assert.match(filtersHtml, /Extra Payment/);
});

test('Module One Supply table renders all 10 columns without manual override badge', () => {
  const snap = makeSnapshot({ activeModule: 'supply' });
  const html = renderSupplyModule(snap);
  for (const label of [
    'Date',
    'Farmer Name',
    'Vehicle Number',
    'Product Variety',
    'Packet',
    'Weight / Packet',
    'Extra KG',
    'Total Weight',
    'Price',
    'Total Amount',
  ]) {
    assert.ok(html.includes(label), `Missing supply header: ${label}`);
  }
  assert.equal(/Manual Override|override-badge/.test(html), false);
  assert.match(html, /GJ-03-AT-4821/);
});

test('Module Two Cash Ledger renders all fields sorted by Cash Deposited descending without minus signs', () => {
  const snap = makeSnapshot({ activeModule: 'ledger' });
  const html = renderCashLedgerModule(snap);
  for (const label of [
    'Date',
    'Farmer Name',
    'Grain Varieties',
    'Total Amount',
    'Deposited By',
    'Deposited To',
    'Cash Deposited',
    'Balance Due',
    'Extra Payment',
  ]) {
    assert.ok(html.includes(label), `Missing ledger header: ${label}`);
  }

  const idxHarpreet = html.indexOf('Harpreet Singh');
  const idxAnil = html.indexOf('Anil Deshmukh');
  const idxMahesh = html.indexOf('Mahesh Yadav');
  assert.ok(idxHarpreet > -1 && idxAnil > -1 && idxMahesh > -1);
  assert.ok(idxHarpreet < idxAnil && idxAnil < idxMahesh);

  assert.equal(/-₹|₹-/.test(html), false);
});

test('Module Three renders A-to-Z directory and chronological profile newest entry at top', () => {
  const snap = makeSnapshot({
    activeModule: 'directory',
    selectedFarmerKey: 'mahesh yadav',
  });
  const dirHtml = renderFarmerDirectoryModule(snap);
  const idxAnil = dirHtml.indexOf('Anil Deshmukh');
  const idxBhavna = dirHtml.indexOf('Bhavna Patel');
  const idxSuresh = dirHtml.indexOf('Suresh Verma');
  assert.ok(idxAnil < idxBhavna && idxBhavna < idxSuresh);

  const profileHtml = renderFarmerProfileDrawer(snap);
  assert.match(profileHtml, /Mahesh Yadav/);
  assert.match(profileHtml, /Most recent entry at the top/);

  const pos10Dec = profileHtml.indexOf('10 Dec 2026');
  const pos07Dec = profileHtml.indexOf('07 Dec 2026');
  const pos06Dec = profileHtml.indexOf('06 Dec 2026');
  assert.ok(pos10Dec > -1 && pos07Dec > -1 && pos06Dec > -1);
  assert.ok(pos10Dec < pos07Dec && pos07Dec < pos06Dec);
});

test('Modals exclude manual override controls, settlement status box, spin buttons, and default values', () => {
  const supplyModalHtml = renderModals(makeSnapshot({ supplyModal: { mode: 'add' } }));
  assert.match(supplyModalHtml, /Add Farmer Supply Entry/);
  assert.match(supplyModalHtml, /Auto-Calculated Total Amount/);
  assert.equal(/type="number"|Manual Override|isWeightOverridden|reset-weight-btn/.test(supplyModalHtml), false);
  assert.match(supplyModalHtml, /name="packet"[\s\S]*?value=""/);
  assert.match(supplyModalHtml, /name="weightPerPacket"[\s\S]*?value=""/);
  assert.match(supplyModalHtml, /name="extraKg"[\s\S]*?value=""/);
  assert.match(supplyModalHtml, /name="price"[\s\S]*?value=""/);

  const txModalHtml = renderModals(makeSnapshot({ transactionModal: { mode: 'add' } }));
  assert.match(txModalHtml, /New Cash Transaction/);
  assert.match(txModalHtml, /Balance Due \(No minus sign\)/);
  assert.match(txModalHtml, /Extra Payment \(Separate Field\)/);
  assert.equal(/type="number"|Settlement Status|tx-status-badge|isExtraOverridden|reset-extra-btn/.test(txModalHtml), false);
  assert.match(txModalHtml, /name="depositedBy"[\s\S]*?value=""/);
  assert.match(txModalHtml, /name="depositedTo"[\s\S]*?value=""/);
  assert.match(txModalHtml, /name="extraPaymentInput"[\s\S]*?value=""/);

  const versionHtml = renderVersionDrawer(makeSnapshot({ versionDrawerOpen: true }));
  assert.match(versionHtml, /Native Version History/);
  assert.match(versionHtml, /Restore v1/);
});
