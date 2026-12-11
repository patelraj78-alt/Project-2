import {
  buildFarmerDirectory,
  cleanZero,
  countStatuses,
  normalizeFarmerKey,
} from '../ledgerEngine.js';
import { escapeHtml, formatCurrency, formatNumber, formatWeight } from '../formatters.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function createDirectoryModule(ctx) {
  let highlightedLetter = '';

  function getSearchFiltered(state, search) {
    const { farmers } = buildFarmerDirectory(state);
    const q = normalizeFarmerKey(search);
    if (!q) return farmers;
    return farmers.filter((f) => f.key.includes(q));
  }

  function getStatusCounts(state, search) {
    const matching = getSearchFiltered(state, search);
    return countStatuses(matching, (f) => f.status);
  }

  function render(container, state, { search = '', status = 'all' } = {}) {
    const searchFiltered = getSearchFiltered(state, search);
    const farmers = searchFiltered.filter((f) => {
      if (status === 'all') return true;
      return f.status === status;
    });

    const groups = new Map();
    const visibleLetters = new Set();
    for (const f of farmers) {
      if (!groups.has(f.letter)) groups.set(f.letter, []);
      groups.get(f.letter).push(f);
      visibleLetters.add(f.letter);
    }

    const railHtml = ALPHABET.map((ch) => {
      const enabled = visibleLetters.has(ch);
      const isActive = highlightedLetter === ch && enabled;
      return `
        <button
          type="button"
          class="az-rail-btn ${isActive ? 'active' : ''}"
          data-jump-letter="${ch}"
          ${enabled ? '' : 'disabled'}
          title="${enabled ? `Jump to ${ch}` : `No farmers starting with ${ch}`}"
        >
          ${ch}
        </button>
      `;
    }).join('');

    const groupsHtml = groups.size
      ? Array.from(groups.entries())
          .map(([letter, items]) => {
            const rowsHtml = items
              .map((f) => {
                const due = cleanZero(f.balanceDue);
                const extra = cleanZero(f.extraPayment);
                const statusLabel =
                  f.status === 'due'
                    ? 'Balance Due'
                    : f.status === 'extra'
                      ? 'Extra Payment'
                      : 'Settled';

                return `
                  <button type="button" class="farmer-dir-row" data-open-farmer="${escapeHtml(f.name)}">
                    <div class="farmer-dir-main">
                      <div class="farmer-dir-name">${escapeHtml(f.name)}</div>
                      <div class="farmer-dir-meta num">
                        ${formatNumber(f.supplyCount)} supplies · ${formatNumber(f.cashCount)} cash · ${escapeHtml(f.varieties.join(', ') || 'No varieties')}
                      </div>
                    </div>
                    <div class="farmer-dir-metrics">
                      <div class="dir-metric">
                        <div class="dir-metric-label">Supplied</div>
                        <div class="dir-metric-val num">${formatCurrency(f.totalSupplied)}</div>
                        <div class="farmer-dir-meta num">${formatWeight(f.totalSupplyWeight)}</div>
                      </div>
                      <div class="dir-metric">
                        <div class="dir-metric-label">Deposited</div>
                        <div class="dir-metric-val num">${formatCurrency(f.cashDeposited)}</div>
                      </div>
                      <div class="dir-metric">
                        <div class="dir-metric-label">${extra > 0 ? 'Extra Payment' : 'Balance Due'}</div>
                        <div class="dir-metric-val num ${extra > 0 ? 'cell-extra' : due > 0 ? 'cell-due' : 'cell-zero'}">
                          ${formatCurrency(extra > 0 ? extra : due)}
                        </div>
                      </div>
                      <span class="status-badge ${f.status}">${statusLabel}</span>
                    </div>
                  </button>
                `;
              })
              .join('');

            return `
              <section class="alpha-group" id="dir-alpha-${escapeHtml(letter)}">
                <header class="alpha-group-header">
                  <span>${escapeHtml(letter)}</span>
                  <span class="num">${items.length}</span>
                </header>
                <div>${rowsHtml}</div>
              </section>
            `;
          })
          .join('')
      : `<div class="alpha-group"><div class="empty-state">No farmers match the current filters.</div></div>`;

    container.innerHTML = `
      <div class="module-bar">
        <div class="module-heading-group">
          <h1 class="module-title">Farmer Directory</h1>
          <span class="module-caption num">${farmers.length} farmer${farmers.length === 1 ? '' : 's'} · A–Z</span>
        </div>
      </div>

      <div class="directory-layout">
        <div class="directory-groups">${groupsHtml}</div>
        <nav class="az-rail" aria-label="Alphabetical quick jump">${railHtml}</nav>
      </div>
    `;

    container.querySelectorAll('.az-rail-btn[data-jump-letter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ch = btn.getAttribute('data-jump-letter');
        const target = document.getElementById(`dir-alpha-${ch}`);
        if (target) {
          highlightedLetter = ch;
          container.querySelectorAll('.az-rail-btn').forEach((b) => {
            b.classList.toggle('active', b.getAttribute('data-jump-letter') === ch);
          });
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    });

    container.querySelectorAll('.farmer-dir-row[data-open-farmer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ctx.openProfile(btn.getAttribute('data-open-farmer'));
      });
    });
  }

  return {
    render,
    getStatusCounts,
  };
}
