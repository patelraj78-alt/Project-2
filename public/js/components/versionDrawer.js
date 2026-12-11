import {
  escapeHtml,
  formatDiffValue,
  formatTimestamp,
  ICONS,
} from '../format.js';

function getActionMeta(action) {
  switch (action) {
    case 'created':
      return { label: 'Created', cls: 'rev-created' };
    case 'updated':
      return { label: 'Updated', cls: 'rev-updated' };
    case 'restored':
      return { label: 'Restored', cls: 'rev-restored' };
    case 'deleted':
      return { label: 'Archived', cls: 'rev-deleted' };
    default:
      return { label: action, cls: '' };
  }
}

export function renderVersionDrawer(snapshot) {
  const { data, ui } = snapshot;
  if (!ui.versionDrawerOpen) return '';

  const filtered = data.revisions.filter((rev) => {
    if (ui.versionFilterRecordId && rev.recordId !== ui.versionFilterRecordId) {
      return false;
    }
    if (ui.versionFilterModule !== 'all' && rev.module !== ui.versionFilterModule) {
      return false;
    }
    return true;
  });

  // Identify latest revision per record so we don't show a redundant "Restore" button on the already active latest state
  const latestRevisionByRecord = new Map();
  for (const rev of data.revisions) {
    if (!latestRevisionByRecord.has(rev.recordId)) {
      latestRevisionByRecord.set(rev.recordId, rev.id);
    }
  }

  return `
    <div class="drawer-backdrop" data-action="close-version-drawer" aria-hidden="true"></div>
    <aside
      class="drawer-panel"
      role="dialog"
      aria-modal="true"
      aria-labelledby="version-drawer-title"
    >
      <div class="drawer-header">
        <div>
          <h2 id="version-drawer-title" class="drawer-title">Native Version History</h2>
          <p class="drawer-subtitle">
            Immutable revision snapshots maintained across Farmer Supply and Cash Ledger.
          </p>
        </div>
        <button
          type="button"
          class="icon-btn"
          data-action="close-version-drawer"
          aria-label="Close version history"
        >${ICONS.close}</button>
      </div>

      <div class="version-filter-bar">
        ${
          ui.versionFilterRecordId
            ? `
          <div class="record-filter-banner">
            <span>Filtered to selected entry</span>
            <button type="button" class="link-btn" data-action="clear-record-history-filter">Show all revisions</button>
          </div>
        `
            : `
          <div class="profile-subtabs" role="tablist" aria-label="Filter revisions by module">
            <button
              type="button"
              class="subtab-btn ${ui.versionFilterModule === 'all' ? 'is-active' : ''}"
              data-action="set-version-module"
              data-module="all"
            >All (${data.revisions.length})</button>
            <button
              type="button"
              class="subtab-btn ${ui.versionFilterModule === 'supply' ? 'is-active' : ''}"
              data-action="set-version-module"
              data-module="supply"
            >Farmer Supply</button>
            <button
              type="button"
              class="subtab-btn ${ui.versionFilterModule === 'ledger' ? 'is-active' : ''}"
              data-action="set-version-module"
              data-module="ledger"
            >Cash Ledger</button>
          </div>
        `
        }
      </div>

      <div class="drawer-body">
        ${
          filtered.length === 0
            ? `<div class="empty-state"><p class="empty-title">No revisions recorded yet</p></div>`
            : `
          <div class="revision-list">
            ${filtered
              .map((rev) => {
                const actionMeta = getActionMeta(rev.action);
                const isLatestForRecord = latestRevisionByRecord.get(rev.recordId) === rev.id;
                const canRestore = !isLatestForRecord || rev.action === 'deleted';

                return `
                  <article class="revision-card">
                    <div class="revision-top">
                      <div class="revision-badges">
                        <span class="rev-num tabular">#${rev.revisionNumber}</span>
                        <span class="rev-action ${actionMeta.cls}">${escapeHtml(actionMeta.label)}</span>
                        <span class="rev-module">${rev.module === 'supply' ? 'Farmer Supply' : 'Cash Ledger'}</span>
                        <span class="version-chip ${rev.versionAfter > 1 ? 'is-edited' : ''}">v${rev.versionAfter}</span>
                      </div>
                      <span class="rev-time tabular">${formatTimestamp(rev.timestamp)}</span>
                    </div>

                    <div class="revision-head-line">
                      <strong>${escapeHtml(rev.farmerName)}</strong>
                      <span class="rev-summary">${escapeHtml(rev.summary)}</span>
                    </div>

                    ${
                      Array.isArray(rev.changes) && rev.changes.length > 0
                        ? `
                      <div class="diff-list">
                        ${rev.changes
                          .slice(0, 6)
                          .map((diff) => {
                            const beforeStr =
                              diff.before === null || diff.before === undefined
                                ? null
                                : formatDiffValue(diff.field, diff.before);
                            const afterStr = formatDiffValue(diff.field, diff.after);
                            return `
                              <div class="diff-row">
                                <span class="diff-label">${escapeHtml(diff.label)}</span>
                                <span class="diff-values tabular">
                                  ${
                                    beforeStr !== null
                                      ? `<span class="diff-before">${escapeHtml(beforeStr)}</span> <span aria-hidden="true">→</span> `
                                      : ''
                                  }
                                  <span class="diff-after">${escapeHtml(afterStr)}</span>
                                </span>
                              </div>
                            `;
                          })
                          .join('')}
                        ${
                          rev.changes.length > 6
                            ? `<div class="diff-more">+${rev.changes.length - 6} more fields captured in snapshot</div>`
                            : ''
                        }
                      </div>
                    `
                        : ''
                    }

                    ${
                      canRestore && rev.action !== 'deleted'
                        ? `
                      <div class="revision-actions">
                        <button
                          type="button"
                          class="btn btn-ghost btn-xs"
                          data-action="restore-revision"
                          data-rev-id="${escapeHtml(rev.id)}"
                        >${ICONS.restore} Restore v${rev.versionAfter}</button>
                      </div>
                    `
                        : rev.action === 'deleted'
                        ? `
                      <div class="revision-actions">
                        <span class="muted-note">Archived — restore an earlier version below to recover.</span>
                      </div>
                    `
                        : ''
                    }
                  </article>
                `;
              })
              .join('')}
          </div>
        `
        }
      </div>

      <div class="drawer-footer">
        <button type="button" class="btn btn-ghost btn-sm" data-action="export-json">
          ${ICONS.download} Export JSON Backup
        </button>
        <div class="drawer-footer-right">
          <button type="button" class="btn btn-ghost btn-sm" data-action="reset-demo">
            Reset Sample Data
          </button>
          <button type="button" class="btn btn-danger-ghost btn-sm" data-action="clear-all">
            Clear All
          </button>
        </div>
      </div>
    </aside>
  `;
}
