/* ============================================================
   CanchaBook — Utils
   Date, currency and formatting helpers. All dates are handled
   in local time; no UTC conversions anywhere.
   ============================================================ */

const Utils = (() => {

  /** Format an integer COP amount: 80000 -> "$80.000" */
  function formatCOP(amount) {
    const n = Math.round(Number(amount) || 0);
    return '$' + n.toLocaleString('es-CO', { maximumFractionDigits: 0 });
  }

  /** Parse a user-entered price like "70.000" or "70000" -> 70000 */
  function parseCOP(str) {
    if (str == null) return 0;
    const cleaned = String(str).replace(/[^\d]/g, '');
    return parseInt(cleaned, 10) || 0;
  }

  /** YYYY-MM-DD for a Date object (local timezone). */
  function toISODate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  /** Parse "YYYY-MM-DD" into a local Date at midnight. */
  function parseISODate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  /** Today as YYYY-MM-DD. */
  function todayISO() {
    return toISODate(new Date());
  }

  /**
   * The current week as an array of 7 ISO dates, Monday-first.
   */
  function currentWeek() {
    const now = new Date();
    const day = now.getDay(); // 0 = Sunday
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMonday);
    const days = [];
    for (let i = 0; i < 7; i++) {
      days.push(toISODate(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i)));
    }
    return days;
  }

  /** Short weekday name in Spanish, e.g. "lun". */
  function weekdayShort(iso) {
    return parseISODate(iso).toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', '');
  }

  /** Long-ish date label, e.g. "12 dic". */
  function dateLabel(iso) {
    return parseISODate(iso).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  }

  /** "2026-12-23" -> "23/12/2026" */
  function formatDateLong(iso) {
    const d = parseISODate(iso);
    return d.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  /** Minutes since midnight for "HH:MM". */
  function timeToMinutes(t) {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
  }

  /** "HH:MM" -> "6:00 PM" style 12h label. */
  function formatTime12(t) {
    const [h, m] = t.split(':').map(Number);
    const period = h >= 12 ? 'p.m.' : 'a.m.';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:${String(m).padStart(2, '0')} ${period}`;
  }

  /** List of "HH:MM" hour labels from openHour to closeHour (exclusive end). */
  function hourSlots(openHour, closeHour) {
    const slots = [];
    for (let h = openHour; h < closeHour; h++) {
      slots.push(`${String(h).padStart(2, '0')}:00`);
    }
    return slots;
  }

  /** "HH:MM" + durationMinutes -> "HH:MM" end time. */
  function addMinutes(time, mins) {
    const total = timeToMinutes(time) + mins;
    const h = Math.floor(total / 60) % 24;
    const m = total % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  /**
   * Validate a Colombian mobile number: 10 digits starting with 3.
   * Accepts formats like 3001234567, 300 123 4567, +57 300 123 4567.
   * Returns normalized "3001234567" or null.
   */
  function normalizePhone(input) {
    if (!input) return null;
    let digits = String(input).replace(/\D/g, '');
    if (digits.startsWith('57') && digits.length === 12) digits = digits.slice(2);
    if (digits.length === 10 && digits.startsWith('3')) return digits;
    return null;
  }

  /** Format stored phone for display: 3001234567 -> "300 123 4567" */
  function formatPhone(phone) {
    const d = String(phone || '').replace(/\D/g, '');
    if (d.length === 10) return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
    return phone || '';
  }

  /** Escape HTML to prevent XSS when injecting user data. */
  function escapeHTML(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /** Generate a short booking code like "CB-8F3K2". */
  function bookingCode() {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
    return `CB-${code}`;
  }

  /** Simple toast notification. */
  function toast(message, type = '') {
    let el = document.querySelector('.toast');
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = `toast show ${type}`;
    clearTimeout(el._t);
    el._t = setTimeout(() => { el.className = 'toast'; }, 3200);
  }

  /** Human-readable status label in Spanish. */
  function statusLabel(status) {
    return {
      confirmed: 'Confirmada',
      pending: 'Abono pendiente',
      cancelled: 'Cancelada',
      maintenance: 'Mantenimiento',
    }[status] || status;
  }

  /**
   * Check whether a booking can still be cancelled:
   * only if it starts more than `hours` hours from now.
   */
  function canCancel(booking, hours = 4) {
    if (!booking || booking.status === 'cancelled') return false;
    const start = new Date(
      `${booking.date}T${booking.startTime}:00`
    ).getTime();
    return start - Date.now() > hours * 3600 * 1000;
  }

  return {
    formatCOP, parseCOP,
    toISODate, parseISODate, todayISO, currentWeek,
    weekdayShort, dateLabel, formatDateLong,
    timeToMinutes, formatTime12, hourSlots, addMinutes,
    normalizePhone, formatPhone,
    escapeHTML, bookingCode, toast, statusLabel, canCancel,
  };
})();
