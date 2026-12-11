# GrainLedger · Procurement & Settlement

GrainLedger is a zero-dependency web application for managing agricultural grain procurement, cash settlements, farmer directories, and native cross-module version tracking.

---

## Core Modules & Features

### 1. Header & Global Toolbar
- Centered `1520px` max-width workspace with a sticky header (`GrainLedger · Procurement & Settlement`).
- Module tabs (**Farmer Supply**, **Cash Ledger**, **Farmer Directory**, **Money Lending**) displaying live active entry counts.
- Always-accessible **Add Entry** (Farmer Supply), **New Transaction** (Cash Ledger), **Add Lending** (Money Lending), and **Rev #N** (Native Version History) buttons.
- Global **Farmer Name search** (supporting the `/` keyboard shortcut) and module-scoped status filter pills (**All**, **Balance Due**, **Settled**, **Extra Payment**) with live counts.

### 2. Farmer Supply
- 10-column table: **Date**, **Farmer Name**, **Vehicle Number**, **Product Variety**, **Packet**, **Weight / Packet**, **Extra KG**, **Total Weight**, **Price**, and **Total Amount**.
- Read-only auto-calculated metrics with no manual override controls:
  - `Total Weight = (Packet × Weight / Packet) + Extra KG`
  - `Total Amount = Total Weight × Price`
- Live summary totals (**Entries**, **Packets**, **Total Weight**, **Total Amount**) and sorting (**Date**, **Total Amount**, **Total Weight**, **Farmer A–Z**).

### 3. Cash Ledger
- 9-column table: **Date**, **Farmer Name**, **Grain Varieties**, **Total Amount**, **Deposited By**, **Deposited To**, **Cash Deposited**, **Balance Due**, and **Extra Payment**.
- Default sort by **Cash Deposited (High → Low)** with additional sort options (**Low → High**, **Newest Date**, **Highest Balance Due**).
- Clean non-negative zero formatting (`₹0` minimum, no minus signs):
  - `Balance Due = max(0, Total Amount - Cash Deposited)`
  - Overpayments (`max(0, Cash Deposited - Total Amount)`) separate cleanly into **Extra Payment** (also supporting direct input without override toggle buttons).
- Smart farmer lookup in the New Transaction modal (shows supply/paid/due totals, suggests varieties, and lets you populate remaining due) with no Settlement Status box.

### 4. Farmer Directory & Chronological Profile
- Strict **A-to-Z** alphabetical farmer list grouped by letter headers with an interactive `A–Z` quick-jump rail.
- Clicking any farmer from any module opens a slide-over **Chronological Profile** combining grain supplies and cash transactions in a unified timeline sorted **most recent entry at the top**, complete with profile summary cards (**Total Supplied**, **Cash Deposited**, **Balance Due**, **Extra Payment**), activity sub-tabs (`All`, `Supplies`, `Cash`), and farmer-prefilled **Add Entry** / **New Transaction** actions.

### 5. Money Lending
- 7-column table: **Date**, **Customer Name**, **Total Amount**, **Rate %**, **Rate % × Amount** (Monthly Interest), **Total Interest**, and **Final Amount**.
- Automatic monthly anniversary cycle accrual (`completedMonths` increments on the matching calendar day of each subsequent month, with end-of-month clamping):
  - `Monthly Interest = Total Amount × (Rate % / 100)`
  - `Total Interest = Monthly Interest × Months Elapsed`
  - `Final Amount = Total Amount + Total Interest`
- Supports adding multiple customers (**Save Lending** or **Save & Add Another**), **As of** date valuation preview, summary totals, sorting, and full revision history.

### 6. Native Cross-Module Version Tracking & Persistence
- Every `create`, `edit`, `archive` (soft delete), and `restore` across Farmer Supply, Cash Ledger, and Money Lending increments the record version (`v1`, `v2`, ...) and appends an immutable revision with field-level `before → after` diffs and a full snapshot.
- Slide-over **Native Version History** drawer supports module/record filtering, 1-click snapshot restore, JSON backup export, and sample/blank data resets.
- Zero external runtime dependencies: `node:http` server (`server.mjs`) persisting state to `data/ledger.json` via `/api/state` with `localStorage` fallback.

---

## Project Structure

```text
/Users/rajpatel/app
├── package.json
├── server.mjs                          # node:http server, static assets, /api/state -> data/ledger.json
├── data/
│   └── ledger.json                     # Persistent JSON ledger state (auto-seeded on first run)
├── public/
│   ├── index.html
│   ├── styles/app.css
│   └── js/
│       ├── ledgerEngine.js             # Shared pure formulas, aggregation, sorting, versioning & seed data
│       ├── store.js                    # State store with /api/state sync + localStorage fallback
│       ├── formatters.js               # Currency, weight, date, and clean zero formatters
│       ├── app.js                      # Workspace controller, global search (/), status pills, modals
│       ├── components/
│       │   ├── supplyModal.js
│       │   ├── cashModal.js
│       │   ├── lendingModal.js
│       │   ├── profileDrawer.js
│       │   └── versionDrawer.js
│       └── modules/
│           ├── supplyModule.js
│           ├── cashModule.js
│           ├── directoryModule.js
│           └── lendingModule.js
└── tests/
    └── grainledger.test.js             # Automated unit & HTTP persistence tests (node:test)
```

---

## Running & Testing

```bash
# Start server (default http://127.0.0.1:3000, configurable via PORT)
npm start

# Run automated tests
npm test
```
