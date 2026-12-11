import {
  createEmptyState,
  addSupplyEntry,
  updateSupplyEntry,
  addTransactionEntry,
  updateTransactionEntry,
} from './domain.js';

/**
 * Generates an initial realistic dataset across 6 farmers covering all three
 * payment states (Balance Due, Settled, Extra Payment), manual Total Weight
 * override, and multi-version revision history.
 */
export function createSeedState() {
  let state = createEmptyState();

  // 1. Anil Deshmukh (Supply 1 created at v1 then updated to v2)
  const anil1 = addSupplyEntry(
    state,
    {
      id: 'sup_anil_1',
      date: '2026-12-08',
      farmerName: 'Anil Deshmukh',
      vehicleNumber: 'MH-12-TR-8841',
      productVariety: 'Soybean JS-335',
      packet: 40,
      weightPerPacket: 50,
      extraKg: 10,
      price: 46,
    },
    '2026-12-08T09:15:00.000Z'
  );
  state = anil1.state;

  state = updateSupplyEntry(
    state,
    'sup_anil_1',
    { extraKg: 15 },
    '2026-12-08T10:05:00.000Z'
  ).state;

  state = addSupplyEntry(
    state,
    {
      id: 'sup_anil_2',
      date: '2026-12-10',
      farmerName: 'Anil Deshmukh',
      vehicleNumber: 'MH-12-TR-8841',
      productVariety: 'Chana Kabuli',
      packet: 25,
      weightPerPacket: 50,
      extraKg: 0,
      price: 68,
    },
    '2026-12-10T11:20:00.000Z'
  ).state;

  state = addTransactionEntry(
    state,
    {
      id: 'tx_anil_1',
      date: '2026-12-10',
      farmerName: 'Anil Deshmukh',
      grainVarieties: 'Soybean JS-335, Chana Kabuli',
      totalAmount: 177690,
      depositedBy: 'Kisan Mandi Desk',
      depositedTo: 'Anil Deshmukh — BOI *3190',
      cashDeposited: 125000,
    },
    '2026-12-10T16:40:00.000Z'
  ).state;

  // 2. Bhavna Patel (Settled)
  state = addSupplyEntry(
    state,
    {
      id: 'sup_bhavna_1',
      date: '2026-12-09',
      farmerName: 'Bhavna Patel',
      vehicleNumber: 'GJ-03-AT-4821',
      productVariety: 'Sharbati Wheat',
      packet: 60,
      weightPerPacket: 50,
      extraKg: 40,
      price: 32,
    },
    '2026-12-09T08:45:00.000Z'
  ).state;

  state = addTransactionEntry(
    state,
    {
      id: 'tx_bhavna_1',
      date: '2026-12-09',
      farmerName: 'Bhavna Patel',
      grainVarieties: 'Sharbati Wheat',
      totalAmount: 97280,
      depositedBy: 'Patel Agro Traders',
      depositedTo: 'Bhavna Patel — SBI *4421',
      cashDeposited: 97280,
    },
    '2026-12-09T14:10:00.000Z'
  ).state;

  // 3. Harpreet Singh (Overpayment -> Balance Due 0, Extra Payment 4,550)
  state = addSupplyEntry(
    state,
    {
      id: 'sup_harpreet_1',
      date: '2026-12-11',
      farmerName: 'Harpreet Singh',
      vehicleNumber: 'PB-10-EX-2190',
      productVariety: 'Basmati 1121',
      packet: 80,
      weightPerPacket: 40,
      extraKg: 25,
      price: 42,
    },
    '2026-12-11T08:15:00.000Z'
  ).state;

  state = addTransactionEntry(
    state,
    {
      id: 'tx_harpreet_1',
      date: '2026-12-11',
      farmerName: 'Harpreet Singh',
      grainVarieties: 'Basmati 1121',
      totalAmount: 135450,
      depositedBy: 'Mandi Settlement Acct',
      depositedTo: 'Harpreet Singh — PNB *7714',
      cashDeposited: 140000,
    },
    '2026-12-11T12:30:00.000Z'
  ).state;

  // 4. Mahesh Yadav (Two partial cash installments -> Balance Due 11,480)
  state = addSupplyEntry(
    state,
    {
      id: 'sup_mahesh_1',
      date: '2026-12-06',
      farmerName: 'Mahesh Yadav',
      vehicleNumber: 'MP-09-GH-5102',
      productVariety: 'Yellow Maize',
      packet: 55,
      weightPerPacket: 50,
      extraKg: 20,
      price: 24,
    },
    '2026-12-06T10:10:00.000Z'
  ).state;

  state = addTransactionEntry(
    state,
    {
      id: 'tx_mahesh_1',
      date: '2026-12-07',
      farmerName: 'Mahesh Yadav',
      grainVarieties: 'Yellow Maize',
      totalAmount: 66480,
      depositedBy: 'Shree Grain Depot',
      depositedTo: 'Cash Counter Receipt',
      cashDeposited: 40000,
    },
    '2026-12-07T15:00:00.000Z'
  ).state;

  state = addTransactionEntry(
    state,
    {
      id: 'tx_mahesh_2',
      date: '2026-12-10',
      farmerName: 'Mahesh Yadav',
      grainVarieties: 'Yellow Maize',
      totalAmount: 26480,
      depositedBy: 'Shree Grain Depot',
      depositedTo: 'Mahesh Yadav — UPI *8820',
      cashDeposited: 15000,
    },
    '2026-12-10T17:45:00.000Z'
  ).state;

  // 5. Ramesh Kumar (Cash transaction edited v1 -> v2, Settled)
  state = addSupplyEntry(
    state,
    {
      id: 'sup_ramesh_1',
      date: '2026-12-05',
      farmerName: 'Ramesh Kumar',
      vehicleNumber: 'RJ-14-CV-9012',
      productVariety: 'Mustard Bold',
      packet: 30,
      weightPerPacket: 50,
      extraKg: 10,
      price: 58,
    },
    '2026-12-05T09:00:00.000Z'
  ).state;

  state = addTransactionEntry(
    state,
    {
      id: 'tx_ramesh_1',
      date: '2026-12-06',
      farmerName: 'Ramesh Kumar',
      grainVarieties: 'Mustard Bold',
      totalAmount: 87580,
      depositedBy: 'Kisan Mandi Desk',
      depositedTo: 'Ramesh Kumar — HDFC *1042',
      cashDeposited: 80000,
    },
    '2026-12-06T11:30:00.000Z'
  ).state;

  state = updateTransactionEntry(
    state,
    'tx_ramesh_1',
    { cashDeposited: 87580 },
    '2026-12-06T13:15:00.000Z'
  ).state;

  // 6. Suresh Verma (Extra Payment 2,500)
  state = addSupplyEntry(
    state,
    {
      id: 'sup_suresh_1',
      date: '2026-12-11',
      farmerName: 'Suresh Verma',
      vehicleNumber: 'UP-32-MK-3318',
      productVariety: 'Lokwan Wheat',
      packet: 45,
      weightPerPacket: 50,
      extraKg: 0,
      price: 30,
    },
    '2026-12-11T09:50:00.000Z'
  ).state;

  state = addTransactionEntry(
    state,
    {
      id: 'tx_suresh_1',
      date: '2026-12-11',
      farmerName: 'Suresh Verma',
      grainVarieties: 'Lokwan Wheat',
      totalAmount: 67500,
      depositedBy: 'Verma Agro Mills',
      depositedTo: 'Suresh Verma — SBI *6639',
      cashDeposited: 70000,
    },
    '2026-12-11T14:25:00.000Z'
  ).state;

  return state;
}
