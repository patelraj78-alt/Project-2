import { cleanZero } from './ledgerEngine.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatCurrency(value) {
  const num = Number(value || 0);
  const rounded = Math.round((num + Number.EPSILON) * 100) / 100;
  const safe = cleanZero(rounded);
  const isWhole = Math.abs(safe - Math.round(safe)) < 0.005;

  if (isWhole) {
    return (
      '₹' +
      Math.round(safe).toLocaleString('en-IN', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      })
    );
  }

  return (
    '₹' +
    safe.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function formatWeight(value) {
  const num = Number(value || 0);
  const rounded = Math.round((num + Number.EPSILON) * 1000) / 1000;
  const safe = Math.abs(rounded) < 0.0005 ? 0 : cleanZero(rounded);
  return (
    safe.toLocaleString('en-IN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 3,
    }) + ' kg'
  );
}

export function formatNumber(value) {
  const num = Number(value || 0);
  const rounded = Math.round((num + Number.EPSILON) * 1000) / 1000;
  const safe = Math.abs(rounded) < 0.0005 ? 0 : cleanZero(rounded);
  return safe.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });
}

export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) return isoStr;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}
