/* ============================================================
   CanchaBook — Store (data layer)
   All persistence goes through localStorage. On first load the
   demo dataset is seeded. Everything is stored as JSON under
   fixed keys so the demo works over file:// with zero backend.
   ============================================================ */

const Store = (() => {

  const KEYS = {
    organizations: 'cb_organizations',
    courts: 'cb_courts',
    bookings: 'cb_bookings',
    customers: 'cb_customers',
    settings: 'cb_settings',
  };

  /* ---------------- low-level helpers ---------------- */

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* ---------------- seed data ---------------- */

  function seed() {
    const now = new Date();
    const today = Utils.toISODate(now);

    const organization = {
      id: 'org_1',
      name: 'Canchas El Cesar',
      slug: 'canchas-el-cesar',
      phone: '3001234567',
      address: 'Cra. 19 # 15-40, Valledupar, Cesar',
      depositPercent: 30,
    };

    const courts = [
      {
        id: 'court_1', orgId: 'org_1', name: 'Cancha 1 - Sintética',
        surface: 'Sintética', priceDay: 70000, priceNight: 100000,
        openHour: 6, closeHour: 23,
      },
      {
        id: 'court_2', orgId: 'org_1', name: 'Cancha 2 - Sintética',
        surface: 'Sintética', priceDay: 70000, priceNight: 100000,
        openHour: 6, closeHour: 23,
      },
      {
        id: 'court_3', orgId: 'org_1', name: 'Cancha de Pádel',
        surface: 'Pádel', priceDay: 70000, priceNight: 100000,
        openHour: 6, closeHour: 23,
      },
    ];

    const customers = [
      { id: 'cust_1', name: 'Juan Camilo Restrepo',   phone: '3004567890', bookingsCount: 0 },
      { id: 'cust_2', name: 'María Fernanda López',  phone: '3012345678', bookingsCount: 0 },
      { id: 'cust_3', name: 'Carlos Andrés Pérez',  phone: '3156789012', bookingsCount: 0 },
      { id: 'cust_4', name: 'Ana Lucía Martínez',   phone: '3209876543', bookingsCount: 0 },
      { id: 'cust_5', name: 'Jorge Iván Ospina',    phone: '3045678901', bookingsCount: 0 },
      { id: 'cust_6', name: 'Valentina Ríos',       phone: '3112345678', bookingsCount: 0 },
      { id: 'cust_7', name: 'Andrés Felipe Cárdenas', phone: '3178901234', bookingsCount: 0 },
      { id: 'cust_8', name: 'Camila Andrea Soto',   phone: '3056789012', bookingsCount: 0 },
    ];

    const settings = {
      businessName: 'Canchas El Cesar',
      whatsappNumber: '573001234567',
      depositPercent: 30,
    };

    /* --- bookings for the current week ---
       Pattern: mornings (06-12) mostly free, evenings (18-22) busy. */
    const week = Utils.currentWeek();
    const bookings = [];
    let n = 0;

    function addBooking(courtIdx, dayOffset, hour, status, amount, custIdx, depositPaid) {
      const date = week[(dayOffset + 7) % 7];
      // Skip past dates entirely so the demo always looks fresh.
      if (date < today) return;
      const start = `${String(hour).padStart(2, '0')}:00`;
      bookings.push({
        id: uid('bk'),
        courtId: courts[courtIdx].id,
        date,
        startTime: start,
        endTime: Utils.addMinutes(start, 60),
        customerName: status === 'maintenance' ? 'Mantenimiento' : customers[custIdx].name,
        customerPhone: status === 'maintenance' ? '' : customers[custIdx].phone,
        status,
        amount,
        depositPaid: depositPaid || 0,
        createdAt: new Date(now.getTime() - (n++) * 3600000 * 5).toISOString(),
      });
    }

    const priceFor = (h) => (h >= 18 || h < 6 ? 100000 : 70000);

    // Evening-heavy confirmed bookings, varied across the week.
    const eveningPattern = [
      // court, dayOffset (0=Mon), hour, status, custIdx
      [0, 0, 18, 'confirmed', 0], [0, 0, 19, 'confirmed', 1], [0, 0, 20, 'confirmed', 2],
      [1, 0, 18, 'confirmed', 3], [1, 0, 19, 'confirmed', 4], [1, 0, 20, 'confirmed', 5], [1, 0, 21, 'confirmed', 6],
      [2, 0, 19, 'confirmed', 7], [2, 0, 20, 'confirmed', 0],
      [0, 1, 18, 'confirmed', 1], [0, 1, 19, 'confirmed', 2], [0, 1, 20, 'confirmed', 3],
      [1, 1, 19, 'confirmed', 4], [1, 1, 20, 'confirmed', 5],
      [2, 1, 18, 'confirmed', 6], [2, 1, 20, 'confirmed', 7],
      [0, 2, 19, 'confirmed', 0], [0, 2, 21, 'confirmed', 2],
      [1, 2, 18, 'confirmed', 3], [1, 2, 20, 'confirmed', 6], [1, 2, 21, 'confirmed', 1],
      [2, 2, 19, 'confirmed', 4], [2, 2, 20, 'confirmed', 5],
      [0, 3, 18, 'confirmed', 7], [0, 3, 19, 'confirmed', 2], [0, 3, 20, 'confirmed', 5],
      [1, 3, 18, 'confirmed', 0], [1, 3, 19, 'confirmed', 3], [1, 3, 21, 'confirmed', 6],
      [2, 3, 19, 'confirmed', 1], [2, 3, 20, 'confirmed', 4],
      [0, 4, 19, 'confirmed', 6], [0, 4, 20, 'confirmed', 7],
      [1, 4, 18, 'confirmed', 2], [1, 4, 19, 'confirmed', 5],
      [2, 4, 18, 'confirmed', 0], [2, 4, 19, 'confirmed', 3], [2, 4, 20, 'confirmed', 6],
      [0, 5, 18, 'confirmed', 1], [0, 5, 19, 'confirmed', 4],
      [1, 5, 19, 'confirmed', 7], [1, 5, 20, 'confirmed', 2],
      [2, 5, 18, 'confirmed', 5], [2, 5, 20, 'confirmed', 1],
      // A couple of morning/afternoon bookings for realism.
      [0, 2, 8,  'confirmed', 3], [1, 3, 15, 'confirmed', 7], [2, 4, 10, 'confirmed', 2],
      [0, 5, 16, 'confirmed', 6],
    ];

    // Deduplicate same court+date+hour keeping first occurrence.
    const seen = new Set();
    eveningPattern.forEach(([courtIdx, dayOff, hour, status, custIdx]) => {
      const date = week[(dayOff + 7) % 7];
      const key = `${courtIdx}|${date}|${hour}`;
      if (seen.has(key)) return;
      seen.add(key);
      const amount = priceFor(hour);
      const dep = status === 'confirmed' ? Math.round(amount * 0.3) : 0;
      addBooking(courtIdx, dayOff, hour, status, amount, custIdx, dep);
    });

    // One maintenance block: Court 2, Wednesday 10:00-12:00 (two slots).
    addBooking(1, 2, 10, 'maintenance', 0, 0, 0);
    addBooking(1, 2, 11, 'maintenance', 0, 0, 0);

    // Also seed a booking for "today" if today is not Monday..Sunday covered — week covers it.
    // Ensure today's evening has at least a few bookings for the admin dashboard demo.
    const todayIdx = week.indexOf(today);
    if (todayIdx >= 0) {
      const todayEvening = [
        [0, 18, 'confirmed', 2], [1, 19, 'confirmed', 5], [2, 20, 'confirmed', 1],
      ];
      todayEvening.forEach(([c, h, st, ci]) => {
        const key = `${c}|${today}|${h}`;
        if (seen.has(key)) return;
        seen.add(key);
        const amount = priceFor(h);
        addBooking(c, todayIdx, h, st, amount, ci, st === 'confirmed' ? Math.round(amount * 0.3) : 0);
      });
    }

    // Two pending payments (abono pendiente) on upcoming evenings.
    // Dates are relative to today so they are never in the past.
    const pendingSpecs = [
      { courtIdx: 1, dayAhead: 1, custIdx: 4 },
      { courtIdx: 2, dayAhead: 2, custIdx: 3 },
    ];
    pendingSpecs.forEach(({ courtIdx, dayAhead, custIdx }) => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayAhead);
      let dateISO = Utils.toISODate(d);
      if (dateISO > week[6]) dateISO = week[6]; // keep inside the demo week
      for (let h = 18; h <= 21; h++) {
        const start = `${String(h).padStart(2, '0')}:00`;
        const end = Utils.addMinutes(start, 60);
        const s0 = Utils.timeToMinutes(start), s1 = Utils.timeToMinutes(end);
        const taken = bookings.some(b =>
          b.courtId === courts[courtIdx].id && b.date === dateISO && b.status !== 'cancelled' &&
          Utils.timeToMinutes(b.startTime) < s1 && Utils.timeToMinutes(b.endTime) > s0);
        if (taken) continue;
        bookings.push({
          id: uid('bk'),
          courtId: courts[courtIdx].id,
          date: dateISO,
          startTime: start,
          endTime: end,
          customerName: customers[custIdx].name,
          customerPhone: customers[custIdx].phone,
          status: 'pending',
          amount: priceFor(h),
          depositPaid: 0,
          createdAt: new Date(now.getTime() - (n++) * 3600000).toISOString(),
        });
        break;
      }
    });

    // Bookings count per customer (non-cancelled).
    customers.forEach(c => {
      c.bookingsCount = bookings.filter(b =>
        b.customerPhone === c.phone && b.status !== 'cancelled').length;
    });

    write(KEYS.organizations, [organization]);
    write(KEYS.courts, courts);
    write(KEYS.bookings, bookings);
    write(KEYS.customers, customers);
    write(KEYS.settings, settings);
  }

  /* ---------------- public API ---------------- */

  function init() {
    if (!localStorage.getItem(KEYS.courts)) seed();
  }

  function reset() {
    Object.values(KEYS).forEach(k => localStorage.removeItem(k));
    seed();
  }

  /* ----- organizations ----- */
  const getOrganizations = () => read(KEYS.organizations, []);
  const getOrganization = (id) => getOrganizations().find(o => o.id === id) || getOrganizations()[0];

  /* ----- settings ----- */
  const getSettings = () => read(KEYS.settings, {
    businessName: 'Canchas El Cesar',
    whatsappNumber: '573001234567',
    depositPercent: 30,
  });
  function updateSettings(patch) {
    const s = { ...getSettings(), ...patch };
    write(KEYS.settings, s);
    return s;
  }

  /* ----- courts ----- */
  const getCourts = () => read(KEYS.courts, []);
  const getCourt = (id) => getCourts().find(c => c.id === id) || null;
  function updateCourt(id, patch) {
    const courts = getCourts();
    const i = courts.findIndex(c => c.id === id);
    if (i === -1) return null;
    courts[i] = { ...courts[i], ...patch };
    write(KEYS.courts, courts);
    return courts[i];
  }

  /* ----- bookings ----- */
  const getBookings = () => read(KEYS.bookings, []);
  const getBookingsForDate = (date) => getBookings().filter(b => b.date === date);
  const getBooking = (id) => getBookings().find(b => b.id === id) || null;

  /** Bookings occupying a court on a date (excludes cancelled). */
  function getCourtDayBookings(courtId, date) {
    return getBookingsForDate(date).filter(b =>
      b.courtId === courtId && b.status !== 'cancelled');
  }

  /**
   * Check whether [startTime, endTime) on court+date is free.
   * Half-open interval comparison prevents double booking.
   */
  function isSlotFree(courtId, date, startTime, endTime, ignoreId) {
    const t0 = Utils.timeToMinutes(startTime);
    const t1 = Utils.timeToMinutes(endTime);
    return !getCourtDayBookings(courtId, date).some(b => {
      if (ignoreId && b.id === ignoreId) return false;
      const b0 = Utils.timeToMinutes(b.startTime);
      const b1 = Utils.timeToMinutes(b.endTime);
      return t0 < b1 && t1 > b0; // overlap
    });
  }

  function createBooking(data) {
    const booking = {
      id: uid('bk'),
      courtId: data.courtId,
      date: data.date,
      startTime: data.startTime,
      endTime: data.endTime || Utils.addMinutes(data.startTime, 60),
      customerName: data.customerName,
      customerPhone: Utils.normalizePhone(data.customerPhone) || data.customerPhone,
      status: data.status || 'confirmed',
      amount: Math.round(Number(data.amount) || 0),
      depositPaid: Math.round(Number(data.depositPaid) || 0),
      paymentMethod: data.paymentMethod || null,
      createdAt: new Date().toISOString(),
    };

    // Reject inverted or empty ranges.
    if (Utils.timeToMinutes(booking.endTime) <= Utils.timeToMinutes(booking.startTime)) {
      return { ok: false, error: 'invalid_range' };
    }

    // Hard guard against double booking.
    if (!isSlotFree(booking.courtId, booking.date, booking.startTime, booking.endTime)) {
      return { ok: false, error: 'slot_taken' };
    }

    const bookings = getBookings();
    bookings.push(booking);
    write(KEYS.bookings, bookings);

    // Upsert customer record.
    upsertCustomer(booking.customerName, booking.customerPhone);
    return { ok: true, booking };
  }

  function updateBooking(id, patch) {
    const bookings = getBookings();
    const i = bookings.findIndex(b => b.id === id);
    if (i === -1) return null;

    const next = { ...bookings[i], ...patch };
    // Validate overlap if time/court/date changed.
    if ((patch.startTime || patch.endTime || patch.date || patch.courtId) &&
        !isSlotFree(next.courtId, next.date, next.startTime, next.endTime, id)) {
      return { ok: false, error: 'slot_taken' };
    }
    bookings[i] = next;
    write(KEYS.bookings, bookings);
    return { ok: true, booking: next };
  }

  function cancelBooking(id) {
    return updateBooking(id, { status: 'cancelled' });
  }

  function markDepositPaid(id) {
    const b = getBooking(id);
    if (!b) return null;
    const balance = Math.max(0, b.amount - b.depositPaid);
    return updateBooking(id, {
      depositPaid: b.amount,
      status: b.status === 'pending' ? 'confirmed' : b.status,
      paymentMethod: b.paymentMethod || 'deposit',
      _balanceCollected: balance,
    });
  }

  /* ----- customers ----- */
  const getCustomers = () => read(KEYS.customers, []);

  function upsertCustomer(name, phone) {
    const normalized = Utils.normalizePhone(phone);
    if (!name || !normalized) return;
    const customers = getCustomers();
    let c = customers.find(x => x.phone === normalized);
    if (!c) {
      c = { id: uid('cust'), name: String(name).trim(), phone: normalized, bookingsCount: 0 };
      customers.push(c);
    } else if (name && name.trim().length > c.name.length) {
      c.name = String(name).trim();
    }
    c.bookingsCount = getBookings().filter(b =>
      b.customerPhone === normalized && b.status !== 'cancelled').length;
    write(KEYS.customers, customers);
  }

  /** Customers enriched with total spent, sorted by spend desc. */
  function getCustomerStats() {
    const bookings = getBookings().filter(b => b.status !== 'cancelled');
    return getCustomers().map(c => {
      const mine = bookings.filter(b => b.customerPhone === c.phone);
      return {
        ...c,
        totalSpent: mine.reduce((s, b) => s + b.amount, 0),
        bookingsCount: mine.length,
      };
    }).sort((a, b) => b.totalSpent - a.totalSpent);
  }

  /* ----- aggregates used by admin ----- */

  function getBookingsByDateRange(fromISO, toISO) {
    return getBookings().filter(b => b.date >= fromISO && b.date <= toISO);
  }

  function revenueOn(dateISO) {
    return getBookingsForDate(dateISO)
      .filter(b => b.status !== 'cancelled')
      .reduce((s, b) => s + b.amount, 0);
  }

  function pendingDeposits() {
    return getBookings().filter(b => b.status === 'pending');
  }

  return {
    init, reset,
    getOrganizations, getOrganization,
    getSettings, updateSettings,
    getCourts, getCourt, updateCourt,
    getBookings, getBookingsForDate, getBooking, getCourtDayBookings,
    isSlotFree, createBooking, updateBooking, cancelBooking, markDepositPaid,
    getCustomers, upsertCustomer, getCustomerStats,
    getBookingsByDateRange, revenueOn, pendingDeposits,
  };
})();
