/* ============================================================
   CanchaBook — Admin dashboard logic
   Hash-routed SPA: Dashboard, Reservas, Canchas, Clientes,
   Reportes. All data via Store; all rendering client-side.
   ============================================================ */

(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const content = () => $('#adminContent');

  const VIEW_TITLES = {
    dashboard: ['Dashboard', 'Resumen del negocio hoy'],
    reservas: ['Reservas', 'Gestiona y filtra todas las reservas'],
    canchas: ['Canchas', 'Precios, horarios y mantenimiento'],
    clientes: ['Clientes', 'Historial y gasto por cliente'],
    reportes: ['Reportes', 'Ingresos y ocupación de los últimos 7 días'],
  };

  let editingBookingId = null;
  let lastFocused = null;

  /* ---------------- boot / router ---------------- */

  function init() {
    Store.init();
    const org = Store.getOrganization();
    if (org) $('#adminBrand').textContent = org.name;
    bindShellEvents();
    window.addEventListener('hashchange', route);
    route();
  }

  function route() {
    const hash = (location.hash || '#/dashboard').replace('#/', '');
    const view = VIEW_TITLES[hash] ? hash : 'dashboard';
    if (view !== hash) location.hash = '#/' + view;

    // Update nav active states
    document.querySelectorAll('[data-view]').forEach(el => {
      el.classList.toggle('active', el.dataset.view === view);
    });
    $('#viewTitle').textContent = VIEW_TITLES[view][0];
    $('#viewSubtitle').textContent = VIEW_TITLES[view][1];

    closeSidebar();
    render(view);
    window.scrollTo({ top: 0 });
  }

  function render(view) {
    ({
      dashboard: renderDashboard,
      reservas: renderReservas,
      canchas: renderCanchas,
      clientes: renderClientes,
      reportes: renderReportes,
    })[view]();
  }

  /* ---------------- shell events ---------------- */

  function bindShellEvents() {
    $('#menuToggle').addEventListener('click', () => {
      $('#adminSidebar').classList.add('open');
      $('#sidebarOverlay').classList.add('show');
    });
    $('#sidebarOverlay').addEventListener('click', closeSidebar);
    document.querySelectorAll('[data-view]').forEach(el => {
      el.addEventListener('click', closeSidebar);
    });
    $('#newBookingBtn').addEventListener('click', openManualModal);
    $('#resetDemo').addEventListener('click', () => {
      if (confirm('¿Reiniciar la demo? Se borrarán todas las reservas y clientes de este navegador.')) {
        Store.reset();
        Utils.toast('Demo reiniciada con datos de ejemplo.', 'success');
        render((location.hash || '#/dashboard').replace('#/', '') || 'dashboard');
      }
    });
    bindModal($('#manualModal'), $('#manualModalClose'), closeManualModal);
    bindModal($('#editModal'), $('#editModalClose'), closeEditModal);
  }

  function closeSidebar() {
    $('#adminSidebar').classList.remove('open');
    $('#sidebarOverlay').classList.remove('show');
  }

  /* ---------------- generic modal helpers ---------------- */

  function bindModal(overlay, closeBtn, onClose) {
    closeBtn.addEventListener('click', onClose);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) onClose(); });
    overlay.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key !== 'Tab') return;
      const items = Array.from(overlay.querySelectorAll(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      )).filter(el => !el.disabled && el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  function openOverlay(overlay) {
    lastFocused = document.activeElement;
    overlay.classList.add('open');
    document.body.style.overflow = 'hidden';
    const first = overlay.querySelector('input, select, button:not(.modal-close)');
    if (first) setTimeout(() => first.focus(), 60);
  }

  function closeOverlay(overlay) {
    overlay.classList.remove('open');
    document.body.style.overflow = '';
    if (lastFocused) lastFocused.focus();
  }

  function closeManualModal() { closeOverlay($('#manualModal')); }
  function closeEditModal() { closeOverlay($('#editModal')); editingBookingId = null; }

  /* ================================================================
     VIEW: DASHBOARD
     ================================================================ */

  function renderDashboard() {
    const today = Utils.todayISO();
    const courts = Store.getCourts();
    const todayBookings = Store.getBookingsForDate(today).filter(b => b.status !== 'cancelled');
    const revenueToday = Store.revenueOn(today);
    const pending = Store.pendingDeposits();

    // Weekly occupancy: booked slot-hours / total slot-hours this week.
    const week = Utils.currentWeek();
    let totalSlots = 0, bookedSlots = 0;
    courts.forEach(c => {
      const hours = c.closeHour - c.openHour;
      week.forEach(d => {
        if (d < today) return; // only count remaining days
        totalSlots += hours;
        bookedSlots += Store.getCourtDayBookings(c.id, d).length;
      });
    });
    const occupancy = totalSlots ? Math.round((bookedSlots / totalSlots) * 100) : 0;

    const upcoming = Store.getBookings()
      .filter(b => b.date >= today && b.status !== 'cancelled')
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
      .slice(0, 8);

    content().innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card accent">
          <span class="kpi-label">Ingresos hoy</span>
          <span class="kpi-value">${Utils.formatCOP(revenueToday)}</span>
          <span class="kpi-sub">${todayBookings.length} reservas activas</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Reservas hoy</span>
          <span class="kpi-value">${todayBookings.length}</span>
          <span class="kpi-sub">${pending.filter(b => b.date === today).length} con abono pendiente</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Ocupación semanal</span>
          <span class="kpi-value">${occupancy}%</span>
          <span class="kpi-sub">${bookedSlots} de ${totalSlots} horas restantes</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">Abonos pendientes</span>
          <span class="kpi-value">${pending.length}</span>
          <span class="kpi-sub">${Utils.formatCOP(pending.reduce((s, b) => s + Math.max(0, b.amount - b.depositPaid), 0))} por cobrar</span>
        </div>
      </div>

      <div class="admin-section">
        <h2>Timeline de hoy · ${Utils.dateLabel(today)}</h2>
        ${courts.map(c => timelineHTML(c, today)).join('')}
        ${courts.length ? '' : '<p class="text-muted">No hay canchas configuradas.</p>'}
      </div>

      <div class="admin-section">
        <div class="section-actions">
          <h2>Próximas reservas</h2>
          <a class="btn btn-outline btn-sm" href="#/reservas">Ver todas</a>
        </div>
        ${upcoming.length ? upcomingTableHTML(upcoming) : emptyState('Sin reservas próximas', 'No hay reservas activas en los próximos días.')}
      </div>`;

    bindUpcomingActions();
  }

  function timelineHTML(court, date) {
    const openMin = court.openHour * 60;
    const spanMin = (court.closeHour - court.openHour) * 60;
    const bookings = Store.getCourtDayBookings(court.id, date);

    const blocks = bookings.map(b => {
      const left = ((Utils.timeToMinutes(b.startTime) - openMin) / spanMin) * 100;
      const width = ((Utils.timeToMinutes(b.endTime) - Utils.timeToMinutes(b.startTime)) / spanMin) * 100;
      const cls = b.status === 'maintenance' ? 'maintenance' : b.status;
      const label = b.status === 'maintenance' ? 'MANT.' : Utils.formatTime12(b.startTime);
      return `<div class="timeline-block ${cls}" style="left:${left}%;width:${width}%" title="${Utils.escapeHTML(b.customerName)} · ${Utils.formatTime12(b.startTime)}">${label}</div>`;
    }).join('');

    return `
      <div class="timeline-court">
        <div class="timeline-court-name"><span>${Utils.escapeHTML(court.name)}</span><span class="text-muted">${Utils.formatTime12(String(court.openHour).padStart(2,'0')+':00')} – ${Utils.formatTime12(String(court.closeHour).padStart(2,'0')+':00')}</span></div>
        <div class="timeline-track">${blocks}</div>
        <div class="timeline-hours"><span>${court.openHour}:00</span><span>${court.closeHour}:00</span></div>
      </div>`;
  }

  function upcomingTableHTML(bookings) {
    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Fecha</th><th>Cancha</th><th>Horario</th><th>Cliente</th><th>Total</th><th>Estado</th><th></th></tr></thead>
          <tbody>
            ${bookings.map(b => {
              const court = Store.getCourt(b.courtId);
              return `<tr>
                <td>${Utils.formatDateLong(b.date)}</td>
                <td>${Utils.escapeHTML(court?.name || '—')}</td>
                <td class="num">${Utils.formatTime12(b.startTime)}</td>
                <td>${Utils.escapeHTML(b.customerName)}<br><span class="text-muted" style="font-size:.78rem">${Utils.formatPhone(b.customerPhone)}</span></td>
                <td class="num">${Utils.formatCOP(b.amount)}</td>
                <td><span class="badge badge-${b.status}">${Utils.statusLabel(b.status)}</span></td>
                <td class="row-actions">
                  ${b.status === 'pending' ? `<button class="btn btn-primary btn-sm" data-action="paid" data-id="${b.id}">Marcar pagado</button>` : ''}
                  ${b.status !== 'cancelled' && b.status !== 'maintenance' ? `<button class="btn btn-ghost btn-sm" data-action="cancel" data-id="${b.id}">Cancelar</button>` : ''}
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function bindUpcomingActions() {
    content().querySelectorAll('[data-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        if (btn.dataset.action === 'paid') {
          Store.markDepositPaid(id);
          Utils.toast('Abono marcado como pagado.', 'success');
        } else if (confirm('¿Cancelar esta reserva?')) {
          Store.cancelBooking(id);
          Utils.toast('Reserva cancelada.', 'success');
        }
        render('dashboard');
      });
    });
  }

  /* ================================================================
     VIEW: RESERVAS
     ================================================================ */

  function renderReservas() {
    const courts = Store.getCourts();
    const today = Utils.todayISO();
    const week = Utils.currentWeek();

    content().innerHTML = `
      <div class="admin-section">
        <div class="section-actions">
          <h2>Reservas</h2>
          <button class="btn btn-primary btn-sm" id="resNewBtn">+ Nueva reserva</button>
        </div>
        <div class="filters-bar">
          <div class="field">
            <label for="fltDate">Fecha</label>
            <input type="date" id="fltDate" value="${today}">
          </div>
          <div class="field">
            <label for="fltCourt">Cancha</label>
            <select id="fltCourt">
              <option value="">Todas</option>
              ${courts.map(c => `<option value="${c.id}">${Utils.escapeHTML(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label for="fltStatus">Estado</label>
            <select id="fltStatus">
              <option value="">Todos</option>
              <option value="confirmed">Confirmada</option>
              <option value="pending">Abono pendiente</option>
              <option value="cancelled">Cancelada</option>
              <option value="maintenance">Mantenimiento</option>
            </select>
          </div>
        </div>
        <div id="resTable"></div>
      </div>`;

    const applyFilters = () => {
      const date = $('#fltDate').value || today;
      const courtId = $('#fltCourt').value;
      const status = $('#fltStatus').value;

      let rows = Store.getBookingsForDate(date);
      if (courtId) rows = rows.filter(b => b.courtId === courtId);
      if (status) rows = rows.filter(b => b.status === status);
      rows.sort((a, b) => a.startTime.localeCompare(b.startTime));

      const wrap = $('#resTable');
      if (!rows.length) {
        wrap.innerHTML = emptyState('No hay reservas para este día',
          'Prueba cambiando los filtros o crea una reserva manual.');
        return;
      }
      wrap.innerHTML = `
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Hora</th><th>Cancha</th><th>Cliente</th><th>Teléfono</th><th>Total</th><th>Abono</th><th>Estado</th><th>Acciones</th></tr></thead>
            <tbody>
              ${rows.map(b => {
                const court = Store.getCourt(b.courtId);
                const editable = b.status !== 'cancelled' && b.status !== 'maintenance';
                return `<tr>
                  <td class="num">${Utils.formatTime12(b.startTime)} – ${Utils.formatTime12(b.endTime)}</td>
                  <td>${Utils.escapeHTML(court?.name || '—')}</td>
                  <td>${Utils.escapeHTML(b.customerName)}</td>
                  <td>${Utils.formatPhone(b.customerPhone) || '—'}</td>
                  <td class="num">${Utils.formatCOP(b.amount)}</td>
                  <td class="num">${b.depositPaid ? Utils.formatCOP(b.depositPaid) : '—'}</td>
                  <td><span class="badge badge-${b.status}">${Utils.statusLabel(b.status)}</span></td>
                  <td class="row-actions">
                    ${b.status === 'pending' ? `<button class="btn btn-primary btn-sm" data-res="paid" data-id="${b.id}">Pagado</button>` : ''}
                    ${editable ? `<button class="btn btn-outline btn-sm" data-res="edit" data-id="${b.id}">Editar</button>` : ''}
                    ${editable ? `<button class="btn btn-ghost btn-sm" data-res="cancel" data-id="${b.id}">Cancelar</button>` : ''}
                  </td>
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>`;
      bindResActions();
    };

    ['fltDate', 'fltCourt', 'fltStatus'].forEach(id =>
      $('#' + id).addEventListener('change', applyFilters));
    $('#fltDate').addEventListener('input', applyFilters);
    $('#resNewBtn').addEventListener('click', openManualModal);

    applyFilters();
  }

  function bindResActions() {
    content().querySelectorAll('[data-res]').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.id;
        const action = btn.dataset.res;
        if (action === 'paid') {
          Store.markDepositPaid(id);
          Utils.toast('Abono marcado como pagado.', 'success');
        } else if (action === 'cancel') {
          if (!confirm('¿Cancelar esta reserva? El horario quedará libre.')) return;
          Store.cancelBooking(id);
          Utils.toast('Reserva cancelada.', 'success');
        } else if (action === 'edit') {
          openEditModal(id);
          return;
        }
        render('reservas');
      });
    });
  }

  /* ---------------- manual booking modal ---------------- */

  function openManualModal() {
    const courts = Store.getCourts();
    const today = Utils.todayISO();
    $('#manualModalTitle').textContent = 'Nueva reserva';
    $('#manualModalBody').innerHTML = `
      <form id="manualForm" novalidate>
        <div class="field">
          <label for="mCourt">Cancha</label>
          <select id="mCourt" required>
            ${courts.map(c => `<option value="${c.id}">${Utils.escapeHTML(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="mDate">Fecha</label>
          <input type="date" id="mDate" value="${today}" required>
        </div>
        <div class="slot-picker">
          <div class="field" style="flex:1">
            <label for="mStart">Hora inicio</label>
            <select id="mStart"></select>
          </div>
          <div class="field" style="flex:1">
            <label for="mEnd">Hora fin</label>
            <select id="mEnd"></select>
          </div>
        </div>
        <div class="field">
          <label for="mName">Cliente</label>
          <input type="text" id="mName" placeholder="Nombre completo" required>
        </div>
        <div class="field">
          <label for="mPhone">Celular</label>
          <input type="tel" id="mPhone" inputmode="tel" placeholder="300 123 4567" required>
        </div>
        <div class="field">
          <label for="mAmount">Valor total (COP)</label>
          <input type="text" id="mAmount" inputmode="numeric" placeholder="80000">
          <span class="hint">Déjalo vacío para calcularlo según la tarifa de la cancha.</span>
        </div>
        <div class="field">
          <label for="mPay">Pago</label>
          <select id="mPay">
            <option value="cash">Pagado en efectivo</option>
            <option value="deposit">Abono pendiente</option>
          </select>
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%">Crear reserva</button>
      </form>`;

    fillHourSelects();
    $('#mCourt').addEventListener('change', fillHourSelects);
    $('#manualForm').addEventListener('submit', handleManualSubmit);
    openOverlay($('#manualModal'));
  }

  function fillHourSelects() {
    const court = Store.getCourt($('#mCourt')?.value) || Store.getCourts()[0];
    if (!court) return;
    const hours = Utils.hourSlots(court.openHour, court.closeHour);
    const startSel = $('#mStart'), endSel = $('#mEnd');
    const prevStart = startSel.value;
    startSel.innerHTML = hours.map(h => `<option value="${h}">${Utils.formatTime12(h)}</option>`).join('');
    endSel.innerHTML = hours.map(h => {
      const end = Utils.addMinutes(h, 60);
      return `<option value="${end}">${Utils.formatTime12(h)} – ${Utils.formatTime12(end)}</option>`;
    }).join('');
    if (prevStart) startSel.value = prevStart;
  }

  function handleManualSubmit(e) {
    e.preventDefault();
    const courtId = $('#mCourt').value;
    const court = Store.getCourt(courtId);
    const date = $('#mDate').value;
    const startTime = $('#mStart').value;
    const endSelVal = $('#mEnd').value; // actually stores end time
    const name = $('#mName').value.trim();
    const phone = Utils.normalizePhone($('#mPhone').value);
    const pay = $('#mPay').value;

    if (!court || !date || !name || !phone) {
      Utils.toast('Completa todos los campos requeridos.', 'error');
      return;
    }
    const endTime = endSelVal;
    const startHour = parseInt(startTime.slice(0, 2), 10);
    const amount = Utils.parseCOP($('#mAmount').value) || priceForHour(court, startHour);

    // Map payment choice to status/deposit.
    const pct = Store.getSettings().depositPercent ?? 30;
    const deposit = Math.round(amount * pct / 100);
    const isPaid = pay === 'cash';

    const result = Store.createBooking({
      courtId, date, startTime, endTime,
      customerName: name, customerPhone: phone,
      status: isPaid ? 'confirmed' : 'pending',
      amount,
      depositPaid: isPaid ? amount : 0,
      paymentMethod: isPaid ? 'cash' : 'deposit',
    });

    if (!result.ok) {
      Utils.toast(result.error === 'invalid_range'
        ? 'La hora de fin debe ser mayor que la de inicio.'
        : 'Ese horario ya está ocupado en esa cancha.', 'error');
      return;
    }
    Utils.toast(isPaid ? 'Reserva creada y marcada como pagada.' : 'Reserva creada con abono pendiente.', 'success');
    closeManualModal();
    render('reservas');
  }

  function priceForHour(court, hour) {
    return (hour >= 18 || hour < 6) ? court.priceNight : court.priceDay;
  }

  /* ---------------- edit booking modal ---------------- */

  function openEditModal(id) {
    const b = Store.getBooking(id);
    if (!b) return;
    editingBookingId = id;
    const courts = Store.getCourts();
    const court = Store.getCourt(b.courtId);
    const hours = court ? Utils.hourSlots(court.openHour, court.closeHour) : [];

    $('#editModalTitle').textContent = 'Editar reserva';
    $('#editModalBody').innerHTML = `
      <form id="editForm" novalidate>
        <div class="booking-summary">
          <div class="summary-row"><span>Cliente</span><strong>${Utils.escapeHTML(b.customerName)}</strong></div>
          <div class="summary-row"><span>Estado</span><span class="badge badge-${b.status}">${Utils.statusLabel(b.status)}</span></div>
        </div>
        <div class="field">
          <label for="eCourt">Cancha</label>
          <select id="eCourt">
            ${courts.map(c => `<option value="${c.id}" ${c.id === b.courtId ? 'selected' : ''}>${Utils.escapeHTML(c.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label for="eDate">Fecha</label>
          <input type="date" id="eDate" value="${b.date}" required>
        </div>
        <div class="slot-picker">
          <div class="field" style="flex:1">
            <label for="eStart">Hora inicio</label>
            <select id="eStart">
              ${hours.map(h => `<option value="${h}" ${h === b.startTime ? 'selected' : ''}>${Utils.formatTime12(h)}</option>`).join('')}
            </select>
          </div>
          <div class="field" style="flex:1">
            <label for="eEnd">Hora fin</label>
            <select id="eEnd">
              ${hours.map(h => {
                const end = Utils.addMinutes(h, 60);
                return `<option value="${end}" ${end === b.endTime ? 'selected' : ''}>${Utils.formatTime12(h)} – ${Utils.formatTime12(end)}</option>`;
              }).join('')}
            </select>
          </div>
        </div>
        <div class="field">
          <label for="eStatus">Estado</label>
          <select id="eStatus">
            <option value="confirmed" ${b.status === 'confirmed' ? 'selected' : ''}>Confirmada</option>
            <option value="pending" ${b.status === 'pending' ? 'selected' : ''}>Abono pendiente</option>
            <option value="cancelled" ${b.status === 'cancelled' ? 'selected' : ''}>Cancelada</option>
          </select>
        </div>
        <button type="submit" class="btn btn-primary" style="width:100%">Guardar cambios</button>
      </form>`;

    $('#editForm').addEventListener('submit', handleEditSubmit);
    openOverlay($('#editModal'));
  }

  function handleEditSubmit(e) {
    e.preventDefault();
    if (!editingBookingId) return;
    const result = Store.updateBooking(editingBookingId, {
      courtId: $('#eCourt').value,
      date: $('#eDate').value,
      startTime: $('#eStart').value,
      endTime: $('#eEnd').value,
      status: $('#eStatus').value,
    });
    if (result && result.ok === false) {
      Utils.toast('Ese horario ya está ocupado en la cancha seleccionada.', 'error');
      return;
    }
    Utils.toast('Reserva actualizada.', 'success');
    closeEditModal();
    render('reservas');
  }

  /* ================================================================
     VIEW: CANCHAS
     ================================================================ */

  function renderCanchas() {
    const courts = Store.getCourts();
    content().innerHTML = `
      <div class="admin-section">
        <h2>Canchas</h2>
        <p class="text-muted mb-2">Edita precios y horarios. Los cambios aplican a nuevas reservas.</p>
        <div class="court-admin-grid">
          ${courts.map(courtCardHTML).join('') || '<p class="text-muted">No hay canchas.</p>'}
        </div>
      </div>`;

    courts.forEach(c => {
      const card = content().querySelector(`[data-court="${c.id}"]`);
      if (!card) return;
      card.querySelector('[data-save]').addEventListener('click', () => saveCourt(c.id, card));
      card.querySelector('[data-maint-add]').addEventListener('click', () => addMaintenance(c, card));
      card.querySelectorAll('[data-maint-del]').forEach(btn => {
        btn.addEventListener('click', () => {
          Store.cancelBooking(btn.dataset.maintDel);
          Utils.toast('Bloqueo de mantenimiento eliminado.', 'success');
          renderCanchas();
        });
      });
    });
  }

  function courtCardHTML(c) {
    const maintBlocks = Store.getCourtDayBookings(c.id, Utils.todayISO())
      .filter(b => b.status === 'maintenance');
    // Show maintenance blocks for the whole current week instead.
    const week = Utils.currentWeek();
    const allMaint = Store.getBookings().filter(b =>
      b.courtId === c.id && b.status === 'maintenance' && week.includes(b.date));

    return `
      <div class="card court-admin-card" data-court="${c.id}">
        <h3>${Utils.escapeHTML(c.name)}</h3>
        <div class="surface-tag">${Utils.escapeHTML(c.surface)} · ${c.openHour}:00 – ${c.closeHour}:00</div>
        <div class="price-row">
          <div class="price-box"><span>Tarifa día</span><strong>${Utils.formatCOP(c.priceDay)}</strong></div>
          <div class="price-box"><span>Tarifa noche</span><strong>${Utils.formatCOP(c.priceNight)}</strong></div>
        </div>
        <div class="field">
          <label>Nombre</label>
          <input type="text" data-f="name" value="${Utils.escapeHTML(c.name)}">
        </div>
        <div class="field">
          <label>Superficie</label>
          <input type="text" data-f="surface" value="${Utils.escapeHTML(c.surface)}">
        </div>
        <div class="maint-form">
          <div class="field">
            <label>Tarifa día (COP)</label>
            <input type="text" data-f="priceDay" inputmode="numeric" value="${c.priceDay}">
          </div>
          <div class="field">
            <label>Tarifa noche (COP)</label>
            <input type="text" data-f="priceNight" inputmode="numeric" value="${c.priceNight}">
          </div>
          <div class="field">
            <label>Abre (hora)</label>
            <input type="number" data-f="openHour" min="0" max="23" value="${c.openHour}">
          </div>
          <div class="field">
            <label>Cierra (hora)</label>
            <input type="number" data-f="closeHour" min="1" max="24" value="${c.closeHour}">
          </div>
        </div>
        <button class="btn btn-dark btn-sm" data-save style="width:100%;margin-top:6px">Guardar cambios</button>

        <div style="margin-top:18px">
          <strong style="font-size:.85rem">Bloquear horario (mantenimiento)</strong>
          <div class="maint-form" style="grid-template-columns:1fr 1fr 1fr">
            <div class="field">
              <label>Fecha</label>
              <input type="date" data-m="date" value="${Utils.todayISO()}">
            </div>
            <div class="field">
              <label>Desde</label>
              <input type="time" data-m="start" value="10:00">
            </div>
            <div class="field">
              <label>Hasta</label>
              <input type="time" data-m="end" value="12:00">
            </div>
          </div>
          <button class="btn btn-outline btn-sm" data-maint-add>Bloquear horario</button>
          ${allMaint.length ? `
            <div class="maint-list">
              ${allMaint.map(b => `
                <div class="maint-item">
                  <span>${Utils.formatDateLong(b.date)} · ${Utils.formatTime12(b.startTime)} – ${Utils.formatTime12(b.endTime)}</span>
                  <button class="btn btn-ghost" data-maint-del="${b.id}">Quitar</button>
                </div>`).join('')}
            </div>` : '<p class="text-muted" style="font-size:.8rem;margin-top:10px">Sin bloqueos esta semana.</p>'}
        </div>
      </div>`;
  }

  function saveCourt(id, card) {
    const val = (f) => card.querySelector(`[data-f="${f}"]`).value;
    Store.updateCourt(id, {
      name: val('name').trim() || undefined,
      surface: val('surface').trim() || undefined,
      priceDay: Utils.parseCOP(val('priceDay')),
      priceNight: Utils.parseCOP(val('priceNight')),
      openHour: Math.max(0, Math.min(23, parseInt(val('openHour'), 10) || 0)),
      closeHour: Math.max(1, Math.min(24, parseInt(val('closeHour'), 10) || 24)),
    });
    Utils.toast('Cancha actualizada.', 'success');
    renderCanchas();
  }

  function addMaintenance(court, card) {
    const date = card.querySelector('[data-m="date"]').value;
    const start = card.querySelector('[data-m="start"]').value;
    const end = card.querySelector('[data-m="end"]').value;
    if (!date || !start || !end) { Utils.toast('Completa fecha y horario.', 'error'); return; }
    if (Utils.timeToMinutes(end) <= Utils.timeToMinutes(start)) {
      Utils.toast('La hora de fin debe ser mayor que la de inicio.', 'error'); return;
    }
    // Block each hour slot in the range.
    let cursor = start;
    let blocked = 0;
    while (Utils.timeToMinutes(cursor) < Utils.timeToMinutes(end)) {
      const slotEnd = Utils.addMinutes(cursor, 60);
      const res = Store.createBooking({
        courtId: court.id, date,
        startTime: cursor, endTime: slotEnd > end ? end : slotEnd,
        customerName: 'Mantenimiento', customerPhone: '',
        status: 'maintenance', amount: 0, depositPaid: 0,
        paymentMethod: 'maintenance',
      });
      if (res.ok) blocked++;
      cursor = slotEnd;
    }
    Utils.toast(blocked ? `${blocked} hora(s) bloqueadas para mantenimiento.` : 'No se pudo bloquear: horarios ocupados.', blocked ? 'success' : 'error');
    renderCanchas();
  }

  /* ================================================================
     VIEW: CLIENTES
     ================================================================ */

  function renderClientes() {
    const stats = Store.getCustomerStats();
    content().innerHTML = `
      <div class="admin-section">
        <h2>Clientes</h2>
        <p class="text-muted mb-2">Ordenados por gasto total. Los clientes se registran automáticamente al reservar.</p>
        ${stats.length ? `
          <div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>Cliente</th><th>Celular</th><th>Reservas</th><th>Total gastado</th></tr></thead>
              <tbody>
                ${stats.map(c => `<tr>
                  <td><strong>${Utils.escapeHTML(c.name)}</strong></td>
                  <td>${Utils.formatPhone(c.phone)}</td>
                  <td class="num">${c.bookingsCount}</td>
                  <td class="spend-cell">${Utils.formatCOP(c.totalSpent)}</td>
                </tr>`).join('')}
              </tbody>
            </table>
          </div>` : emptyState('Sin clientes aún', 'Los clientes aparecerán aquí cuando hagan su primera reserva.')}
      </div>`;
  }

  /* ================================================================
     VIEW: REPORTES
     ================================================================ */

  function renderReportes() {
    const today = Utils.todayISO();
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push(Utils.toISODate(d));
    }

    const revenue = days.map(d => ({
      date: d,
      label: Utils.weekdayShort(d).toUpperCase(),
      value: Store.revenueOn(d),
    }));
    const maxVal = Math.max(...revenue.map(r => r.value), 1);
    const totalWeek = revenue.reduce((s, r) => s + r.value, 0);
    const best = revenue.reduce((a, b) => (b.value > a.value ? b : a), revenue[0]);

    // Occupancy by time-of-day bucket over the last 7 days.
    const courts = Store.getCourts();
    const buckets = [
      { label: '06–12', from: 6, to: 12 },
      { label: '12–18', from: 12, to: 18 },
      { label: '18–23', from: 18, to: 23 },
    ];
    const weekDates = days;
    const occ = buckets.map(bk => {
      let total = 0, used = 0;
      courts.forEach(c => {
        weekDates.forEach(d => {
          const span = bk.to - bk.from;
          total += span;
          const booked = Store.getCourtDayBookings(c.id, d).filter(bk2 => {
            const s = Utils.timeToMinutes(bk2.startTime);
            const e = Utils.timeToMinutes(bk2.endTime);
            return s < bk.to * 60 && e > bk.from * 60;
          }).length;
          used += Math.min(booked, span);
        });
      });
      const pct = total ? Math.round((used / total) * 100) : 0;
      return { ...bk, pct };
    });

    content().innerHTML = `
      <div class="admin-section">
        <h2>Ingresos · últimos 7 días</h2>
        <div class="report-summary">
          <div class="rs-item"><div class="rs-label">Total semana</div><div class="rs-value">${Utils.formatCOP(totalWeek)}</div></div>
          <div class="rs-item"><div class="rs-label">Mejor día</div><div class="rs-value">${Utils.formatDateLong(best.date)}</div></div>
          <div class="rs-item"><div class="rs-label">Promedio diario</div><div class="rs-value">${Utils.formatCOP(Math.round(totalWeek / 7))}</div></div>
        </div>
        <div class="chart-bars">
          ${revenue.map(r => `
            <div class="chart-col">
              <div class="chart-value">${r.value ? shortMoney(r.value) : ''}</div>
              <div class="chart-bar-wrap">
                <div class="chart-bar" style="height:${Math.max(4, (r.value / maxVal) * 100)}%">
                  <span class="bar-tip">${Utils.formatCOP(r.value)}</span>
                </div>
              </div>
              <div class="chart-label">${r.label}<br>${parseInt(r.date.slice(8), 10)}</div>
            </div>`).join('')}
        </div>
      </div>

      <div class="admin-section">
        <h2>Ocupación por franja horaria · últimos 7 días</h2>
        <div class="occupancy-grid">
          ${occ.map(o => `
            <div class="occupancy-row">
              <span class="occupancy-label">${o.label} h</span>
              <div class="occupancy-track">
                <div class="occupancy-fill ${o.pct >= 70 ? 'high' : o.pct >= 40 ? 'medium' : ''}" style="width:${o.pct}%"></div>
              </div>
              <span class="occupancy-pct">${o.pct}%</span>
            </div>`).join('')}
        </div>
      </div>`;
  }

  function shortMoney(v) {
    if (v >= 1000000) return '$' + (v / 1000000).toFixed(1) + 'M';
    if (v >= 1000) return '$' + Math.round(v / 1000) + 'k';
    return '$' + v;
  }

  /* ---------------- shared bits ---------------- */

  function emptyState(title, text) {
    return `
      <div class="empty-state">
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
        <h3>${title}</h3>
        <p>${text}</p>
      </div>`;
  }

  /* ---------------- boot ---------------- */
  document.addEventListener('DOMContentLoaded', init);
})();
