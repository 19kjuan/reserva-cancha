/* ============================================================
   CanchaBook — Public booking page logic
   Renders the weekly availability grid, handles the booking
   modal (with simulated payment) and the "Mis reservas" lookup.
   ============================================================ */

(() => {
  'use strict';

  /* ---------------- state ---------------- */
  let selectedCourtId = null;
  let pendingSlot = null; // { courtId, date, startTime, endTime, amount }
  let lastFocused = null;

  const $ = (sel) => document.querySelector(sel);

  /* ---------------- init ---------------- */

  function init() {
    Store.init();
    fillOrgInfo();
    renderCourtPills();
    renderCalendar();
    bindEvents();
    $('#year').textContent = new Date().getFullYear();
  }

  function fillOrgInfo() {
    const org = Store.getOrganization();
    if (!org) return;
    $('#brandName').textContent = org.name;
    $('#brandSub').textContent = 'Valledupar · Cesar';
    $('#headerPhone').textContent = Utils.formatPhone(org.phone);
    $('#headerPhone').href = 'tel:+' + '57' + org.phone;
    $('#footerName').textContent = org.name;
    $('#footerAddress').textContent = org.address;
    $('#footerPhone').textContent = Utils.formatPhone(org.phone);
    $('#footerPhone').href = 'tel:+57' + org.phone;
    const wa = Store.getSettings().whatsappNumber || ('57' + org.phone);
    $('#footerWhatsapp').href = 'https://wa.me/' + wa;
    $('#orgAddress').textContent = org.address + '. Parqueadero disponible para clientes.';
  }

  /* ---------------- court pills ---------------- */

  function renderCourtPills() {
    const courts = Store.getCourts();
    if (!courts.length) return;
    if (!selectedCourtId || !courts.find(c => c.id === selectedCourtId)) {
      selectedCourtId = courts[0].id;
    }
    const wrap = $('#courtPills');
    wrap.innerHTML = '';
    courts.forEach(c => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'court-pill' + (c.id === selectedCourtId ? ' active' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', c.id === selectedCourtId ? 'true' : 'false');
      btn.innerHTML = `
        <span class="pill-dot" style="background:${surfaceColor(c.surface)}"></span>
        <span>${Utils.escapeHTML(c.name)}</span>
        <span class="pill-price">${Utils.formatCOP(dayPrice(c))}</span>`;
      btn.addEventListener('click', () => {
        selectedCourtId = c.id;
        renderCourtPills();
        renderCalendar();
      });
      wrap.appendChild(btn);
    });
  }

  function surfaceColor(surface) {
    return /pádel|padel/i.test(surface) ? '#8B5CF6' : '#22C55E';
  }

  /* Day = before 6pm and from 6am; night = 18:00-05:59 (matches seed logic). */
  function priceForHour(court, hour) {
    return (hour >= 18 || hour < 6) ? court.priceNight : court.priceDay;
  }
  function dayPrice(court) { return court.priceDay; }

  /* ---------------- calendar ---------------- */

  function renderCalendar() {
    const court = Store.getCourt(selectedCourtId);
    const grid = $('#calendarGrid');
    if (!court || !grid) return;

    const week = Utils.currentWeek();
    const today = Utils.todayISO();
    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    // Collect bookings for the whole week once.
    const allBookings = Store.getBookings().filter(b =>
      b.courtId === court.id && week.includes(b.date) && b.status !== 'cancelled');

    grid.innerHTML = '';

    // Corner cell (sticky)
    const corner = document.createElement('div');
    corner.className = 'cal-cell-time cal-corner';
    corner.textContent = 'Hora';
    grid.appendChild(corner);

    // Day headers
    week.forEach(date => {
      const head = document.createElement('div');
      const isToday = date === today;
      head.className = 'cal-head' + (isToday ? ' today' : '');
      head.setAttribute('role', 'columnheader');
      head.innerHTML = `${Utils.weekdayShort(date).toUpperCase()}<span class="day-num">${Utils.dateLabel(date)}${isToday ? ' · Hoy' : ''}</span>`;
      grid.appendChild(head);
    });

    // Time rows
    const slots = Utils.hourSlots(court.openHour, court.closeHour);
    slots.forEach(startTime => {
      const timeCell = document.createElement('div');
      timeCell.className = 'cal-cell-time';
      timeCell.textContent = Utils.formatTime12(startTime).replace(' a.m.', 'am').replace(' p.m.', 'pm');
      timeCell.setAttribute('role', 'rowheader');
      grid.appendChild(timeCell);

      const hour = parseInt(startTime.slice(0, 2), 10);
      const endTime = Utils.addMinutes(startTime, 60);
      const amount = priceForHour(court, hour);
      const slotStartMin = Utils.timeToMinutes(startTime);

      week.forEach(date => {
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'cal-cell';
        cell.setAttribute('role', 'gridcell');

        // Find a booking overlapping this slot.
        const booking = allBookings.find(b => {
          if (b.date !== date) return false;
          const b0 = Utils.timeToMinutes(b.startTime);
          const b1 = Utils.timeToMinutes(b.endTime);
          return slotStartMin < b1 && Utils.timeToMinutes(endTime) > b0;
        });

        const isPast = (date < today) ||
          (date === today && Utils.timeToMinutes(endTime) <= nowMinutes);

        let status = 'free';
        if (isPast) status = 'past';
        else if (booking) status = booking.status === 'confirmed' ? 'booked' : booking.status;

        cell.classList.add(status);
        cell.innerHTML = `
          <span class="slot-price">${Utils.formatCOP(amount)}</span>
          <span class="slot-status">${slotStatusText(status)}</span>`;

        if (status === 'free') {
          cell.setAttribute('aria-label', `Reservar ${court.name} el ${Utils.formatDateLong(date)} a las ${Utils.formatTime12(startTime)}`);
          cell.addEventListener('click', () => openBookingModal(court, date, startTime, endTime, amount));
        } else {
          cell.disabled = true;
          cell.tabIndex = -1;
        }

        grid.appendChild(cell);
      });
    });
  }

  function slotStatusText(status) {
    return {
      free: 'Disponible',
      booked: 'Ocupado',
      pending: 'Abono pend.',
      maintenance: 'Mantto.',
      past: 'Pasado',
      cancelled: 'Disponible',
    }[status] || status;
  }

  /* ---------------- booking modal ---------------- */

  function openBookingModal(court, date, startTime, endTime, amount) {
    // Re-validate slot is still free (guard against stale UI).
    if (!Store.isSlotFree(court.id, date, startTime, endTime)) {
      Utils.toast('Ese horario acaba de ser reservado. Actualiza la página.', 'error');
      renderCalendar();
      return;
    }
    pendingSlot = { courtId: court.id, date, startTime, endTime, amount };
    renderBookingForm(court);
    openModal();
  }

  function renderBookingForm(court) {
    const settings = Store.getSettings();
    const pct = settings.depositPercent ?? 30;
    const deposit = Math.round(pendingSlot.amount * pct / 100);
    const balance = pendingSlot.amount - deposit;

    $('#bookingModalTitle').textContent = 'Reservar horario';
    $('#bookingModalBody').innerHTML = `
      <div class="booking-summary">
        <div class="summary-row"><span>Cancha</span><strong>${Utils.escapeHTML(court.name)}</strong></div>
        <div class="summary-row"><span>Fecha</span><strong>${Utils.formatDateLong(pendingSlot.date)}</strong></div>
        <div class="summary-row"><span>Horario</span><strong>${Utils.formatTime12(pendingSlot.startTime)} — ${Utils.formatTime12(pendingSlot.endTime)}</strong></div>
        <div class="summary-row total"><span>Total</span><span class="price">${Utils.formatCOP(pendingSlot.amount)}</span></div>
      </div>
      <div class="deposit-box">
        Abono en línea (<strong>${pct}%</strong>): <strong>${Utils.formatCOP(deposit)}</strong> ·
        Saldo en cancha: <strong>${Utils.formatCOP(balance)}</strong>
      </div>
      <form id="bookingForm" novalidate>
        <div class="field" id="fName">
          <label for="bkName">Nombre completo</label>
          <input type="text" id="bkName" autocomplete="name" placeholder="Ej: Juan Camilo Restrepo" required>
          <span class="error-msg">Ingresa tu nombre completo.</span>
        </div>
        <div class="field" id="fPhone">
          <label for="bkPhone">Celular</label>
          <input type="tel" id="bkPhone" inputmode="tel" autocomplete="tel" placeholder="Ej: 300 123 4567" required>
          <span class="hint">Celular colombiano de 10 dígitos que inicia en 3.</span>
          <span class="error-msg">Ingresa un celular válido (10 dígitos, inicia en 3).</span>
        </div>
        <div class="field" id="fTerms">
          <label class="checkbox-row">
            <input type="checkbox" id="bkTerms" required>
            <span>Acepto los términos y condiciones: la reserva se confirma al pagar el abono y el saldo se paga en la cancha.</span>
          </label>
          <span class="error-msg">Debes aceptar los términos para continuar.</span>
        </div>
        <button type="submit" class="btn btn-primary" id="payBtn" style="width:100%">
          Pagar abono · ${Utils.formatCOP(deposit)}
        </button>
        <p class="hint mt-1" style="text-align:center">Pago seguro simulado · No se realiza ningún cargo real.</p>
      </form>`;

    $('#bookingForm').addEventListener('submit', handlePaySubmit);
    // Focus first field for keyboard users.
    setTimeout(() => $('#bkName')?.focus(), 60);
  }

  async function handlePaySubmit(e) {
    e.preventDefault();
    const court = Store.getCourt(pendingSlot.courtId);
    const settings = Store.getSettings();
    const pct = settings.depositPercent ?? 30;
    const deposit = Math.round(pendingSlot.amount * pct / 100);

    // Validate
    let valid = true;
    const name = $('#bkName').value.trim();
    const phone = Utils.normalizePhone($('#bkPhone').value);
    const terms = $('#bkTerms').checked;

    $('#fName').classList.toggle('has-error', !name);
    $('#fPhone').classList.toggle('has-error', !phone);
    $('#fTerms').classList.toggle('has-error', !terms);
    if (!name || !phone || !terms) { valid = false; }
    if (!valid) return;

    // Re-check availability right before creating.
    if (!Store.isSlotFree(pendingSlot.courtId, pendingSlot.date, pendingSlot.startTime, pendingSlot.endTime)) {
      Utils.toast('Ese horario ya no está disponible.', 'error');
      closeModal();
      renderCalendar();
      return;
    }

    // Simulated payment gateway: 1.5s loading state.
    const btn = $('#payBtn');
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> Procesando pago…`;
    await new Promise(r => setTimeout(r, 1500));

    const result = Store.createBooking({
      courtId: pendingSlot.courtId,
      date: pendingSlot.date,
      startTime: pendingSlot.startTime,
      endTime: pendingSlot.endTime,
      customerName: name,
      customerPhone: phone,
      status: 'confirmed',
      amount: pendingSlot.amount,
      depositPaid: deposit,
      paymentMethod: 'deposit',
    });

    if (!result.ok) {
      btn.disabled = false;
      btn.textContent = `Pagar abono · ${Utils.formatCOP(deposit)}`;
      Utils.toast('No se pudo reservar: el horario ya está ocupado.', 'error');
      closeModal();
      renderCalendar();
      return;
    }

    renderSuccess(court, result.booking, deposit);
    renderCalendar();
    renderCourtPills();
  }

  function renderSuccess(court, booking, deposit) {
    $('#bookingModalTitle').textContent = '¡Reserva confirmada!';
    $('#bookingModalBody').innerHTML = `
      <div class="success-screen">
        <div class="success-icon">
          <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </div>
        <h3 style="font-size:1.4rem">Tu cancha está asegurada</h3>
        <p class="text-muted" style="font-size:.9rem;margin-top:6px">
          ${Utils.escapeHTML(court.name)} · ${Utils.formatDateLong(booking.date)} ·
          ${Utils.formatTime12(booking.startTime)} — ${Utils.formatTime12(booking.endTime)}
        </p>
        <div class="booking-code">${booking.id.slice(-6).toUpperCase()}</div>
        <div class="deposit-box" style="text-align:left">
          Abono pagado: <strong>${Utils.formatCOP(deposit)}</strong><br>
          Saldo en cancha: <strong>${Utils.formatCOP(booking.amount - deposit)}</strong>
        </div>
        <button class="btn btn-whatsapp" id="waBtn" style="width:100%">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 14.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.14-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.5 0 1.47 1.07 2.9 1.22 3.1.15.2 2.1 3.2 5.1 4.49.71.3 1.27.49 1.7.62.72.23 1.37.2 1.88.12.58-.09 1.76-.72 2.01-1.42.25-.7.25-1.29.17-1.42-.07-.13-.27-.2-.57-.35M12.05 21.79h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.9-9.88a9.82 9.82 0 0 1 9.88 9.9c0 5.45-4.43 9.88-9.89 9.88m8.42-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.14 1.59 5.94L.06 24l6.3-1.65a11.9 11.9 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.16-3.47-8.41"/></svg>
          Enviar confirmación por WhatsApp
        </button>
        <button class="btn btn-ghost mt-2" id="doneBtn">Listo</button>
      </div>`;

    $('#waBtn').addEventListener('click', () => {
      const settings = Store.getSettings();
      const waNum = settings.whatsappNumber || '57' + (Store.getOrganization()?.phone || '');
      const msg = encodeURIComponent(
        `Hola, confirmo mi reserva en ${Store.getSettings().businessName}:\n` +
        `Cancha: ${court.name}\n` +
        `Fecha: ${Utils.formatDateLong(booking.date)}\n` +
        `Horario: ${Utils.formatTime12(booking.startTime)} - ${Utils.formatTime12(booking.endTime)}\n` +
        `Código: ${booking.id.slice(-6).toUpperCase()}\n` +
        `Abono pagado: ${Utils.formatCOP(deposit)}`
      );
      window.open(`https://wa.me/${waNum}?text=${msg}`, '_blank', 'noopener');
    });
    $('#doneBtn').addEventListener('click', closeModal);
  }

  /* ---------------- modal plumbing ---------------- */

  function openModal() {
    lastFocused = document.activeElement;
    const overlay = $('#bookingModal');
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    if (!overlay.dataset.trapBound) {
      overlay.dataset.trapBound = '1';
      trapFocus(overlay);
    }
  }

  function closeModal() {
    const overlay = $('#bookingModal');
    overlay.classList.remove('open');
    document.body.style.overflow = '';
    pendingSlot = null;
    if (lastFocused) lastFocused.focus();
  }

  function trapFocus(container) {
    const focusables = () => Array.from(
      container.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
    ).filter(el => !el.disabled && el.offsetParent !== null);

    container.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { closeModal(); return; }
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault(); last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    });
  }

  /* ---------------- Mis reservas ---------------- */

  function bindEvents() {
    $('#bookingModalClose').addEventListener('click', closeModal);
    $('#bookingModal').addEventListener('click', (e) => {
      if (e.target === $('#bookingModal')) closeModal();
    });
    $('#lookupForm').addEventListener('submit', handleLookup);
  }

  function handleLookup(e) {
    e.preventDefault();
    const phone = Utils.normalizePhone($('#lookupPhone').value);
    const wrap = $('#lookupResults');
    if (!phone) {
      wrap.innerHTML = `<div class="card" style="padding:18px"><p class="text-muted">Ingresa un celular válido para consultar tus reservas.</p></div>`;
      return;
    }
    renderMyBookings(phone, wrap);
  }

  function renderMyBookings(phone, wrap) {
    const today = Utils.todayISO();
    const bookings = Store.getBookings()
      .filter(b => b.customerPhone === phone && b.date >= today && b.status !== 'cancelled')
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));

    if (!bookings.length) {
      wrap.innerHTML = `
        <div class="card empty-state" style="margin-top:16px">
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
          <h3>Sin reservas próximas</h3>
          <p>No encontramos reservas activas para este número. ¡Agenda la tuya arriba!</p>
        </div>`;
      return;
    }

    wrap.innerHTML = '';
    bookings.forEach(b => {
      const court = Store.getCourt(b.courtId);
      const item = document.createElement('div');
      item.className = 'mybooking-item';
      const canCancel = Utils.canCancel(b, 4);
      item.innerHTML = `
        <div class="mybooking-info">
          <span class="mybooking-code">${b.id.slice(-6).toUpperCase()}</span>
          <strong>${Utils.formatDateLong(b.date)} · ${Utils.formatTime12(b.startTime)}</strong>
          <span>${Utils.escapeHTML(court?.name || '')} — ${Utils.formatTime12(b.startTime)} a ${Utils.formatTime12(b.endTime)}</span>
        </div>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:8px">
          <span class="badge badge-${b.status}">${Utils.statusLabel(b.status)}</span>
          ${canCancel ? `<button class="btn btn-ghost btn-sm" data-cancel="${b.id}">Cancelar</button>` : ''}
        </div>`;
      wrap.appendChild(item);
    });

    wrap.querySelectorAll('[data-cancel]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.cancel;
        const b = Store.getBooking(id);
        if (b && confirm(`¿Cancelar la reserva del ${Utils.formatDateLong(b.date)} a las ${Utils.formatTime12(b.startTime)}?`)) {
          Store.cancelBooking(id);
          Utils.toast('Reserva cancelada. El horario quedó libre.', 'success');
          renderMyBookings(phone, wrap);
          renderCalendar();
        }
      });
    });
  }

  /* ---------------- boot ---------------- */
  document.addEventListener('DOMContentLoaded', init);
})();
