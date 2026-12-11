# Session Change Log (`CHANGES_README.md`)

> Living session log recording requirements, architecture decisions, and updates.
> Main specification remains in [`README.md`](./README.md).

---

## Session Entries — 2026-12-11

### 1. Separate Change-Log README Created (`16:12 IST`)
- **User Request:** Create a separate README file to track conversation changes going forward.
- **Action Taken:** Created `/Users/rajpatel/app/CHANGES_README.md`.

### 2. GrainLedger Application Built (`16:15 IST`)
- **User Request:** Build **GrainLedger** (`Procurement & Settlement`) with centered `1520px` sticky header, global Farmer Name search (`/` shortcut), status filter pills with per-module live counts, 10-column Farmer Supply (read-only auto-calculated weight/amount, no override controls), 9-column Cash Ledger (highest deposit default, clean `₹0` balances, separate Extra Payment, smart farmer lookup without Settlement Status box), A–Z Farmer Directory with `A–Z` rail and slide-over Chronological Profile, spinner-free empty-default inputs, native cross-module version tracking (`Rev #N`, `vN` badges, Version History drawer with 1-click restore, JSON export, sample/blank reset), `server.mjs` + `/api/state` (`data/ledger.json`) + `localStorage` fallback, and `node:test` suite.
- **Action Taken:** Implemented `server.mjs`, `public/js/ledgerEngine.js`, `public/js/store.js`, `public/js/app.js`, modules (`supplyModule.js`, `cashModule.js`, `directoryModule.js`), modal/drawer components (`supplyModal.js`, `cashModal.js`, `profileDrawer.js`, `versionDrawer.js`), `public/styles/app.css`, `tests/grainledger.test.js`, and updated `package.json` & `README.md`. Fixed `/` shortcut focus timing in `public/js/app.js` so `/` focuses search without inserting a literal slash.

### 3. Money Lending Module Added (`16:42 IST`)
- **User Request:** Add a **Money Lending** tab next to Farmer Directory (plus header/module add actions) to add multiple customers with columns **Date**, **Customer Name**, **Total Amount**, **Rate %**, **Rate % × Amount** (Monthly Interest), **Total Interest** (tracked separately across completed monthly anniversary cycles), and **Final Amount**, with automatic monthly interest incrementing on each month's matching calendar date.
- **Action Taken:** Extended `public/js/ledgerEngine.js`, `public/js/store.js`, `public/index.html`, `public/js/app.js`, `public/js/components/versionDrawer.js`, `public/styles/app.css`, and `tests/grainledger.test.js`; added `public/js/modules/lendingModule.js` and `public/js/components/lendingModal.js`; updated `README.md` and seeded demo lending records in `data/ledger.json`.

### 4. Connected Git Remote & Pushed to GitHub (`16:52 IST`)
- **User Request:** Connect `/Users/rajpatel/app` to `https://github.com/patelraj78-alt/Project-2` and push updated code to GitHub automatically as edits are made.
- **Action Taken:** Initialized `main` tracking `origin/main` (`https://github.com/patelraj78-alt/Project-2.git`), preserved `.gitignore` so `data/` remains untracked, and committed/pushed the GrainLedger + Money Lending codebase.
