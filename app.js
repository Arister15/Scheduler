(() => {
  'use strict';

  const STORAGE_KEY = 'shiftflow_data_v5';
  const SESSION_KEY = 'klio_session_user_v1';
  const MANAGER_CODE = '8351';
  const DEFAULT_SETTINGS = { openTime: '09:30', closeTime: '01:00' };

  // Firebase Configuration (scheduler-b6a68)
  const FIREBASE_CONFIG = {
    apiKey: 'AIzaSyCqgg2nf7kqky6yoZ3xqC0we98jb2p8KkA',
    authDomain: 'scheduler-b6a68.firebaseapp.com',
    projectId: 'scheduler-b6a68',
    storageBucket: 'scheduler-b6a68.firebasestorage.app',
    messagingSenderId: '66796668954',
    appId: '1:66796668954:web:d6d14478c08960e697e9a3'
  };

  let db = null;
  let firebaseReady = false;

  function isFirebaseConfigured() {
    return Boolean(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId && typeof firebase !== 'undefined');
  }

  const DAYS = [
    { id: 'mon', label: 'Δευτέρα', labelEn: 'Monday', short: 'Δευ' },
    { id: 'tue', label: 'Τρίτη', labelEn: 'Tuesday', short: 'Τρί' },
    { id: 'wed', label: 'Τετάρτη', labelEn: 'Wednesday', short: 'Τετ' },
    { id: 'thu', label: 'Πέμπτη', labelEn: 'Thursday', short: 'Πέμ' },
    { id: 'fri', label: 'Παρασκευή', labelEn: 'Friday', short: 'Παρ' },
    { id: 'sat', label: 'Σάββατο', labelEn: 'Saturday', short: 'Σάβ' },
    { id: 'sun', label: 'Κυριακή', labelEn: 'Sunday', short: 'Κυρ' }
  ];

  const ROLES = [
    { id: 'bar', label: 'Bar' },
    { id: 'service', label: 'Service' },
    { id: 'ypodoxi', label: 'Υποδοχή' }
  ];

  // Seed data: Άρης is the primary employee in Bar (ναυτολογημένος).
  // 4 more random employees in Bar + 5 in Service + 5 in Υποδοχή for testing Manager view.
  function toISODate(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function addDaysISO(iso, deltaDays) {
    const [y, m, d] = iso.split('-').map(Number);
    const dt = new Date(y, m - 1, d + deltaDays);
    return toISODate(dt);
  }

  function getTodayISO() {
    return toISODate(new Date());
  }

  function getWeekDatesForOffset(offsetWeeks = 0) {
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0=Sun, 1=Mon...
    const diffToMon = (dayOfWeek === 0 ? -6 : 1 - dayOfWeek) + offsetWeeks * 7;
    const monDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
    const map = {};
    DAYS.forEach((d, idx) => {
      map[d.id] = toISODate(new Date(monDate.getFullYear(), monDate.getMonth(), monDate.getDate() + idx));
    });
    return map;
  }

  function getCurrentWeekDates() {
    return getWeekDatesForOffset(0);
  }

  function formatShortDM(iso) {
    const [, m, d] = iso.split('-').map(Number);
    return `${d}/${m}`;
  }

  function formatWeekSpanLabel(weekDates, isEn = false, includeYear = false) {
    const [y1, m1, d1] = weekDates.mon.split('-').map(Number);
    const [y2, m2, d2] = weekDates.sun.split('-').map(Number);
    const months = isEn ? EN_MONTHS : GREEK_MONTHS;
    if (y1 === y2 && m1 === m2) {
      return `${d1} – ${d2} ${months[m1 - 1]}${includeYear ? ` ${y1}` : ''}`;
    }
    if (y1 === y2) {
      return `${d1} ${months[m1 - 1]} – ${d2} ${months[m2 - 1]}${includeYear ? ` ${y1}` : ''}`;
    }
    return `${d1} ${months[m1 - 1]} ${y1} – ${d2} ${months[m2 - 1]} ${y2}`;
  }

  const GREEK_MONTHS = ['Ιαν', 'Φεβ', 'Μαρ', 'Απρ', 'Μαΐ', 'Ιουν', 'Ιουλ', 'Αυγ', 'Σεπ', 'Οκτ', 'Νοε', 'Δεκ'];
  const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function formatGreekDateShort(iso, isEn = false) {
    const [y, m, d] = iso.split('-').map(Number);
    const months = isEn ? EN_MONTHS : GREEK_MONTHS;
    return `${d} ${months[m - 1]} ${y}`;
  }

  function formatGreekDateRange(fromIso, toIso, isEn = false) {
    const [y1, m1, d1] = fromIso.split('-').map(Number);
    const [y2, m2, d2] = toIso.split('-').map(Number);
    const dt1 = new Date(y1, m1 - 1, d1);
    const dt2 = new Date(y2, m2 - 1, d2);
    const daysCount = Math.round((dt2 - dt1) / 86400000) + 1;
    const daysLabel = isEn
      ? (daysCount === 1 ? '1 day' : `${daysCount} days`)
      : (daysCount === 1 ? '1 μέρα' : `${daysCount} μέρες`);
    const months = isEn ? EN_MONTHS : GREEK_MONTHS;

    if (fromIso === toIso) {
      return `${formatGreekDateShort(fromIso, isEn)} (${daysLabel})`;
    }
    if (y1 === y2 && m1 === m2) {
      return `${d1} – ${d2} ${months[m1 - 1]} ${y1} (${daysLabel})`;
    }
    return `${formatGreekDateShort(fromIso, isEn)} – ${formatGreekDateShort(toIso, isEn)} (${daysLabel})`;
  }

  function createSeedData() {
    const seedEmployees = [
      // Bar (5)
      {
        id: 'aris',
        name: 'Άρης',
        role: 'bar',
        insured: true,
        pin: '11',
        desiredShifts: 5,
        availability: {
          mon: { mode: 'available_all', from: '09:30', to: '01:00' },
          tue: { mode: 'available_hours', from: '17:00', to: '01:00' },
          wed: { mode: 'unavailable_all', from: '09:30', to: '01:00' },
          thu: { mode: 'available_all', from: '09:30', to: '01:00' },
          fri: { mode: 'available_all', from: '09:30', to: '01:00' },
          sat: { mode: 'available_all', from: '09:30', to: '01:00' },
          sun: { mode: 'unavailable_hours', from: '09:30', to: '15:00' }
        }
      },
      {
        id: 'bar_giannis',
        name: 'Γιάννης',
        role: 'bar',
        insured: false,
        pin: '12',
        desiredShifts: 4,
        availability: randomWeek(1)
      },
      {
        id: 'bar_kostas',
        name: 'Κώστας',
        role: 'bar',
        insured: true,
        pin: '13',
        desiredShifts: 5,
        availability: randomWeek(2)
      },
      {
        id: 'bar_vaggelis',
        name: 'Βαγγέλης',
        role: 'bar',
        insured: true,
        pin: '14',
        desiredShifts: 4,
        availability: randomWeek(3)
      },
      {
        id: 'bar_katerina',
        name: 'Κατερίνα',
        role: 'bar',
        insured: false,
        pin: '15',
        desiredShifts: 4,
        availability: randomWeek(4)
      },

      // Service (3)
      {
        id: 'srv_foteini',
        name: 'Φωτεινή',
        role: 'service',
        insured: true,
        pin: '21',
        desiredShifts: 5,
        availability: randomWeek(5)
      },
      {
        id: 'srv_maria',
        name: 'Μαρία',
        role: 'service',
        insured: true,
        pin: '22',
        desiredShifts: 4,
        availability: randomWeek(6)
      },
      {
        id: 'srv_theofilos',
        name: 'Θεόφιλος',
        role: 'service',
        insured: false,
        pin: '23',
        desiredShifts: 4,
        availability: randomWeek(7)
      },

      // Υποδοχή (4) — δεν ναυτολογείται
      {
        id: 'ypo_kaba',
        name: 'Kaba',
        role: 'ypodoxi',
        insured: false,
        pin: '31',
        desiredShifts: 4,
        availability: randomWeek(8)
      },
      {
        id: 'ypo_faith',
        name: 'Faith',
        role: 'ypodoxi',
        insured: false,
        pin: '32',
        desiredShifts: 4,
        availability: randomWeek(9)
      },
      {
        id: 'ypo_rafa',
        name: 'Ράφα',
        role: 'ypodoxi',
        insured: false,
        pin: '33',
        desiredShifts: 3,
        availability: randomWeek(10)
      },
      {
        id: 'ypo_evaggelia',
        name: 'Ευαγγελία',
        role: 'ypodoxi',
        insured: false,
        pin: '34',
        desiredShifts: 4,
        availability: randomWeek(11)
      }
    ];

    const today = getTodayISO();
    const curMon = getCurrentWeekDates().mon;
    return {
      settings: { ...DEFAULT_SETTINGS },
      employees: seedEmployees,
      schedules: { [curMon]: {} }, // { [weekStart]: { [empId]: { [dayId]: { from, to, uncertain } } } }
      eventsByWeek: { [curMon]: {} }, // { [weekStart]: { [dayId]: [...] } }
      publishedSchedules: {}, // { [weekStart]: { weekStart, publishedAt, schedule, events } }
      touchedWeeks: {}, // { [weekStart]: true } when manager explicitly edited/filled/cleared
      eventsWeekStart: curMon,
      longTermRequests: [
        {
          id: 'lt_demo_1',
          empId: 'bar_kostas',
          fromDate: addDaysISO(today, 10),
          toDate: addDaysISO(today, 12),
          note: 'Ταξίδι'
        },
        {
          id: 'lt_demo_2',
          empId: 'srv_foteini',
          fromDate: addDaysISO(today, 21),
          toDate: addDaysISO(today, 21),
          note: 'Προσωπική υποχρέωση'
        }
      ]
    };
  }

  function randomWeek(seedOffset) {
    const presets = [
      { mode: 'available_all', from: '09:30', to: '01:00' },
      { mode: 'available_hours', from: '17:00', to: '01:00' },
      { mode: 'available_hours', from: '09:30', to: '17:30' },
      { mode: 'unavailable_all', from: '09:30', to: '01:00' },
      { mode: 'unavailable_hours', from: '09:30', to: '15:00' },
      { mode: 'available_all', from: '18:00', to: '01:00' },
      { mode: 'unavailable_hours', from: '12:00', to: '18:00' }
    ];
    const week = {};
    DAYS.forEach((day, idx) => {
      const pick = presets[(idx * 3 + seedOffset * 5) % presets.length];
      week[day.id] = { ...pick };
    });
    return week;
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.employees)) {
          parsed.employees = parsed.employees.map((e, idx) => ({
            ...e,
            pin: e.pin || String(10 + idx).slice(-2)
          }));
          if (!parsed.settings || !parsed.settings.openTime || !parsed.settings.closeTime) {
            parsed.settings = { ...DEFAULT_SETTINGS };
          }
          if (!Array.isArray(parsed.longTermRequests)) {
            parsed.longTermRequests = [];
          }
          const currentWeekMon = getCurrentWeekDates().mon;

          // Migrate legacy single-week schedule to per-week schedules map
          if (!parsed.schedules || typeof parsed.schedules !== 'object') {
            parsed.schedules = {};
            if (parsed.schedule && typeof parsed.schedule === 'object') {
              parsed.schedules[currentWeekMon] = parsed.schedule;
            }
          }
          delete parsed.schedule;

          // Migrate legacy events to per-week eventsByWeek map
          if (!parsed.eventsByWeek || typeof parsed.eventsByWeek !== 'object') {
            parsed.eventsByWeek = {};
            if (parsed.events && typeof parsed.events === 'object') {
              const evWeek = parsed.eventsWeekStart || currentWeekMon;
              parsed.eventsByWeek[evWeek] = parsed.events;
            }
          }
          Object.keys(parsed.eventsByWeek).forEach((wKey) => {
            const wMap = parsed.eventsByWeek[wKey] || {};
            Object.keys(wMap).forEach((dId) => {
              const rawList = wMap[dId];
              const arr = Array.isArray(rawList) ? rawList : rawList ? [rawList] : [];
              wMap[dId] = arr.map((ev, idx) => ({
                ...ev,
                id: ev.id || `ev_${dId}_${idx}`
              }));
            });
          });
          delete parsed.events;
          parsed.eventsWeekStart = currentWeekMon;

          if (!parsed.publishedSchedules || typeof parsed.publishedSchedules !== 'object') {
            parsed.publishedSchedules = {};
          }
          if (!parsed.touchedWeeks || typeof parsed.touchedWeeks !== 'object') {
            parsed.touchedWeeks = {};
          }
          return parsed;
        }
      }
    } catch (e) {}
    const fresh = createSeedData();
    saveData(fresh);
    return fresh;
  }

  function saveData(data) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (e) {}
  }

  function normalizeGreek(str) {
    return str
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  function toGreekUpper(str) {
    return str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();
  }

  const TIME_STEP_MIN = 5;

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getShopBounds() {
    const settings = (appData && appData.settings) || DEFAULT_SETTINGS;
    const [oh, om] = (settings.openTime || DEFAULT_SETTINGS.openTime).split(':').map(Number);
    const [ch, cm] = (settings.closeTime || DEFAULT_SETTINGS.closeTime).split(':').map(Number);
    const openMin = oh * 60 + om;
    let closeMin = ch * 60 + cm;
    if (closeMin <= openMin) closeMin += 1440;

    const hours = [];
    const startH = Math.floor(openMin / 60);
    const endH = Math.floor(closeMin / 60);
    for (let h = startH; h <= endH; h++) {
      hours.push(h % 24);
    }

    return {
      openTime: fromShopMin(openMin),
      closeTime: fromShopMin(closeMin),
      openMin,
      closeMin,
      hours
    };
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toShopMin(hhmm) {
    const { openMin, closeMin } = getShopBounds();
    if (!hhmm || !hhmm.includes(':')) return openMin;
    const [h, m] = hhmm.split(':').map(Number);
    let mins = h * 60 + m;
    if (closeMin >= 1440) {
      const afterMidnight = closeMin - 1440;
      if (mins < openMin && mins <= afterMidnight + 120) {
        mins += 1440;
      }
    }
    return mins;
  }

  function fromShopMin(mins) {
    const wrapped = ((mins % 1440) + 1440) % 1440;
    const h = String(Math.floor(wrapped / 60)).padStart(2, '0');
    const m = String(wrapped % 60).padStart(2, '0');
    return `${h}:${m}`;
  }

  function hourToShopMin(hourNum, openMin, closeMin) {
    let m = hourNum * 60;
    if (closeMin >= 1440 && m < openMin - (openMin % 60) && m + 1440 <= closeMin + 59) {
      m += 1440;
    }
    return m;
  }

  function clampStartTime(val) {
    const { openMin, closeMin } = getShopBounds();
    const m = toShopMin(val);
    const rounded = Math.round(m / TIME_STEP_MIN) * TIME_STEP_MIN;
    return fromShopMin(Math.max(openMin, Math.min(closeMin - TIME_STEP_MIN, rounded)));
  }

  function clampEndTime(val, fromVal) {
    const { closeMin } = getShopBounds();
    const fromM = toShopMin(clampStartTime(fromVal));
    const m = toShopMin(val);
    if (m <= fromM) return fromShopMin(closeMin);
    const rounded = Math.round(m / TIME_STEP_MIN) * TIME_STEP_MIN;
    return fromShopMin(Math.max(fromM + TIME_STEP_MIN, Math.min(closeMin, rounded)));
  }

  function getAllowedMinutesForHour(hourNum, minShopMin, maxShopMin, openMin, closeMin) {
    const mins = [];
    const baseH = hourToShopMin(hourNum, openMin, closeMin);
    for (let m = 0; m < 60; m += TIME_STEP_MIN) {
      const shopMin = baseH + m;
      if (shopMin >= minShopMin && shopMin <= maxShopMin) {
        mins.push(m);
      }
    }
    return mins;
  }

  function populateDualSelect(hourSel, minSel, hoursList, minShopMin, maxShopMin, openMin, closeMin, targetVal) {
    const [rawH, rawM] = targetVal.split(':').map(Number);
    const validHours = hoursList.filter(
      (h) => getAllowedMinutesForHour(h, minShopMin, maxShopMin, openMin, closeMin).length > 0
    );
    const selH = validHours.includes(rawH) ? rawH : validHours[0];
    const validMins = getAllowedMinutesForHour(selH, minShopMin, maxShopMin, openMin, closeMin);
    const selM = validMins.includes(rawM) ? rawM : validMins[0];

    hourSel.innerHTML = validHours
      .map((h) => `<option value="${pad2(h)}"${h === selH ? ' selected' : ''}>${pad2(h)}</option>`)
      .join('');
    minSel.innerHTML = validMins
      .map((m) => `<option value="${pad2(m)}"${m === selM ? ' selected' : ''}>${pad2(m)}</option>`)
      .join('');

    return `${pad2(selH)}:${pad2(selM)}`;
  }

  function wireDualTimePair(fromH, fromM, toH, toM, initialFrom, initialTo, onChange) {
    const { openMin, closeMin, hours } = getShopBounds();
    let curFrom = clampStartTime(initialFrom);
    let curTo = clampEndTime(initialTo, curFrom);

    const syncAll = () => {
      curFrom = populateDualSelect(fromH, fromM, hours, openMin, closeMin - TIME_STEP_MIN, openMin, closeMin, curFrom);
      const fromMinTotal = toShopMin(curFrom);
      curTo = clampEndTime(curTo, curFrom);
      curTo = populateDualSelect(toH, toM, hours, fromMinTotal + TIME_STEP_MIN, closeMin, openMin, closeMin, curTo);
      if (onChange) onChange(curFrom, curTo);
    };

    syncAll();

    fromH.onchange = () => {
      curFrom = `${fromH.value}:${fromM.value}`;
      const allowed = getAllowedMinutesForHour(Number(fromH.value), openMin, closeMin - TIME_STEP_MIN, openMin, closeMin);
      if (!allowed.includes(Number(fromM.value))) {
        curFrom = `${fromH.value}:${pad2(allowed[0])}`;
      }
      syncAll();
    };

    fromM.onchange = () => {
      curFrom = `${fromH.value}:${fromM.value}`;
      syncAll();
    };

    toH.onchange = () => {
      const fromMinTotal = toShopMin(curFrom);
      const allowed = getAllowedMinutesForHour(Number(toH.value), fromMinTotal + TIME_STEP_MIN, closeMin, openMin, closeMin);
      const pickedM = allowed.includes(Number(toM.value)) ? Number(toM.value) : allowed[0];
      curTo = `${toH.value}:${pad2(pickedM)}`;
      syncAll();
    };

    toM.onchange = () => {
      curTo = `${toH.value}:${toM.value}`;
      syncAll();
    };

    return {
      get: () => ({ from: curFrom, to: curTo }),
      setFrom: (val) => {
        curFrom = clampStartTime(val);
        syncAll();
      },
      setTo: (val) => {
        curTo = clampEndTime(val, curFrom);
        syncAll();
      }
    };
  }

  function getWeekEvents(weekStart = getMgrWeekStart()) {
    if (!appData.eventsByWeek) appData.eventsByWeek = {};
    if (!appData.eventsByWeek[weekStart]) appData.eventsByWeek[weekStart] = {};
    return appData.eventsByWeek[weekStart];
  }

  function getDayEvents(dayId, weekStart = getMgrWeekStart()) {
    const raw = getWeekEvents(weekStart)?.[dayId];
    if (!raw) return [];
    const list = (Array.isArray(raw) ? raw : [raw]).map((ev, idx) => ({
      ...ev,
      id: ev.id || `ev_${dayId}_${idx}`
    }));
    return list.sort((a, b) => toShopMin(a.from) - toShopMin(b.from));
  }

  function getMgrWeekDates() {
    return getWeekDatesForOffset(mgrWeekOffset);
  }

  function getMgrWeekStart() {
    return getMgrWeekDates().mon;
  }

  function getPreviousWeekSourceSchedule(weekStart) {
    const curWeekStart = getWeekDatesForOffset(0).mon;
    const nextWeekStart = getWeekDatesForOffset(1).mon;
    if (weekStart === nextWeekStart) {
      const curDraft = appData.schedules?.[curWeekStart];
      if (curDraft && Object.keys(curDraft).length > 0) return curDraft;
      const curPub = appData.publishedSchedules?.[curWeekStart]?.schedule;
      if (curPub && Object.keys(curPub).length > 0) return curPub;
    }
    return {};
  }

  function getWeekSchedule(weekStart) {
    if (!appData.schedules) appData.schedules = {};
    if (!appData.touchedWeeks) appData.touchedWeeks = {};
    const nextWeekStart = getWeekDatesForOffset(1).mon;
    if (weekStart === nextWeekStart && !appData.touchedWeeks[nextWeekStart]) {
      return JSON.parse(JSON.stringify(getPreviousWeekSourceSchedule(nextWeekStart)));
    }
    if (!appData.schedules[weekStart]) appData.schedules[weekStart] = {};
    return appData.schedules[weekStart];
  }

  function getEditableWeekSchedule(weekStart) {
    if (!appData.schedules) appData.schedules = {};
    if (!appData.touchedWeeks) appData.touchedWeeks = {};
    const nextWeekStart = getWeekDatesForOffset(1).mon;
    if (weekStart === nextWeekStart && !appData.touchedWeeks[nextWeekStart]) {
      appData.schedules[nextWeekStart] = JSON.parse(JSON.stringify(getPreviousWeekSourceSchedule(nextWeekStart)));
      appData.touchedWeeks[nextWeekStart] = true;
    }
    if (!appData.schedules[weekStart]) appData.schedules[weekStart] = {};
    return appData.schedules[weekStart];
  }

  function getMgrSchedule() {
    return getWeekSchedule(getMgrWeekStart());
  }

  function formatEventSummary(ev) {
    const typeLbl = ev.type === 'party' ? 'Party' : 'Privé';
    const pplLbl = ev.type === 'prive' && ev.ppl ? `${ev.ppl}ppl` : '';
    return [typeLbl, ev.title || '', pplLbl].filter(Boolean).join(' ');
  }

  function formatShiftLabel(shift, separator = ' – ') {
    return `${shift.from}${separator}${shift.to}${shift.uncertain ? ' ?' : ''}`;
  }

  function roleLabel(roleId, isEn = false) {
    if (isEn && roleId === 'ypodoxi') return 'Reception';
    const found = ROLES.find((r) => r.id === roleId);
    return found ? found.label : roleId;
  }

  function isEnglishUser() {
    if (!currentUserId || currentUserId === 'MANAGER') return false;
    const emp = appData.employees.find((e) => e.id === currentUserId);
    return Boolean(emp && emp.name && emp.name.trim().toLowerCase() === 'faith');
  }

  function getLongTermBlockForDate(empId, dateIso) {
    const list = (appData && appData.longTermRequests) || [];
    return list.find((r) => r.empId === empId && r.fromDate <= dateIso && dateIso <= r.toDate) || null;
  }

  function getEffectiveAvailability(emp, dayId, weekDates = getMgrWeekDates()) {
    const dateIso = weekDates[dayId];
    const lt = dateIso ? getLongTermBlockForDate(emp.id, dateIso) : null;
    if (lt) {
      const { openTime, closeTime } = getShopBounds();
      return {
        mode: 'unavailable_all',
        from: openTime,
        to: closeTime,
        longTermLocked: true,
        longTermNote: lt.note || ''
      };
    }
    return emp.availability[dayId];
  }

  // Translates any employee availability (whether "can" or "cannot") into exact available hours within shop bounds.
  function computeAvailableWindows(av) {
    const { openTime, closeTime, openMin, closeMin } = getShopBounds();
    if (!av || av.mode === 'unavailable_all') return [];
    if (av.mode === 'available_all') {
      return [{ from: openTime, to: closeTime, allDay: true }];
    }
    if (av.mode === 'available_hours') {
      const rawStart = toShopMin(av.from || openTime);
      const rawEnd = toShopMin(av.to || closeTime);
      const cStart = Math.max(openMin, rawStart);
      const cEnd = Math.min(closeMin, rawEnd);
      if (cEnd <= cStart) return [];
      return [{ from: fromShopMin(cStart), to: fromShopMin(cEnd), allDay: cStart === openMin && cEnd === closeMin }];
    }
    // mode === 'unavailable_hours': subtract [uFrom, uTo] from [openMin, closeMin]
    const uStart = Math.max(openMin, Math.min(closeMin, toShopMin(av.from)));
    const uEnd = Math.max(openMin, Math.min(closeMin, toShopMin(av.to)));
    if (uEnd <= uStart) {
      return [{ from: openTime, to: closeTime, allDay: true }];
    }
    const windows = [];
    if (uStart > openMin) {
      windows.push({ from: fromShopMin(openMin), to: fromShopMin(uStart), allDay: false });
    }
    if (uEnd < closeMin) {
      windows.push({ from: fromShopMin(uEnd), to: fromShopMin(closeMin), allDay: false });
    }
    return windows;
  }

  function isShiftConflicting(shift, av) {
    if (!shift) return false;
    const windows = computeAvailableWindows(av);
    if (windows.length === 0) return true;

    const sStart = toShopMin(shift.from);
    let sEnd = toShopMin(shift.to);
    if (sEnd <= sStart) sEnd += 24 * 60;

    return !windows.some((w) => {
      const wStart = toShopMin(w.from);
      let wEnd = toShopMin(w.to);
      if (wEnd <= wStart) wEnd += 24 * 60;
      return wStart <= sStart && sEnd <= wEnd;
    });
  }

  function formatAvailability(av) {
    const { openTime, closeTime } = getShopBounds();
    const windows = computeAvailableWindows(av);
    if (windows.length === 0) {
      return { text: 'Δεν μπορεί', shortText: 'Κλειστό', cls: 'avail-none', available: false, windows };
    }
    if (windows.length === 1 && windows[0].allDay) {
      return {
        text: `Μπορεί όλη μέρα (${openTime} – ${closeTime})`,
        shortText: `${openTime}–${closeTime}`,
        cls: 'avail-all',
        available: true,
        windows
      };
    }
    const ranges = windows.map((w) => `${w.from}–${w.to}`).join(' & ');
    return {
      text: `Μπορεί ${ranges}`,
      shortText: ranges,
      cls: 'avail-hours',
      available: true,
      windows
    };
  }

  // App State
  let appData = loadData();
  let currentUserId = null; // employee id or 'MANAGER'
  let draftAvailability = null;
  let draftDesiredShifts = 5;

  let mgrTab = 'matrix'; // 'matrix' | 'settings'
  let mgrRoleFilter = 'all'; // 'all' | 'bar' | 'service' | 'ypodoxi'
  let mgrWeekOffset = 0; // 0 = current week, 1 = next week
  let empTab = 'availability'; // 'availability' | 'shifts'
  let empWeekOffset = 0; // 0 = current week, 1 = next week
  let modalTarget = null; // { empId, dayId }

  // DOM Elements
  const appEl = document.getElementById('app');
  const loginView = document.getElementById('login-view');
  const employeeView = document.getElementById('employee-view');
  const managerView = document.getElementById('manager-view');

  const loginForm = document.getElementById('login-form');
  const loginEmpSelect = document.getElementById('login-emp-select');
  const loginPinInput = document.getElementById('login-pin-input');
  const loginError = document.getElementById('login-error');
  const brandLogoBtn = document.getElementById('brand-logo-btn');

  const managerPinModal = document.getElementById('manager-pin-modal');
  const managerPinForm = document.getElementById('manager-pin-form');
  const managerPinInput = document.getElementById('manager-pin-input');
  const mgrPinError = document.getElementById('mgr-pin-error');

  const empName = document.getElementById('emp-name');
  const empRole = document.getElementById('emp-role');
  const empInsured = document.getElementById('emp-insured');
  const empAvailabilityPanel = document.getElementById('emp-availability-panel');
  const empShiftsPanel = document.getElementById('emp-shifts-panel');
  const empStickySaveBar = document.getElementById('emp-sticky-save-bar');
  const empShiftsDot = document.getElementById('emp-shifts-dot');
  const shiftsValueEl = document.getElementById('shifts-value');
  const shiftPillsEl = document.getElementById('shift-pills');
  const daysListEl = document.getElementById('days-list');

  const roleFiltersEl = document.getElementById('role-filters');
  const mgrWeekSwitcher = document.getElementById('mgr-week-switcher');
  const mgrPublishStatus = document.getElementById('mgr-publish-status');
  const publishScheduleBtn = document.getElementById('publish-schedule-btn');
  const mgrMatrixPanel = document.getElementById('mgr-matrix-panel');
  const mgrSettingsPanel = document.getElementById('mgr-settings-panel');
  const scheduleTable = document.getElementById('schedule-table');
  const coveragePanel = document.getElementById('coverage-panel');

  const settingsForm = document.getElementById('settings-form');
  const settingOpenH = document.getElementById('setting-open-h');
  const settingOpenM = document.getElementById('setting-open-m');
  const settingCloseH = document.getElementById('setting-close-h');
  const settingCloseM = document.getElementById('setting-close-m');

  const longtermForm = document.getElementById('longterm-form');
  const ltFromInput = document.getElementById('lt-from');
  const ltToInput = document.getElementById('lt-to');
  const ltNoteInput = document.getElementById('lt-note');
  const empLongtermListEl = document.getElementById('emp-longterm-list');

  const settingsGridEl = document.querySelector('.settings-grid');
  const mgrLongtermPanel = document.getElementById('mgr-longterm-panel');
  const mgrLongtermList = document.getElementById('mgr-longterm-list');
  const mgrLongtermCount = document.getElementById('mgr-longterm-count');
  const mgrStaffPanel = document.getElementById('mgr-staff-panel');
  const mgrStaffList = document.getElementById('mgr-staff-list');
  const mgrStaffCount = document.getElementById('mgr-staff-count');
  const staffAddForm = document.getElementById('staff-add-form');
  const staffNewName = document.getElementById('staff-new-name');
  const staffNewRole = document.getElementById('staff-new-role');
  const staffNewPin = document.getElementById('staff-new-pin');
  const staffNewInsured = document.getElementById('staff-new-insured');
  const staffNewInsuredRow = document.getElementById('staff-new-insured-row');
  let mgrSettingsSubView = 'main'; // 'main' | 'longterm' | 'staff'

  const shiftModal = document.getElementById('shift-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalSubtitle = document.getElementById('modal-subtitle');
  const modalAvailBanner = document.getElementById('modal-availability-banner');
  const shiftModalForm = document.getElementById('shift-modal-form');
  const shiftFromH = document.getElementById('shift-from-h');
  const shiftFromM = document.getElementById('shift-from-m');
  const shiftToH = document.getElementById('shift-to-h');
  const shiftToM = document.getElementById('shift-to-m');
  const shiftUncertainInput = document.getElementById('shift-uncertain');
  const modalRemoveBtn = document.getElementById('modal-remove-shift-btn');
  let modalTimeCtrl = { get: () => ({ from: '17:00', to: '01:00' }), setFrom: () => {}, setTo: () => {} };

  const eventModal = document.getElementById('event-modal');
  const eventModalTitle = document.getElementById('event-modal-title');
  const eventExistingList = document.getElementById('event-existing-list');
  const eventModalForm = document.getElementById('event-modal-form');
  const eventFromH = document.getElementById('event-from-h');
  const eventFromM = document.getElementById('event-from-m');
  const eventToH = document.getElementById('event-to-h');
  const eventToM = document.getElementById('event-to-m');
  const eventTitleInput = document.getElementById('event-title-input');
  const eventPplGroup = document.getElementById('event-ppl-group');
  const eventPplInput = document.getElementById('event-ppl-input');
  const eventModalRemoveBtn = document.getElementById('event-modal-remove-btn');
  let eventModalDayId = null;
  let eventEditingId = null;
  let eventModalType = 'prive';
  let eventTimeCtrl = { get: () => ({ from: '18:00', to: '20:00' }) };

  const toastEl = document.getElementById('toast');
  let toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2600);
  }

  function switchView(viewName) {
    loginView.hidden = viewName !== 'login';
    employeeView.hidden = viewName !== 'employee';
    managerView.hidden = viewName !== 'manager';
    appEl.scrollTop = 0;
  }

  // Lock top/bottom overscroll bounce on mobile (especially iOS Safari)
  let touchStartY = 0;
  appEl.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    touchStartY = e.touches[0].clientY;
    const maxScroll = appEl.scrollHeight - appEl.clientHeight;
    if (maxScroll <= 0) return;
    if (appEl.scrollTop <= 0) appEl.scrollTop = 1;
    else if (appEl.scrollTop >= maxScroll) appEl.scrollTop = maxScroll - 1;
  }, { passive: true });

  appEl.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 1) return;
    if (e.target && e.target.closest('.table-wrap, .modal')) return;
    const maxScroll = appEl.scrollHeight - appEl.clientHeight;
    if (maxScroll <= 0) {
      e.preventDefault();
      return;
    }
    const curY = e.touches[0].clientY;
    const deltaY = curY - touchStartY;
    if (appEl.scrollTop <= 0 && deltaY > 0) {
      e.preventDefault();
    } else if (appEl.scrollTop >= maxScroll && deltaY < 0) {
      e.preventDefault();
    }
  }, { passive: false });

  // Login Logic (Dropdown + 2-digit PIN, Double-tap Logo for Manager)
  function renderLoginEmployeeOptions() {
    const prevVal = loginEmpSelect.value;
    let html = '<option value="" disabled selected>Επίλεξε το όνομά σου...</option>';
    ROLES.forEach((role) => {
      const emps = appData.employees.filter((e) => e.role === role.id);
      if (emps.length === 0) return;
      html += `<optgroup label="${role.label}">`;
      emps.forEach((emp) => {
        html += `<option value="${escapeHtml(emp.id)}">${escapeHtml(emp.name)}</option>`;
      });
      html += '</optgroup>';
    });
    loginEmpSelect.innerHTML = html;
    if (prevVal && appData.employees.some((e) => e.id === prevVal)) {
      loginEmpSelect.value = prevVal;
    }
  }

  renderLoginEmployeeOptions();

  loginPinInput.addEventListener('input', () => {
    loginPinInput.value = loginPinInput.value.replace(/\D/g, '').slice(0, 2);
  });

  managerPinInput.addEventListener('input', () => {
    managerPinInput.value = managerPinInput.value.replace(/\D/g, '').slice(0, 4);
  });

  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    loginError.hidden = true;
    const empId = loginEmpSelect.value;
    const pin = loginPinInput.value.trim();

    if (!empId) {
      loginError.textContent = 'Επίλεξε το όνομά σου από τη λίστα.';
      loginError.hidden = false;
      return;
    }

    const emp = appData.employees.find((x) => x.id === empId);
    if (!emp) {
      loginError.textContent = 'Ο υπάλληλος δεν βρέθηκε.';
      loginError.hidden = false;
      return;
    }

    if (pin.length !== 2 || pin !== String(emp.pin || '')) {
      loginError.textContent = 'Λάθος 2-ψήφιο PIN.';
      loginError.hidden = false;
      return;
    }

    currentUserId = emp.id;
    saveSession(emp.id);
    draftDesiredShifts = emp.desiredShifts;
    draftAvailability = JSON.parse(JSON.stringify(emp.availability));
    renderEmployeeView(emp);
    switchView('employee');
  });

  // Secret Double-Tap on Logo -> Manager 4-digit PIN Modal
  function openManagerPinModal() {
    managerPinInput.value = '';
    mgrPinError.hidden = true;
    managerPinModal.hidden = false;
    setTimeout(() => managerPinInput.focus(), 60);
  }

  function closeManagerPinModal() {
    managerPinModal.hidden = true;
    managerPinInput.value = '';
    mgrPinError.hidden = true;
  }

  let lastLogoTap = 0;
  brandLogoBtn.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastLogoTap > 0 && now - lastLogoTap < 360) {
      e.preventDefault();
      lastLogoTap = 0;
      openManagerPinModal();
    } else {
      lastLogoTap = now;
    }
  }, { passive: false });

  brandLogoBtn.addEventListener('dblclick', () => {
    openManagerPinModal();
  });

  document.getElementById('mgr-pin-close-btn').addEventListener('click', closeManagerPinModal);
  document.getElementById('mgr-pin-cancel-btn').addEventListener('click', closeManagerPinModal);
  managerPinModal.addEventListener('click', (e) => {
    if (e.target === managerPinModal) closeManagerPinModal();
  });

  managerPinForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const entered = managerPinInput.value.trim();
    if (entered !== MANAGER_CODE) {
      mgrPinError.textContent = 'Λάθος κωδικός Manager.';
      mgrPinError.hidden = false;
      return;
    }
    closeManagerPinModal();
    currentUserId = 'MANAGER';
    saveSession('MANAGER');
    renderManagerView();
    switchView('manager');
  });

  function saveSession(userId) {
    try {
      localStorage.setItem(SESSION_KEY, userId);
    } catch (e) {}
  }

  function clearSession() {
    try {
      localStorage.removeItem(SESSION_KEY);
    } catch (e) {}
  }

  function getSavedSession() {
    try {
      return localStorage.getItem(SESSION_KEY);
    } catch (e) {
      return null;
    }
  }

  function restoreSession() {
    const saved = getSavedSession();
    if (!saved) return;
    if (saved === 'MANAGER') {
      currentUserId = 'MANAGER';
      renderManagerView();
      switchView('manager');
      return;
    }
    const emp = appData.employees.find((x) => x.id === saved);
    if (emp) {
      currentUserId = emp.id;
      draftDesiredShifts = emp.desiredShifts;
      draftAvailability = JSON.parse(JSON.stringify(emp.availability));
      renderEmployeeView(emp);
      switchView('employee');
    }
  }

  // Logout
  function logout() {
    currentUserId = null;
    clearSession();
    hideSaveAvailabilityError();
    applyEmployeeLanguage(false);
    loginPinInput.value = '';
    loginError.hidden = true;
    renderLoginEmployeeOptions();
    switchView('login');
  }

  document.getElementById('emp-logout-btn').addEventListener('click', logout);
  document.getElementById('mgr-logout-btn').addEventListener('click', logout);

  const saveAvailErrorEl = document.getElementById('save-availability-error');
  const saveAvailBtn = document.getElementById('save-availability-btn');

  function shiftsOverlap(shiftA, shiftB) {
    if (!shiftA || !shiftB) return false;
    const aStart = toShopMin(shiftA.from);
    let aEnd = toShopMin(shiftA.to);
    if (aEnd <= aStart) aEnd += 1440;
    const bStart = toShopMin(shiftB.from);
    let bEnd = toShopMin(shiftB.to);
    if (bEnd <= bStart) bEnd += 1440;
    return aStart < bEnd && bStart < aEnd;
  }

  function hasUnsavedAvailabilityChanges() {
    const emp = appData.employees.find((e) => e.id === currentUserId);
    if (!emp || !draftAvailability) return false;
    if (draftDesiredShifts !== emp.desiredShifts) return true;
    return DAYS.some((d) => {
      const saved = emp.availability?.[d.id];
      const draft = draftAvailability[d.id];
      if (!saved || !draft) return true;
      return saved.mode !== draft.mode || saved.from !== draft.from || saved.to !== draft.to;
    });
  }

  function updateSaveButtonPulse() {
    if (!saveAvailBtn) return;
    saveAvailBtn.classList.toggle('btn-unsaved-pulse', hasUnsavedAvailabilityChanges());
  }

  function hideSaveAvailabilityError() {
    if (!saveAvailErrorEl) return;
    saveAvailErrorEl.hidden = true;
    saveAvailErrorEl.textContent = '';
  }

  function applyEmployeeLanguage(isEn) {
    document.documentElement.lang = isEn ? 'en' : 'el';
    document.title = isEn
      ? 'Klio Schedule — Availability & Schedule'
      : 'Klio Schedule — Διαθεσιμότητα & Πρόγραμμα';

    const setTxt = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };
    const setAttr = (id, attr, val) => {
      const el = document.getElementById(id);
      if (el) el.setAttribute(attr, val);
    };

    setAttr('emp-insured', 'title', isEn ? 'Set by management' : 'Ορίζεται από τη διεύθυνση');
    setTxt('emp-logout-btn', isEn ? 'Log out' : 'Έξοδος');
    setTxt('emp-tab-avail', isEn ? 'Availability' : 'Διαθεσιμότητα');
    setTxt('emp-tab-shifts-label', isEn ? 'My shifts' : 'Οι βάρδιές μου');
    setTxt('emp-shifts-heading', isEn ? 'Desired shifts' : 'Επιθυμητά μεροκάματα');
    setTxt('emp-shifts-sub', isEn ? 'How many days do you want to work this week?' : 'Πόσες ημέρες θέλεις να δουλέψεις αυτή την εβδομάδα;');
    setAttr('emp-shifts-stepper', 'aria-label', isEn ? 'Desired shifts' : 'Επιθυμητά μεροκάματα');
    setAttr('shifts-minus', 'aria-label', isEn ? 'Decrease' : 'Μείωση');
    setAttr('shifts-plus', 'aria-label', isEn ? 'Increase' : 'Αύξηση');
    setTxt('emp-daily-heading', isEn ? 'Daily availability' : 'Διαθεσιμότητα ανά ημέρα');
    setTxt('emp-daily-sub', isEn ? 'Select for each day whether you can work or not' : 'Επίλεξε για κάθε ημέρα αν μπορείς ή δεν μπορείς');
    setTxt('emp-lt-heading', isEn ? 'Long-term absence' : 'Μακροχρόνια απουσία');
    setTxt('emp-lt-sub', isEn ? 'Add future dates when you are unavailable' : 'Δήλωσε μελλοντικές ημερομηνίες που δεν μπορείς');
    setTxt('lt-from-label', isEn ? 'From date' : 'Από ημερομηνία');
    setTxt('lt-to-label', isEn ? 'To date' : 'Έως ημερομηνία');
    setTxt('lt-note-label', isEn ? 'Note (optional)' : 'Σημείωση (προαιρετικό)');
    setAttr('lt-note', 'placeholder', isEn ? 'e.g. Exams, travel...' : 'π.χ. Εξεταστική, ταξίδι...');
    setTxt('lt-submit-btn', isEn ? '+ Add dates' : '+ Προσθήκη ημερομηνίας');
    setTxt('save-availability-btn', isEn ? 'Save availability' : 'Αποθήκευση διαθεσιμότητας');
  }

  // Employee View Rendering
  function updateEmpTabState(emp) {
    document.querySelectorAll('[data-emp-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-emp-tab') === empTab);
    });
    if (empAvailabilityPanel) empAvailabilityPanel.hidden = empTab !== 'availability';
    if (empShiftsPanel) empShiftsPanel.hidden = empTab !== 'shifts';
    if (empStickySaveBar) empStickySaveBar.hidden = empTab !== 'availability';

    const curWeekStart = getWeekDatesForOffset(0).mon;
    const nextWeekStart = getWeekDatesForOffset(1).mon;
    const hasAnyPublished = Boolean(
      appData.publishedSchedules?.[curWeekStart] || appData.publishedSchedules?.[nextWeekStart]
    );
    if (empShiftsDot) empShiftsDot.hidden = !hasAnyPublished;

    if (empTab === 'shifts' && emp) {
      renderEmployeeShiftsPanel(emp);
    }
  }

  document.querySelectorAll('[data-emp-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      empTab = btn.getAttribute('data-emp-tab') || 'availability';
      const emp = appData.employees.find((e) => e.id === currentUserId);
      updateEmpTabState(emp || null);
    });
  });

  function renderEmployeeShiftsPanel(emp) {
    if (!empShiftsPanel || !emp) return;
    const isEn = isEnglishUser();
    const w0Dates = getWeekDatesForOffset(0);
    const w1Dates = getWeekDatesForOffset(1);
    const activeDates = empWeekOffset === 1 ? w1Dates : w0Dates;
    const activeStart = activeDates.mon;
    const pub0 = appData.publishedSchedules?.[w0Dates.mon];
    const pub1 = appData.publishedSchedules?.[w1Dates.mon];
    const pub = appData.publishedSchedules?.[activeStart];

    const w0Text = isEn
      ? `This week (${formatWeekSpanLabel(w0Dates, true)})`
      : `Αυτή η εβδομάδα (${formatWeekSpanLabel(w0Dates, false)})`;
    const w1Text = isEn
      ? `Next week (${formatWeekSpanLabel(w1Dates, true)})`
      : `Επόμενη εβδομάδα (${formatWeekSpanLabel(w1Dates, false)})`;

    let bodyHtml = '';
    if (!pub) {
      const span = formatWeekSpanLabel(activeDates, isEn, true);
      bodyHtml = `
        <div class="card emp-shifts-empty">
          ${isEn
            ? `No schedule has been published yet for <strong>${span}</strong>.`
            : `Δεν έχει δημοσιευτεί ακόμα πρόγραμμα για την εβδομάδα <strong>${span}</strong>.`}
        </div>
      `;
    } else {
      const mySched = pub.schedule?.[emp.id] || {};
      const myShiftCount = Object.keys(mySched).length;
      const fullSpan = formatWeekSpanLabel(activeDates, isEn, true);
      let pubTimeLabel = '';
      if (pub.publishedAt) {
        const dt = new Date(pub.publishedAt);
        if (!Number.isNaN(dt.getTime())) {
          const hh = pad2(dt.getHours());
          const mm = pad2(dt.getMinutes());
          pubTimeLabel = isEn
            ? `Published ${dt.getDate()}/${dt.getMonth() + 1} at ${hh}:${mm}`
            : `Δημοσιεύτηκε ${dt.getDate()}/${dt.getMonth() + 1} στις ${hh}:${mm}`;
        }
      }

      const dayCardsHtml = DAYS.map((day) => {
        const myShift = mySched[day.id];
        const dayTitle = isEn ? day.labelEn : day.label;
        const dayDateShort = formatShortDM(activeDates[day.id]);
        const evList = Array.isArray(pub.events?.[day.id]) ? pub.events[day.id] : [];

        const eventsHtml = evList.length > 0
          ? `<div class="emp-shift-events">${evList.map((ev) => `<span class="emp-event-chip">${escapeHtml(formatEventSummary(ev))} • ${ev.from}–${ev.to}</span>`).join('')}</div>`
          : '';

        let coworkersHtml = '';
        if (myShift) {
          const roleOrderMap = {
            bar: { bar: 0, service: 1, ypodoxi: 2 },
            service: { service: 0, bar: 1, ypodoxi: 2 },
            ypodoxi: { ypodoxi: 0, bar: 1, service: 2 }
          };
          const rolePriority = roleOrderMap[emp.role] || { bar: 0, service: 1, ypodoxi: 2 };

          const coworkers = appData.employees
            .filter((other) => other.id !== emp.id && shiftsOverlap(myShift, pub.schedule?.[other.id]?.[day.id]))
            .map((other) => ({ emp: other, shift: pub.schedule[other.id][day.id] }))
            .sort((a, b) => {
              const rp = (rolePriority[a.emp.role] ?? 9) - (rolePriority[b.emp.role] ?? 9);
              if (rp !== 0) return rp;
              return toShopMin(a.shift.from) - toShopMin(b.shift.from) || a.emp.name.localeCompare(b.emp.name, 'el');
            });

          const cwTitle = isEn
            ? `Working with you (${coworkers.length})`
            : `Μαζί σου δουλεύουν (${coworkers.length})`;

          coworkersHtml = `
            <div class="coworkers-box">
              <div class="coworkers-title">${cwTitle}</div>
              ${coworkers.length > 0
                ? `<div class="coworkers-list">${coworkers.map(({ emp: cw, shift: cs }) => `
                    <span class="coworker-chip">
                      <span class="coworker-name">${escapeHtml(cw.name)}</span>
                      <span class="coworker-role">${roleLabel(cw.role, isEn)}</span>
                      <span class="coworker-time">${cs.from}–${cs.to}${cs.uncertain ? '?' : ''}</span>
                    </span>
                  `).join('')}</div>`
                : `<span class="muted">${isEn ? 'No overlapping shifts with other staff' : 'Δεν συμπίπτει η βάρδιά σου με άλλον συνάδελφο'}</span>`
              }
            </div>
          `;
        }

        return `
          <div class="card emp-shift-card ${myShift ? 'is-working' : 'is-off'}">
            <div class="emp-shift-card-top">
              <div>
                <span class="emp-shift-day-title">${dayTitle}</span>
                <span class="emp-shift-day-date">${dayDateShort}</span>
              </div>
              ${myShift
                ? `<span class="shift-time-pill">${formatShiftLabel(myShift)}</span>`
                : `<span class="shift-off-pill">${isEn ? 'Day off' : 'Ρεπό'}</span>`
              }
            </div>
            ${eventsHtml}
            ${coworkersHtml}
          </div>
        `;
      }).join('');

      const countWord = isEn
        ? (myShiftCount === 1 ? '1 shift' : `${myShiftCount} shifts`)
        : (myShiftCount === 1 ? '1 βάρδια' : `${myShiftCount} βάρδιες`);

      bodyHtml = `
        <div class="card emp-shifts-summary">
          <div>
            <div class="emp-shifts-summary-title">${isEn ? `Week ${fullSpan}` : `Εβδομάδα ${fullSpan}`}</div>
            ${pubTimeLabel ? `<div class="muted">${pubTimeLabel}</div>` : ''}
          </div>
          <span class="badge badge-pub-ok">${countWord}</span>
        </div>
        <div class="emp-shift-days">${dayCardsHtml}</div>
      `;
    }

    empShiftsPanel.innerHTML = `
      <div class="week-bar card">
        <div class="week-switcher" role="group">
          <button type="button" class="week-pill ${empWeekOffset === 0 ? 'active' : ''}" data-emp-week="0">
            ${w0Text} ${pub0 ? '<span class="pub-dot"></span>' : ''}
          </button>
          <button type="button" class="week-pill ${empWeekOffset === 1 ? 'active' : ''}" data-emp-week="1">
            ${w1Text} ${pub1 ? '<span class="pub-dot"></span>' : ''}
          </button>
        </div>
      </div>
      ${bodyHtml}
    `;

    empShiftsPanel.querySelectorAll('[data-emp-week]').forEach((btn) => {
      btn.addEventListener('click', () => {
        empWeekOffset = Number(btn.getAttribute('data-emp-week')) || 0;
        renderEmployeeShiftsPanel(emp);
      });
    });
  }

  function renderEmployeeView(emp) {
    const isEn = Boolean(emp && emp.name && emp.name.trim().toLowerCase() === 'faith');
    applyEmployeeLanguage(isEn);
    hideSaveAvailabilityError();

    empName.textContent = emp.name;
    empRole.textContent = roleLabel(emp.role, isEn);

    if (emp.role === 'ypodoxi') {
      empInsured.hidden = true;
    } else {
      empInsured.hidden = false;
      if (emp.insured) {
        empInsured.textContent = isEn ? 'Insured' : 'Ναυτολογημένος';
        empInsured.className = 'badge badge-insured-yes';
      } else {
        empInsured.textContent = isEn ? 'Uninsured' : 'Μη ναυτολογημένος';
        empInsured.className = 'badge badge-insured-no';
      }
    }

    renderShiftsStepper();
    renderDaysList();
    renderEmpLongTermSection(emp.id);
    updateEmpTabState(emp);
    updateSaveButtonPulse();
  }

  function renderEmpLongTermSection(empId) {
    const isEn = isEnglishUser();
    const today = getTodayISO();
    ltFromInput.min = today;
    ltToInput.min = today;
    if (!ltFromInput.value || ltFromInput.value < today) ltFromInput.value = today;
    if (!ltToInput.value || ltToInput.value < ltFromInput.value) ltToInput.value = ltFromInput.value;

    const myRequests = (appData.longTermRequests || [])
      .filter((r) => r.empId === empId && r.toDate >= today)
      .sort((a, b) => a.fromDate.localeCompare(b.fromDate));

    empLongtermListEl.innerHTML = '';
    if (myRequests.length === 0) return;

    myRequests.forEach((req) => {
      const item = document.createElement('div');
      item.className = 'longterm-item';
      item.innerHTML = `
        <div class="longterm-item-info">
          <span class="longterm-dates">${formatGreekDateRange(req.fromDate, req.toDate, isEn)}</span>
          ${req.note ? `<span class="longterm-note">${req.note}</span>` : ''}
        </div>
        <button type="button" class="btn btn-danger-ghost btn-sm" aria-label="${isEn ? 'Delete' : 'Διαγραφή'}">×</button>
      `;
      item.querySelector('button').addEventListener('click', () => {
        appData.longTermRequests = appData.longTermRequests.filter((r) => r.id !== req.id);
        saveData(appData);
        deleteLongTermFromCloud(req.id);
        hideSaveAvailabilityError();
        renderEmpLongTermSection(empId);
        renderDaysList();
        showToast(isEn ? 'Date removed' : 'Η ημερομηνία αφαιρέθηκε');
      });
      empLongtermListEl.appendChild(item);
    });
  }

  ltFromInput.addEventListener('change', () => {
    ltToInput.min = ltFromInput.value;
    if (ltToInput.value < ltFromInput.value) {
      ltToInput.value = ltFromInput.value;
    }
  });

  longtermForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!currentUserId || currentUserId === 'MANAGER') return;
    const isEn = isEnglishUser();
    const fromDate = ltFromInput.value;
    const toDate = ltToInput.value || fromDate;
    if (!fromDate || toDate < fromDate) {
      showToast(isEn ? 'Check the dates' : 'Έλεγξε τις ημερομηνίες');
      return;
    }
    const newReq = {
      id: `lt_${Date.now()}`,
      empId: currentUserId,
      fromDate,
      toDate,
      note: ltNoteInput.value.trim()
    };
    appData.longTermRequests.push(newReq);
    saveData(appData);
    syncLongTermToCloud(newReq);
    ltNoteInput.value = '';
    hideSaveAvailabilityError();
    renderEmpLongTermSection(currentUserId);
    renderDaysList();
    showToast(isEn ? 'Long-term absence saved!' : 'Η μακροχρόνια απουσία καταχωρήθηκε!');
  });

  function renderShiftsStepper() {
    shiftsValueEl.textContent = draftDesiredShifts;
    shiftPillsEl.innerHTML = '';
    for (let i = 1; i <= 7; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `shift-pill${draftDesiredShifts === i ? ' active' : ''}`;
      btn.textContent = i;
      btn.addEventListener('click', () => {
        draftDesiredShifts = i;
        hideSaveAvailabilityError();
        renderShiftsStepper();
        updateSaveButtonPulse();
      });
      shiftPillsEl.appendChild(btn);
    }
  }

  document.getElementById('shifts-minus').addEventListener('click', () => {
    if (draftDesiredShifts > 1) {
      draftDesiredShifts--;
      hideSaveAvailabilityError();
      renderShiftsStepper();
      updateSaveButtonPulse();
    }
  });

  document.getElementById('shifts-plus').addEventListener('click', () => {
    if (draftDesiredShifts < 7) {
      draftDesiredShifts++;
      hideSaveAvailabilityError();
      renderShiftsStepper();
      updateSaveButtonPulse();
    }
  });

  function renderDaysList() {
    const isEn = isEnglishUser();
    daysListEl.innerHTML = '';
    const weekDates = getCurrentWeekDates();

    DAYS.forEach((day) => {
      const ltBlock = currentUserId ? getLongTermBlockForDate(currentUserId, weekDates[day.id]) : null;
      const av = draftAvailability[day.id];
      const isCan = !ltBlock && (av.mode === 'available_all' || av.mode === 'available_hours');
      const isAllDay = ltBlock || av.mode === 'available_all' || av.mode === 'unavailable_all';
      const dayTitle = isEn ? day.labelEn : day.label;

      let cardStateClass = 'state-available';
      if (ltBlock || av.mode === 'unavailable_all') cardStateClass = 'state-unavailable';
      else if (av.mode === 'available_hours' || av.mode === 'unavailable_hours') cardStateClass = 'state-partial';

      const card = document.createElement('div');
      card.className = `card day-card ${cardStateClass}`;

      card.innerHTML = `
        <div class="day-card-top">
          <span class="day-name">${dayTitle}</span>
          ${ltBlock
            ? `<span class="badge badge-this-week">${isEn ? 'Long-term absence' : 'Μακροχρόνια απουσία'}${ltBlock.note ? ` • ${ltBlock.note}` : ''}</span>`
            : `<div class="segmented" role="group" aria-label="${dayTitle}">
                 <button type="button" class="seg-btn ${isCan ? 'active-can' : ''}" data-action="can">${isEn ? 'Available' : 'Μπορώ'}</button>
                 <button type="button" class="seg-btn ${!isCan ? 'active-cannot' : ''}" data-action="cannot">${isEn ? 'Unavailable' : 'Δεν μπορώ'}</button>
               </div>`
          }
        </div>
        ${ltBlock ? '' : `
        <div class="day-card-sub">
          <div class="sub-mode-row">
            <span class="time-range-label">${isEn ? (isCan ? 'Duration:' : 'Range:') : (isCan ? 'Διάρκεια:' : 'Εύρος:')}</span>
            <div class="sub-mode-pills">
              <button type="button" class="sub-pill ${isAllDay ? 'active' : ''}" data-sub="all">${isEn ? 'All day' : 'Όλη μέρα'}</button>
              <button type="button" class="sub-pill ${!isAllDay ? 'active' : ''}" data-sub="hours">
                ${isEn ? (isCan ? 'Specific hours' : 'Only some hours') : (isCan ? 'Συγκεκριμένες ώρες' : 'Μόνο κάποιες ώρες')}
              </button>
            </div>
          </div>
          ${!isAllDay ? `
            <div class="time-range-box">
              <span class="time-range-label">${isEn ? (isCan ? 'Available:' : 'Unavailable:') : (isCan ? 'Μπορώ:' : 'Δεν μπορώ:')}</span>
              <div class="time-inputs">
                <div class="time-field">
                  <span class="time-field-label">${isEn ? 'From' : 'Από'}</span>
                  <div class="dual-time">
                    <select class="time-from-h" aria-label="${isEn ? 'Start hour' : 'Ώρα έναρξης'}"></select>
                    <span class="time-colon">:</span>
                    <select class="time-from-m" aria-label="${isEn ? 'Start minutes' : 'Λεπτά έναρξης'}"></select>
                  </div>
                </div>
                <div class="time-field">
                  <span class="time-field-label">${isEn ? 'To' : 'Έως'}</span>
                  <div class="dual-time">
                    <select class="time-to-h" aria-label="${isEn ? 'End hour' : 'Ώρα λήξης'}"></select>
                    <span class="time-colon">:</span>
                    <select class="time-to-m" aria-label="${isEn ? 'End minutes' : 'Λεπτά λήξης'}"></select>
                  </div>
                </div>
              </div>
            </div>
          ` : ''}
        </div>`}
      `;

      if (!ltBlock) {
        card.querySelector('[data-action="can"]').addEventListener('click', () => {
          if (!isCan) {
            av.mode = 'available_all';
            hideSaveAvailabilityError();
            renderDaysList();
            updateSaveButtonPulse();
          }
        });

        card.querySelector('[data-action="cannot"]').addEventListener('click', () => {
          if (isCan) {
            av.mode = 'unavailable_all';
            hideSaveAvailabilityError();
            renderDaysList();
            updateSaveButtonPulse();
          }
        });

        card.querySelector('[data-sub="all"]').addEventListener('click', () => {
          av.mode = isCan ? 'available_all' : 'unavailable_all';
          hideSaveAvailabilityError();
          renderDaysList();
          updateSaveButtonPulse();
        });

        card.querySelector('[data-sub="hours"]').addEventListener('click', () => {
          av.mode = isCan ? 'available_hours' : 'unavailable_hours';
          hideSaveAvailabilityError();
          renderDaysList();
          updateSaveButtonPulse();
        });

        const fromH = card.querySelector('.time-from-h');
        const fromM = card.querySelector('.time-from-m');
        const toH = card.querySelector('.time-to-h');
        const toM = card.querySelector('.time-to-m');
        if (fromH && fromM && toH && toM) {
          wireDualTimePair(fromH, fromM, toH, toM, av.from, av.to, (newFrom, newTo) => {
            av.from = newFrom;
            av.to = newTo;
            hideSaveAvailabilityError();
            updateSaveButtonPulse();
          });
        }
      }

      daysListEl.appendChild(card);
    });
  }

  saveAvailBtn.addEventListener('click', () => {
    const emp = appData.employees.find((e) => e.id === currentUserId);
    if (!emp) return;
    const isEn = isEnglishUser();
    const weekDates = getCurrentWeekDates();
    const availableDaysCount = DAYS.filter((d) => {
      const ltBlock = getLongTermBlockForDate(emp.id, weekDates[d.id]);
      if (ltBlock) return false;
      return computeAvailableWindows(draftAvailability[d.id]).length > 0;
    }).length;

    if (draftDesiredShifts > availableDaysCount) {
      const msg = isEn
        ? `Issue: You selected ${draftDesiredShifts} desired shifts, but you are only available on ${availableDaysCount} ${availableDaysCount === 1 ? 'day' : 'days'}. Update your availability or reduce your desired shifts.`
        : `Υπάρχει θέμα: Έχεις δηλώσει ότι θέλεις ${draftDesiredShifts} μεροκάματα, αλλά μπορείς μόνο ${availableDaysCount} ${availableDaysCount === 1 ? 'ημέρα' : 'ημέρες'}. Άλλαξε τη διαθεσιμότητά σου ή μείωσε τα επιθυμητά μεροκάματα.`;
      if (saveAvailErrorEl) {
        saveAvailErrorEl.textContent = msg;
        saveAvailErrorEl.hidden = false;
      }
      showToast(isEn ? 'Desired shifts exceed available days' : 'Έλεγξε τα επιθυμητά μεροκάματα και τη διαθεσιμότητα');
      return;
    }

    hideSaveAvailabilityError();
    emp.desiredShifts = draftDesiredShifts;
    emp.availability = JSON.parse(JSON.stringify(draftAvailability));
    saveData(appData);
    syncEmployeeToCloud(emp);
    updateSaveButtonPulse();
    showToast(isEn ? 'Availability saved!' : 'Η διαθεσιμότητα αποθηκεύτηκε!');
  });

  // Manager View Logic
  function getAssignedShiftCount(empId) {
    const empSched = getMgrSchedule()[empId];
    if (!empSched) return 0;
    return Object.keys(empSched).length;
  }

  function updateRoleFilterCounts() {
    const total = appData.employees.length;
    const counts = {
      all: total,
      bar: appData.employees.filter((e) => e.role === 'bar').length,
      service: appData.employees.filter((e) => e.role === 'service').length,
      ypodoxi: appData.employees.filter((e) => e.role === 'ypodoxi').length
    };
    const labels = {
      all: `Όλα (${counts.all})`,
      bar: `Bar (${counts.bar})`,
      service: `Service (${counts.service})`,
      ypodoxi: `Υποδοχή (${counts.ypodoxi})`
    };
    document.querySelectorAll('#role-filters .filter-pill').forEach((btn) => {
      const r = btn.getAttribute('data-role');
      if (labels[r]) btn.textContent = labels[r];
    });
  }

  function renderMgrWeekBar() {
    const w0Dates = getWeekDatesForOffset(0);
    const w1Dates = getWeekDatesForOffset(1);
    const pub0 = appData.publishedSchedules?.[w0Dates.mon];
    const pub1 = appData.publishedSchedules?.[w1Dates.mon];

    if (mgrWeekSwitcher) {
      mgrWeekSwitcher.querySelectorAll('[data-week-offset]').forEach((btn) => {
        const off = Number(btn.getAttribute('data-week-offset'));
        const dates = off === 1 ? w1Dates : w0Dates;
        const pub = off === 1 ? pub1 : pub0;
        const prefix = off === 1 ? 'Επόμενη εβδομάδα' : 'Αυτή η εβδομάδα';
        btn.innerHTML = `${prefix} (${formatWeekSpanLabel(dates)}) ${pub ? '<span class="pub-dot"></span>' : ''}`;
        btn.classList.toggle('active', mgrWeekOffset === off);
      });
    }

    if (mgrPublishStatus) {
      const weekStart = getMgrWeekStart();
      const pub = appData.publishedSchedules?.[weekStart];
      if (!pub) {
        mgrPublishStatus.textContent = 'Μη δημοσιευμένο';
        mgrPublishStatus.className = 'badge badge-pub-none';
      } else {
        const curSchedStr = JSON.stringify(getMgrSchedule());
        const pubSchedStr = JSON.stringify(pub.schedule || {});
        const curEvStr = JSON.stringify(getWeekEvents(weekStart));
        const pubEvStr = JSON.stringify(pub.events || {});
        if (curSchedStr === pubSchedStr && curEvStr === pubEvStr) {
          const dt = pub.publishedAt ? new Date(pub.publishedAt) : null;
          const timeSuffix = dt && !Number.isNaN(dt.getTime())
            ? ` • ${dt.getDate()}/${dt.getMonth() + 1} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`
            : '';
          mgrPublishStatus.textContent = `Δημοσιευμένο${timeSuffix}`;
          mgrPublishStatus.className = 'badge badge-pub-ok';
        } else {
          mgrPublishStatus.textContent = 'Υπάρχουν νέες αλλαγές';
          mgrPublishStatus.className = 'badge badge-pub-dirty';
        }
      }
    }
  }

  if (mgrWeekSwitcher) {
    mgrWeekSwitcher.querySelectorAll('[data-week-offset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        mgrWeekOffset = Number(btn.getAttribute('data-week-offset')) || 0;
        renderManagerView();
      });
    });
  }

  function renderManagerView() {
    updateRoleFilterCounts();
    mgrMatrixPanel.hidden = mgrTab !== 'matrix';
    mgrSettingsPanel.hidden = mgrTab !== 'settings';
    roleFiltersEl.hidden = mgrTab !== 'matrix';

    document.querySelectorAll('[data-mgr-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-mgr-tab') === mgrTab);
    });

    document.querySelectorAll('#role-filters .filter-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-role') === mgrRoleFilter);
    });

    if (mgrTab === 'matrix') {
      renderMgrWeekBar();
      renderMgrMatrix();
    } else {
      renderMgrSettings();
    }
  }

  function renderMgrSettings() {
    settingsGridEl.hidden = mgrSettingsSubView !== 'main';
    mgrLongtermPanel.hidden = mgrSettingsSubView !== 'longterm';
    mgrStaffPanel.hidden = mgrSettingsSubView !== 'staff';

    const today = getTodayISO();
    const upcoming = (appData.longTermRequests || [])
      .filter((r) => r.toDate >= today)
      .sort((a, b) => a.fromDate.localeCompare(b.fromDate));

    mgrLongtermCount.textContent = String(upcoming.length);
    mgrStaffCount.textContent = String(appData.employees.length);

    if (mgrSettingsSubView === 'main') {
      const all24Hours = Array.from({ length: 24 }, (_, i) => i);
      const { openTime, closeTime } = getShopBounds();
      populateDualSelect(settingOpenH, settingOpenM, all24Hours, 0, 1435, 0, 1435, openTime);
      populateDualSelect(settingCloseH, settingCloseM, all24Hours, 0, 1435, 0, 1435, closeTime);
    } else if (mgrSettingsSubView === 'longterm') {
      renderMgrLongTermList(upcoming);
    } else if (mgrSettingsSubView === 'staff') {
      renderMgrStaffList();
    }
  }

  function renderMgrStaffList() {
    mgrStaffList.innerHTML = '';
    staffNewInsuredRow.hidden = staffNewRole.value === 'ypodoxi';

    ROLES.forEach((role) => {
      const emps = appData.employees.filter((e) => e.role === role.id);
      if (emps.length === 0) return;

      const group = document.createElement('div');
      group.className = 'staff-role-group';
      group.innerHTML = `<div class="staff-role-title">${role.label} (${emps.length})</div>`;

      emps.forEach((emp) => {
        const card = document.createElement('div');
        card.className = 'card staff-mgr-card';
        const showInsured = emp.role !== 'ypodoxi';
        card.innerHTML = `
          <div class="staff-card-head">
            <strong>${escapeHtml(emp.name)}</strong>
            <button type="button" class="btn btn-danger-ghost btn-sm" aria-label="Διαγραφή υπαλλήλου">×</button>
          </div>
          <div class="staff-card-controls">
            <select class="staff-role-sel" aria-label="Πόστο">
              <option value="bar"${emp.role === 'bar' ? ' selected' : ''}>Bar</option>
              <option value="service"${emp.role === 'service' ? ' selected' : ''}>Service</option>
              <option value="ypodoxi"${emp.role === 'ypodoxi' ? ' selected' : ''}>Υποδοχή</option>
            </select>
            <div class="staff-pin-wrap">
              <span>PIN</span>
              <input type="text" class="staff-pin-input" inputmode="numeric" maxlength="2" value="${escapeHtml(emp.pin || '00')}" aria-label="2-ψήφιο PIN">
            </div>
            ${showInsured
              ? `<button type="button" class="staff-insured-btn${emp.insured ? ' active' : ''}">${emp.insured ? 'Ναυτ.' : 'Μη ναυτ.'}</button>`
              : ''
            }
          </div>
        `;

        card.querySelector('.staff-role-sel').addEventListener('change', (e) => {
          emp.role = e.target.value;
          if (emp.role === 'ypodoxi') emp.insured = false;
          saveData(appData);
          syncEmployeeToCloud(emp);
          renderLoginEmployeeOptions();
          renderMgrStaffList();
          updateRoleFilterCounts();
          showToast('Το πόστο ενημερώθηκε');
        });

        const pinInput = card.querySelector('.staff-pin-input');
        pinInput.addEventListener('input', () => {
          pinInput.value = pinInput.value.replace(/\D/g, '').slice(0, 2);
        });
        pinInput.addEventListener('change', () => {
          const clean = pinInput.value.replace(/\D/g, '').padStart(2, '0').slice(0, 2);
          pinInput.value = clean;
          emp.pin = clean;
          saveData(appData);
          syncEmployeeToCloud(emp);
          showToast(`PIN ενημερώθηκε (${emp.name}: ${clean})`);
        });

        const insBtn = card.querySelector('.staff-insured-btn');
        if (insBtn) {
          insBtn.addEventListener('click', () => {
            emp.insured = !emp.insured;
            saveData(appData);
            syncEmployeeToCloud(emp);
            renderMgrStaffList();
            showToast(emp.insured ? 'Ναυτολογημένος' : 'Μη ναυτολογημένος');
          });
        }

        card.querySelector('.btn-danger-ghost').addEventListener('click', () => {
          const removedReqs = (appData.longTermRequests || []).filter((r) => r.empId === emp.id);
          appData.employees = appData.employees.filter((x) => x.id !== emp.id);
          Object.keys(appData.schedules || {}).forEach((wKey) => {
            if (appData.schedules[wKey]) delete appData.schedules[wKey][emp.id];
          });
          appData.longTermRequests = (appData.longTermRequests || []).filter((r) => r.empId !== emp.id);
          saveData(appData);
          deleteEmployeeFromCloud(emp.id);
          removedReqs.forEach((r) => deleteLongTermFromCloud(r.id));
          renderLoginEmployeeOptions();
          renderMgrSettings();
          updateRoleFilterCounts();
          showToast(`Ο/Η ${emp.name} διαγράφηκε`);
        });

        group.appendChild(card);
      });

      mgrStaffList.appendChild(group);
    });
  }

  staffNewRole.addEventListener('change', () => {
    staffNewInsuredRow.hidden = staffNewRole.value === 'ypodoxi';
    if (staffNewRole.value === 'ypodoxi') staffNewInsured.checked = false;
  });

  staffNewPin.addEventListener('input', () => {
    staffNewPin.value = staffNewPin.value.replace(/\D/g, '').slice(0, 2);
  });

  staffAddForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = staffNewName.value.trim();
    const role = staffNewRole.value;
    const pin = staffNewPin.value.replace(/\D/g, '').slice(0, 2);

    if (!name) {
      showToast('Γράψε όνομα υπαλλήλου');
      return;
    }
    if (pin.length !== 2) {
      showToast('Βάλε 2-ψήφιο PIN');
      return;
    }

    const { openTime, closeTime } = getShopBounds();
    const defaultWeek = {};
    DAYS.forEach((d) => {
      defaultWeek[d.id] = { mode: 'available_all', from: openTime, to: closeTime };
    });

    const newEmp = {
      id: `emp_${Date.now()}`,
      name,
      role,
      insured: role === 'ypodoxi' ? false : staffNewInsured.checked,
      pin,
      order: appData.employees.length,
      desiredShifts: 4,
      availability: defaultWeek
    };

    appData.employees.push(newEmp);
    saveData(appData);
    syncEmployeeToCloud(newEmp);
    renderLoginEmployeeOptions();
    staffNewName.value = '';
    staffNewPin.value = '';
    staffNewInsured.checked = false;
    renderMgrSettings();
    updateRoleFilterCounts();
    showToast(`Προστέθηκε: ${name}`);
  });

  document.getElementById('open-staff-btn').addEventListener('click', () => {
    mgrSettingsSubView = 'staff';
    renderMgrSettings();
  });

  document.getElementById('close-staff-btn').addEventListener('click', () => {
    mgrSettingsSubView = 'main';
    renderMgrSettings();
  });

  document.getElementById('restore-default-staff-btn').addEventListener('click', () => {
    const defaultEmps = createSeedData().employees;
    appData.employees = defaultEmps;
    saveData(appData);
    if (db && firebaseReady) {
      const batch = db.batch();
      defaultEmps.forEach((emp, idx) => {
        batch.set(db.collection('employees').doc(emp.id), { ...emp, order: idx });
      });
      batch.commit().catch(() => {});
    }
    renderLoginEmployeeOptions();
    renderMgrSettings();
    updateRoleFilterCounts();
    showToast('Το αρχικό προσωπικό (12 άτομα) επανήλθε!');
  });

  function renderMgrLongTermList(upcoming) {
    mgrLongtermList.innerHTML = '';
    if (upcoming.length === 0) {
      mgrLongtermList.innerHTML = `<div class="card longterm-empty">Δεν υπάρχουν προγραμματισμένες μελλοντικές απουσίες.</div>`;
      return;
    }

    const weekDates = getCurrentWeekDates();
    const weekStart = weekDates.mon;
    const weekEnd = weekDates.sun;

    upcoming.forEach((req) => {
      const emp = appData.employees.find((e) => e.id === req.empId);
      if (!emp) return;
      const inCurrentWeek = req.fromDate <= weekEnd && req.toDate >= weekStart;

      const card = document.createElement('div');
      card.className = 'card longterm-mgr-card';
      card.innerHTML = `
        <div class="longterm-mgr-left">
          <div class="longterm-mgr-top">
            <strong>${escapeHtml(emp.name)}</strong>
            <span class="badge badge-role">${roleLabel(emp.role)}</span>
            ${inCurrentWeek ? '<span class="badge badge-this-week">Αυτή την εβδομάδα</span>' : ''}
          </div>
          <span class="longterm-dates">${formatGreekDateRange(req.fromDate, req.toDate)}</span>
          ${req.note ? `<span class="longterm-note">${escapeHtml(req.note)}</span>` : ''}
        </div>
      `;

      mgrLongtermList.appendChild(card);
    });
  }

  document.getElementById('open-longterm-btn').addEventListener('click', () => {
    mgrSettingsSubView = 'longterm';
    renderMgrSettings();
  });

  document.getElementById('close-longterm-btn').addEventListener('click', () => {
    mgrSettingsSubView = 'main';
    renderMgrSettings();
  });

  settingsForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const newOpen = `${settingOpenH.value}:${settingOpenM.value}`;
    const newClose = `${settingCloseH.value}:${settingCloseM.value}`;
    if (newOpen === newClose) {
      showToast('Το άνοιγμα και το κλείσιμο δεν μπορεί να είναι ίδια');
      return;
    }
    appData.settings = { openTime: newOpen, closeTime: newClose };
    saveData(appData);
    syncStateToCloud('settings', { ...appData.settings, eventsWeekStart: appData.eventsWeekStart });
    showToast(`Ωράριο ενημερώθηκε (${newOpen} – ${newClose})`);
  });

  document.querySelectorAll('[data-mgr-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      mgrTab = btn.getAttribute('data-mgr-tab');
      if (mgrTab === 'settings') mgrSettingsSubView = 'main';
      renderManagerView();
    });
  });

  document.querySelectorAll('#role-filters .filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      mgrRoleFilter = btn.getAttribute('data-role');
      renderManagerView();
    });
  });

  function renderMgrMatrix() {
    const rolesToShow = mgrRoleFilter === 'all'
      ? ROLES
      : ROLES.filter((r) => r.id === mgrRoleFilter);
    const mgrWeekDates = getMgrWeekDates();
    const mgrWeekStart = mgrWeekDates.mon;
    const mgrSched = getMgrSchedule();

    let html = `
      <thead>
        <tr>
          <th>Υπάλληλος</th>
          ${DAYS.map((d) => `<th class="day-col" data-event-day="${d.id}" title="Πάτησε για Party / Privé">${d.short}<span class="day-date-sub">${formatShortDM(mgrWeekDates[d.id])}</span></th>`).join('')}
          <th class="total-col">Σύνολο</th>
        </tr>
      </thead>
      <tbody>
    `;

    const dayEventsMap = {};
    let maxEventsInDay = 0;
    DAYS.forEach((d) => {
      const list = getDayEvents(d.id, mgrWeekStart);
      dayEventsMap[d.id] = list;
      if (list.length > maxEventsInDay) maxEventsInDay = list.length;
    });

    for (let r = 0; r < maxEventsInDay; r++) {
      html += `<tr class="events-row"><td>${r === 0 ? 'EVENTS' : ''}</td>`;
      DAYS.forEach((d) => {
        const ev = dayEventsMap[d.id][r];
        if (ev) {
          html += `
            <td class="day-cell">
              <button type="button" class="event-cell-pill" data-event-day="${d.id}" data-event-id="${escapeHtml(ev.id || '')}">
                <span>${escapeHtml(formatEventSummary(ev))}</span>
                <span>${ev.from}–${ev.to}</span>
              </button>
            </td>
          `;
        } else {
          html += `<td class="day-cell"></td>`;
        }
      });
      html += `<td class="total-cell"></td></tr>`;
    }

    rolesToShow.forEach((role) => {
      const emps = appData.employees.filter((e) => e.role === role.id);
      html += `
        <tr class="group-row">
          <td class="group-sticky-cell">${toGreekUpper(role.label)}</td>
          <td colspan="${DAYS.length + 1}"></td>
        </tr>
      `;

      emps.forEach((emp) => {
        const assignedCount = getAssignedShiftCount(emp.id);
        let counterCls = '';
        if (assignedCount === emp.desiredShifts) counterCls = 'met';
        else if (assignedCount > emp.desiredShifts) counterCls = 'over';

        const insuredBadge = emp.role === 'ypodoxi'
          ? ''
          : `<br><span class="badge ${emp.insured ? 'badge-insured-yes' : 'badge-insured-no'}" style="margin-top:3px;">
               ${emp.insured ? 'Ναυτ.' : 'Μη ναυτ.'}
             </span>`;

        html += `<tr>`;
        html += `
          <td>
            <strong>${emp.name}</strong>${insuredBadge}
          </td>
        `;

        DAYS.forEach((day) => {
          const av = getEffectiveAvailability(emp, day.id, mgrWeekDates);
          const avInfo = formatAvailability(av);
          const shift = mgrSched[emp.id]?.[day.id];

          let cellCls = 'cell-btn';
          if (shift) {
            cellCls += ' has-shift';
            if (isShiftConflicting(shift, av)) cellCls += ' has-shift-conflict';
          } else if (!avInfo.available) {
            cellCls += ' cell-unavail';
          }

          let label = '+';
          let hint = '';
          if (shift) {
            label = formatShiftLabel(shift, '–');
          } else if (!avInfo.available) {
            label = 'Κλειστό';
            if (av?.longTermLocked) hint = 'Άδεια';
          } else if (avInfo.windows.length === 1 && avInfo.windows[0].allDay) {
            label = 'Όλη μέρα';
          } else {
            label = 'Μπορεί';
            hint = avInfo.shortText;
          }

          html += `
            <td class="day-cell">
              <button type="button" class="${cellCls}" data-cell-emp="${emp.id}" data-cell-day="${day.id}">
                <span>${label}</span>
                ${hint ? `<span class="cell-hint">${hint}</span>` : ''}
              </button>
            </td>
          `;
        });

        html += `
          <td class="total-cell">
            <span class="shifts-counter ${counterCls}">
              ${assignedCount} / ${emp.desiredShifts}
            </span>
          </td>
        `;
        html += `</tr>`;
      });
    });

    html += `</tbody>`;
    scheduleTable.innerHTML = html;

    scheduleTable.querySelectorAll('[data-cell-emp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        openShiftModal(
          btn.getAttribute('data-cell-emp'),
          btn.getAttribute('data-cell-day')
        );
      });
    });

    scheduleTable.querySelectorAll('[data-event-day]').forEach((el) => {
      el.addEventListener('click', () => {
        openEventModal(
          el.getAttribute('data-event-day'),
          el.getAttribute('data-event-id') || null
        );
      });
    });

    renderCoveragePanel();
  }

  function computeInsuredCoverage(dayId) {
    const { openMin, closeMin } = getShopBounds();
    const insuredEmps = appData.employees.filter((e) => e.role !== 'ypodoxi' && e.insured);
    const totalSpan = closeMin - openMin;
    const step = 30;
    const slots = [];
    const mgrSched = getMgrSchedule();

    for (let m = openMin; m < closeMin; m += step) {
      const slotEnd = Math.min(m + step, closeMin);
      let count = 0;
      insuredEmps.forEach((emp) => {
        const shift = mgrSched[emp.id]?.[dayId];
        if (!shift) return;
        const sStart = toShopMin(shift.from);
        let sEnd = toShopMin(shift.to);
        if (sEnd <= sStart) sEnd += 24 * 60;
        if (sStart <= m && sEnd >= slotEnd) {
          count++;
        }
      });
      const level = count === 0 ? 0 : count === 1 ? 1 : 2;
      slots.push({ fromMin: m, toMin: slotEnd, level });
    }

    const merged = [];
    slots.forEach((slot) => {
      const last = merged[merged.length - 1];
      if (last && last.level === slot.level) {
        last.toMin = slot.toMin;
      } else {
        merged.push({ ...slot });
      }
    });

    return merged.map((seg) => ({
      ...seg,
      from: fromShopMin(seg.fromMin),
      to: fromShopMin(seg.toMin),
      pct: ((seg.toMin - seg.fromMin) / totalSpan) * 100
    }));
  }

  function renderCoveragePanel() {
    if (!coveragePanel) return;
    const { openTime, closeTime, openMin, closeMin } = getShopBounds();
    const midTime = fromShopMin(Math.round((openMin + closeMin) / 2 / TIME_STEP_MIN) * TIME_STEP_MIN);

    const rowsHtml = DAYS.map((day) => {
      const segments = computeInsuredCoverage(day.id);

      const barHtml = segments.map((seg) => {
        const label = seg.pct >= 14 ? (seg.level === 2 ? '2+' : String(seg.level)) : '';
        return `<div class="cov-seg cov-seg-${seg.level}" style="width:${seg.pct.toFixed(2)}%">${label}</div>`;
      }).join('');

      const pillsHtml = segments
        .filter((seg) => seg.level < 2)
        .map((seg) => {
          const txt = seg.level === 0
            ? `${seg.from}–${seg.to}: Κενό (0)`
            : `${seg.from}–${seg.to}: 1 ναυτ.`;
          return `<span class="cov-pill cov-pill-${seg.level}">${txt}</span>`;
        }).join('');

      return `
        <div class="coverage-row">
          <div class="coverage-day">${day.short}</div>
          <div class="coverage-track-wrap">
            <div class="coverage-bar">${barHtml}</div>
            ${pillsHtml ? `<div class="coverage-pills">${pillsHtml}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');

    coveragePanel.innerHTML = `
      <div class="coverage-header">
        <div>
          <h3>Κάλυψη Ναυτολογημένων (Bar + Service)</h3>
          <p class="muted">Έλεγχος αν υπάρχουν 1–2 ναυτολογημένοι στο καράβι ανά ώρα (${openTime}–${closeTime})</p>
        </div>
        <div class="coverage-legend">
          <span class="legend-item"><span class="dot dot-0"></span> 0 (Κενό)</span>
          <span class="legend-item"><span class="dot dot-1"></span> 1 ναυτ.</span>
          <span class="legend-item"><span class="dot dot-2"></span> 2+ ναυτ.</span>
        </div>
      </div>
      <div class="coverage-axis">
        <div></div>
        <div class="coverage-axis-labels">
          <span>${openTime}</span>
          <span>${midTime}</span>
          <span>${closeTime}</span>
        </div>
      </div>
      <div class="coverage-rows">${rowsHtml}</div>
    `;
  }

  // Shift Assignment Modal
  function openShiftModal(empId, dayId) {
    const emp = appData.employees.find((e) => e.id === empId);
    const day = DAYS.find((d) => d.id === dayId);
    if (!emp || !day) return;

    const mgrWeekDates = getMgrWeekDates();
    modalTarget = { empId, dayId };
    const existing = getMgrSchedule()[empId]?.[dayId];
    const av = getEffectiveAvailability(emp, dayId, mgrWeekDates);
    const avInfo = formatAvailability(av);

    modalTitle.textContent = `${emp.name} — ${day.label} (${formatShortDM(mgrWeekDates[dayId])})`;
    modalSubtitle.textContent = emp.role === 'ypodoxi'
      ? roleLabel(emp.role)
      : `${roleLabel(emp.role)} • ${emp.insured ? 'Ναυτολογημένος' : 'Μη ναυτολογημένος'}`;

    modalAvailBanner.className = `availability-banner avail-tag ${avInfo.cls}`;
    modalAvailBanner.textContent = av?.longTermLocked
      ? `Μακροχρόνια απουσία${av.longTermNote ? `: ${av.longTermNote}` : ''}`
      : `Δήλωση υπαλλήλου: ${avInfo.text}`;

    let initialFrom;
    let initialTo;
    if (existing) {
      initialFrom = clampStartTime(existing.from);
      initialTo = clampEndTime(existing.to, initialFrom);
      shiftUncertainInput.checked = Boolean(existing.uncertain);
      modalRemoveBtn.hidden = false;
    } else {
      const firstWin = avInfo.windows[0];
      const { openMin, closeMin } = getShopBounds();
      const defaultFrom = fromShopMin(Math.round((openMin + closeMin) / 2 / TIME_STEP_MIN) * TIME_STEP_MIN);
      initialFrom = clampStartTime(firstWin ? firstWin.from : defaultFrom);
      initialTo = clampEndTime(firstWin ? firstWin.to : getShopBounds().closeTime, initialFrom);
      shiftUncertainInput.checked = false;
      modalRemoveBtn.hidden = true;
    }

    modalTimeCtrl = wireDualTimePair(
      shiftFromH,
      shiftFromM,
      shiftToH,
      shiftToM,
      initialFrom,
      initialTo
    );

    shiftModal.hidden = false;
  }

  function closeShiftModal() {
    shiftModal.hidden = true;
    modalTarget = null;
  }

  document.getElementById('modal-close-btn').addEventListener('click', closeShiftModal);
  document.getElementById('modal-cancel-btn').addEventListener('click', closeShiftModal);
  shiftModal.addEventListener('click', (e) => {
    if (e.target === shiftModal) closeShiftModal();
  });

  shiftModalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!modalTarget) return;
    const { empId, dayId } = modalTarget;
    const mgrSched = getEditableWeekSchedule(getMgrWeekStart());
    if (!mgrSched[empId]) mgrSched[empId] = {};
    const { from, to } = modalTimeCtrl.get();
    mgrSched[empId][dayId] = {
      from,
      to,
      uncertain: shiftUncertainInput.checked
    };
    saveData(appData);
    closeShiftModal();
    renderManagerView();
    showToast('Η βάρδια αποθηκεύτηκε');
  });

  modalRemoveBtn.addEventListener('click', () => {
    if (!modalTarget) return;
    const { empId, dayId } = modalTarget;
    const mgrSched = getEditableWeekSchedule(getMgrWeekStart());
    if (mgrSched[empId]) {
      delete mgrSched[empId][dayId];
      if (Object.keys(mgrSched[empId]).length === 0) {
        delete mgrSched[empId];
      }
    }
    saveData(appData);
    closeShiftModal();
    renderManagerView();
    showToast('Η βάρδια αφαιρέθηκε');
  });

  // Event (Party / Privé) Modal
  function setEventTypeUI(type) {
    eventModalType = type;
    eventModalForm.querySelectorAll('[data-event-type]').forEach((btn) => {
      btn.classList.toggle('active-event', btn.getAttribute('data-event-type') === type);
    });
    eventPplGroup.hidden = type !== 'prive';
  }

  eventModalForm.querySelectorAll('[data-event-type]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setEventTypeUI(btn.getAttribute('data-event-type'));
    });
  });

  function renderEventExistingList() {
    if (!eventModalDayId) return;
    const list = getDayEvents(eventModalDayId);
    eventExistingList.innerHTML = '';
    if (list.length === 0) {
      eventExistingList.hidden = true;
      return;
    }
    eventExistingList.hidden = false;

    list.forEach((ev, idx) => {
      const evId = ev.id || `ev_${eventModalDayId}_${idx}`;
      const item = document.createElement('div');
      item.className = `event-existing-item${eventEditingId === evId ? ' editing' : ''}`;
      item.innerHTML = `
        <button type="button" class="event-existing-btn">${escapeHtml(formatEventSummary(ev))} (${ev.from}–${ev.to})</button>
        <button type="button" class="btn btn-danger-ghost btn-sm" aria-label="Διαγραφή">×</button>
      `;

      item.querySelector('.event-existing-btn').addEventListener('click', () => {
        openEventModal(eventModalDayId, evId);
      });

      item.querySelector('.btn-danger-ghost').addEventListener('click', (e) => {
        e.stopPropagation();
        const wStart = getMgrWeekStart();
        const wEv = getWeekEvents(wStart);
        const updated = getDayEvents(eventModalDayId, wStart).filter((x) => x.id !== evId);
        if (updated.length > 0) wEv[eventModalDayId] = updated;
        else delete wEv[eventModalDayId];
        saveData(appData);
        if (eventEditingId === evId) {
          openEventModal(eventModalDayId, null);
        } else {
          renderEventExistingList();
        }
        renderManagerView();
        showToast('Το event αφαιρέθηκε');
      });

      eventExistingList.appendChild(item);
    });
  }

  function openEventModal(dayId, editId = null) {
    const day = DAYS.find((d) => d.id === dayId);
    if (!day) return;
    const mgrWeekDates = getMgrWeekDates();
    const mgrWeekStart = mgrWeekDates.mon;
    eventModalDayId = dayId;
    eventModalTitle.textContent = `Events — ${day.label} (${formatShortDM(mgrWeekDates[dayId])})`;

    const list = getDayEvents(dayId, mgrWeekStart);
    list.forEach((ev, i) => { if (!ev.id) ev.id = `ev_${dayId}_${i}`; });
    const wEv = getWeekEvents(mgrWeekStart);
    if (list.length > 0) wEv[dayId] = list;

    const existing = editId ? list.find((e) => e.id === editId) : null;
    eventEditingId = existing ? existing.id : null;

    const { openMin, closeMin } = getShopBounds();
    const defaultFrom = fromShopMin(Math.round((openMin + (closeMin - openMin) * 0.55) / TIME_STEP_MIN) * TIME_STEP_MIN);
    const defaultTo = fromShopMin(Math.min(closeMin, toShopMin(defaultFrom) + 120));

    if (existing) {
      setEventTypeUI(existing.type || 'prive');
      eventTitleInput.value = existing.title || '';
      eventPplInput.value = existing.ppl || '';
      eventModalRemoveBtn.hidden = false;
      eventTimeCtrl = wireDualTimePair(eventFromH, eventFromM, eventToH, eventToM, existing.from, existing.to);
    } else {
      setEventTypeUI('prive');
      eventTitleInput.value = '';
      eventPplInput.value = '';
      eventModalRemoveBtn.hidden = true;
      eventTimeCtrl = wireDualTimePair(eventFromH, eventFromM, eventToH, eventToM, defaultFrom, defaultTo);
    }

    renderEventExistingList();
    eventModal.hidden = false;
  }

  function closeEventModal() {
    eventModal.hidden = true;
    eventModalDayId = null;
    eventEditingId = null;
  }

  document.getElementById('event-modal-close-btn').addEventListener('click', closeEventModal);
  document.getElementById('event-modal-cancel-btn').addEventListener('click', closeEventModal);
  eventModal.addEventListener('click', (e) => {
    if (e.target === eventModal) closeEventModal();
  });

  eventModalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!eventModalDayId) return;
    const wStart = getMgrWeekStart();
    const wEv = getWeekEvents(wStart);
    const { from, to } = eventTimeCtrl.get();
    const list = getDayEvents(eventModalDayId, wStart);

    const entry = {
      id: eventEditingId || `ev_${Date.now()}`,
      type: eventModalType,
      from,
      to,
      title: eventTitleInput.value.trim(),
      ppl: eventModalType === 'prive' ? eventPplInput.value.trim() : ''
    };

    const nextList = eventEditingId
      ? list.map((x) => (x.id === eventEditingId ? entry : x))
      : [...list, entry];

    wEv[eventModalDayId] = nextList.sort((a, b) => toShopMin(a.from) - toShopMin(b.from));
    saveData(appData);
    closeEventModal();
    renderManagerView();
    showToast('Το event αποθηκεύτηκε!');
  });

  eventModalRemoveBtn.addEventListener('click', () => {
    if (!eventModalDayId || !eventEditingId) return;
    const wStart = getMgrWeekStart();
    const wEv = getWeekEvents(wStart);
    const updated = getDayEvents(eventModalDayId, wStart).filter((x) => x.id !== eventEditingId);
    if (updated.length > 0) wEv[eventModalDayId] = updated;
    else delete wEv[eventModalDayId];
    saveData(appData);
    closeEventModal();
    renderManagerView();
    showToast('Το event αφαιρέθηκε');
  });

  if (publishScheduleBtn) {
    publishScheduleBtn.addEventListener('click', () => {
      const mgrWeekDates = getMgrWeekDates();
      const weekStart = mgrWeekDates.mon;
      const entry = {
        weekStart,
        publishedAt: new Date().toISOString(),
        schedule: JSON.parse(JSON.stringify(getEditableWeekSchedule(weekStart))),
        events: JSON.parse(JSON.stringify(getWeekEvents(weekStart)))
      };
      if (!appData.publishedSchedules) appData.publishedSchedules = {};
      appData.publishedSchedules[weekStart] = entry;
      saveData(appData);
      syncPublishedWeekToCloud(weekStart, entry);
      renderMgrWeekBar();
      showToast(`Δημοσιεύτηκε το πρόγραμμα (${formatWeekSpanLabel(mgrWeekDates)})!`);
    });
  }

  // Long-term delete & add cloud sync hooks
  function wireCloudHelpers() {
    // Cloud sync functions are defined below and attached cleanly
  }
  function formatScheduleText() {
    const filteredEmps = appData.employees.filter(
      (e) => mgrRoleFilter === 'all' || e.role === mgrRoleFilter
    );
    const mgrWeekDates = getMgrWeekDates();
    const mgrWeekStart = mgrWeekDates.mon;
    const mgrSched = getMgrSchedule();

    const dayBlocks = DAYS.map((day) => {
      const dayUpper = toGreekUpper(day.label);
      const evList = getDayEvents(day.id, mgrWeekStart);
      const evLabel = evList.length > 0
        ? evList.map((ev) => `${formatEventSummary(ev)} ${ev.from} - ${ev.to}`).join(' , ')
        : '';

      const byStartTime = new Map();

      filteredEmps.forEach((emp) => {
        const shift = mgrSched[emp.id]?.[day.id];
        if (!shift) return;
        if (!byStartTime.has(shift.from)) byStartTime.set(shift.from, []);
        byStartTime.get(shift.from).push({ name: emp.name, shift });
      });

      const sortedTimes = Array.from(byStartTime.keys()).sort(
        (a, b) => toShopMin(a) - toShopMin(b)
      );

      if (sortedTimes.length === 0) {
        return evLabel ? `${dayUpper} (${evLabel}) : Ρεπό.` : `${dayUpper} : Ρεπό.`;
      }

      const lines = sortedTimes.map((startTime, idx) => {
        const { closeTime } = getShopBounds();
        const people = byStartTime.get(startTime).map(({ name, shift }) => {
          if (shift.to !== closeTime || shift.uncertain) {
            return `${name} (κλείνει ${shift.to}${shift.uncertain ? '?' : ''})`;
          }
          return name;
        });
        const prefix = (idx === 0 && !evLabel) ? `${dayUpper} ${startTime}` : `${startTime}`;
        return `${prefix} : ${people.join(' , ')}.`;
      });

      if (evLabel) {
        return `${dayUpper} (${evLabel})\n${lines.join('\n')}`;
      }
      return lines.join('\n');
    });

    return `Πρόγραμμα εβδομάδας (${formatWeekSpanLabel(mgrWeekDates)}) 🏄🏽\n\n${dayBlocks.join('\n\n')}`;
  }

  document.getElementById('copy-schedule-btn').addEventListener('click', async () => {
    const text = formatScheduleText();
    try {
      await navigator.clipboard.writeText(text);
      showToast('Το πρόγραμμα αντιγράφηκε!');
    } catch (e) {
      showToast('Δεν ήταν δυνατή η αντιγραφή');
    }
  });

  function drawRoundedRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function exportScheduleAsImage() {
    const rolesToShow = mgrRoleFilter === 'all'
      ? ROLES
      : ROLES.filter((r) => r.id === mgrRoleFilter);
    const mgrWeekDates = getMgrWeekDates();
    const mgrWeekStart = mgrWeekDates.mon;
    const mgrSched = getMgrSchedule();
    const weekFullLabel = formatWeekSpanLabel(mgrWeekDates, false, true);

    const padX = 28;
    const padY = 26;
    const nameColW = 165;
    const dayColW = 156;
    const tableW = nameColW + DAYS.length * dayColW;
    const canvasW = tableW + padX * 2;

    const titleH = 48;
    const headerH = 50;
    const groupH = 34;
    const rowH = 48;

    const dayEventsMap = {};
    let maxEventsInDay = 0;
    DAYS.forEach((d) => {
      const list = getDayEvents(d.id, mgrWeekStart);
      dayEventsMap[d.id] = list;
      if (list.length > maxEventsInDay) maxEventsInDay = list.length;
    });
    const eventsRowH = 44;

    let totalRowsH = titleH + headerH + maxEventsInDay * eventsRowH;
    rolesToShow.forEach((role) => {
      const emps = appData.employees.filter((e) => e.role === role.id);
      totalRowsH += groupH + emps.length * rowH;
    });
    const canvasH = totalRowsH + padY * 2;

    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = canvasW * scale;
    canvas.height = canvasH * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // Background
    ctx.fillStyle = '#0d0907';
    ctx.fillRect(0, 0, canvasW, canvasH);

    // Header Title + Week Dates
    ctx.fillStyle = '#f29c1f';
    ctx.font = '700 21px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('ΕΒΔΟΜΑΔΙΑΙΟ ΠΡΟΓΡΑΜΜΑ', padX, padY + 18);

    ctx.fillStyle = '#faf6e8';
    ctx.font = '700 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`KLIO SCHEDULE • ${weekFullLabel}`, padX + tableW, padY + 18);

    let y = padY + titleH;

    // Table Header
    ctx.fillStyle = '#231812';
    ctx.fillRect(padX, y, tableW, headerH);
    ctx.strokeStyle = 'rgba(242, 156, 31, 0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(padX, y, tableW, headerH);

    ctx.fillStyle = '#faf6e8';
    ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Υπάλληλος', padX + 14, y + headerH / 2);

    ctx.textAlign = 'center';
    DAYS.forEach((d, idx) => {
      const cx = padX + nameColW + idx * dayColW + dayColW / 2;
      ctx.fillStyle = '#faf6e8';
      ctx.font = '700 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(d.label, cx, y + 18);
      ctx.fillStyle = '#aa9888';
      ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillText(formatShortDM(mgrWeekDates[d.id]), cx, y + 35);
    });
    y += headerH;

    // Events Rows inside table (sorted chronologically per day, earliest on top)
    for (let r = 0; r < maxEventsInDay; r++) {
      ctx.fillStyle = '#18141f';
      ctx.fillRect(padX, y, tableW, eventsRowH);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.25)';
      ctx.beginPath();
      ctx.moveTo(padX, y + eventsRowH);
      ctx.lineTo(padX + tableW, y + eventsRowH);
      ctx.stroke();

      if (r === 0) {
        ctx.fillStyle = '#c084fc';
        ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('EVENTS', padX + 14, y + eventsRowH / 2);
      }

      DAYS.forEach((day, dIdx) => {
        const cellX = padX + nameColW + dIdx * dayColW;
        const ev = dayEventsMap[day.id][r];
        if (!ev) return;

        drawRoundedRect(ctx, cellX + 8, y + 6, dayColW - 16, eventsRowH - 12, 7);
        ctx.fillStyle = 'rgba(168, 85, 247, 0.22)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.45)';
        ctx.stroke();

        ctx.fillStyle = '#f3e8ff';
        ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(formatEventSummary(ev), cellX + dayColW / 2, y + 16, dayColW - 22);

        ctx.fillStyle = '#d8b4fe';
        ctx.font = '600 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.fillText(`${ev.from}–${ev.to}`, cellX + dayColW / 2, y + 30, dayColW - 22);
      });

      y += eventsRowH;
    }

    // Groups & Employee Rows
    rolesToShow.forEach((role) => {
      const emps = appData.employees.filter((e) => e.role === role.id);

      // Group Row (uppercase without Greek accents)
      ctx.fillStyle = '#251a13';
      ctx.fillRect(padX, y, tableW, groupH);
      ctx.fillStyle = '#ffae38';
      ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(toGreekUpper(role.label), padX + 14, y + groupH / 2);
      y += groupH;

      emps.forEach((emp, rIdx) => {
        ctx.fillStyle = rIdx % 2 === 0 ? '#140e0b' : '#18110d';
        ctx.fillRect(padX, y, tableW, rowH);

        // Row bottom border
        ctx.strokeStyle = 'rgba(245, 239, 202, 0.06)';
        ctx.beginPath();
        ctx.moveTo(padX, y + rowH);
        ctx.lineTo(padX + tableW, y + rowH);
        ctx.stroke();

        // Name only (centered vertically, no insured status)
        ctx.fillStyle = '#faf6e8';
        ctx.font = '700 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(emp.name, padX + 14, y + rowH / 2);

        // Day cells
        DAYS.forEach((day, dIdx) => {
          const cellX = padX + nameColW + dIdx * dayColW;
          const shift = mgrSched[emp.id]?.[day.id];

          ctx.strokeStyle = 'rgba(255,255,255,0.04)';
          ctx.beginPath();
          ctx.moveTo(cellX, y);
          ctx.lineTo(cellX, y + rowH);
          ctx.stroke();

          if (shift) {
            drawRoundedRect(ctx, cellX + 9, y + 8, dayColW - 18, rowH - 16, 8);
            ctx.fillStyle = '#f29c1f';
            ctx.fill();

            ctx.fillStyle = '#120b07';
            ctx.font = '700 12.5px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(formatShiftLabel(shift, ' - '), cellX + dayColW / 2, y + rowH / 2);
          } else {
            ctx.fillStyle = '#52525e';
            ctx.font = '500 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('Ρεπό', cellX + dayColW / 2, y + rowH / 2);
          }
        });

        y += rowH;
      });
    });

    canvas.toBlob((blob) => {
      if (!blob) {
        showToast('Σφάλμα δημιουργίας εικόνας');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'programma-evdomadas.png';
      a.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none;';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      showToast('Η εικόνα του προγράμματος κατέβηκε!');
    }, 'image/png');
  }

  document.getElementById('download-image-btn').addEventListener('click', exportScheduleAsImage);

  document.getElementById('random-fill-btn').addEventListener('click', () => {
    const { openMin, closeMin, openTime, closeTime } = getShopBounds();
    const span = closeMin - openMin;
    const mid1 = fromShopMin(Math.round((openMin + span * 0.5) / TIME_STEP_MIN) * TIME_STEP_MIN);
    const mid2 = fromShopMin(Math.round((openMin + span * 0.25) / TIME_STEP_MIN) * TIME_STEP_MIN);
    const mid3 = fromShopMin(Math.round((openMin + span * 0.75) / TIME_STEP_MIN) * TIME_STEP_MIN);
    const newSchedule = {};
    const allDayShifts = [
      { from: openTime, to: mid1 },
      { from: mid2, to: mid3 },
      { from: mid1, to: closeTime },
      { from: openTime, to: closeTime }
    ];

    const mgrWeekDates = getMgrWeekDates();
    const mgrWeekStart = mgrWeekDates.mon;

    appData.employees.forEach((emp) => {
      const availDays = DAYS.filter((d) => computeAvailableWindows(getEffectiveAvailability(emp, d.id, mgrWeekDates)).length > 0);
      // Shuffle available days
      for (let i = availDays.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [availDays[i], availDays[j]] = [availDays[j], availDays[i]];
      }

      const targetCount = Math.min(emp.desiredShifts, availDays.length);
      if (targetCount > 0) newSchedule[emp.id] = {};

      for (let i = 0; i < targetCount; i++) {
        const day = availDays[i];
        const windows = computeAvailableWindows(getEffectiveAvailability(emp, day.id, mgrWeekDates));
        const win = windows[Math.floor(Math.random() * windows.length)];
        if (win.allDay) {
          const pick = allDayShifts[Math.floor(Math.random() * allDayShifts.length)];
          newSchedule[emp.id][day.id] = { ...pick };
        } else {
          newSchedule[emp.id][day.id] = { from: win.from, to: win.to };
        }
      }
    });

    if (!appData.schedules) appData.schedules = {};
    if (!appData.touchedWeeks) appData.touchedWeeks = {};
    appData.schedules[mgrWeekStart] = newSchedule;
    appData.touchedWeeks[mgrWeekStart] = true;
    saveData(appData);
    renderManagerView();
    showToast(`Το πρόγραμμα (${formatWeekSpanLabel(mgrWeekDates)}) γέμισε τυχαία!`);
  });

  document.getElementById('random-avail-btn').addEventListener('click', () => {
    const today = getTodayISO();
    const weekDates = getCurrentWeekDates();
    const dayIds = DAYS.map((d) => d.id);
    const sampleNotes = ['Ταξίδι', 'Εξεταστική', 'Προσωπική υποχρέωση', 'Οικογενειακό τραπέζι', 'Ρεπό εξωτερικό'];

    if (appData.employees.length > 0) {
      const shuffledEmps = [...appData.employees];
      for (let i = shuffledEmps.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffledEmps[i], shuffledEmps[j]] = [shuffledEmps[j], shuffledEmps[i]];
      }

      const randomDayId = dayIds[Math.floor(Math.random() * dayIds.length)];
      const curWeekDayIso = weekDates[randomDayId] >= today ? weekDates[randomDayId] : today;
      const futureOffset1 = 7 + Math.floor(Math.random() * 8);
      const futureOffset2 = 15 + Math.floor(Math.random() * 12);

      const newLt = [
        {
          id: `lt_rand_1_${Date.now()}`,
          empId: shuffledEmps[0].id,
          fromDate: curWeekDayIso,
          toDate: curWeekDayIso,
          note: sampleNotes[Math.floor(Math.random() * sampleNotes.length)]
        }
      ];
      if (shuffledEmps[1]) {
        newLt.push({
          id: `lt_rand_2_${Date.now()}`,
          empId: shuffledEmps[1].id,
          fromDate: addDaysISO(today, futureOffset1),
          toDate: addDaysISO(today, futureOffset1 + Math.floor(Math.random() * 3)),
          note: sampleNotes[Math.floor(Math.random() * sampleNotes.length)]
        });
      }
      if (shuffledEmps[2]) {
        newLt.push({
          id: `lt_rand_3_${Date.now()}`,
          empId: shuffledEmps[2].id,
          fromDate: addDaysISO(today, futureOffset2),
          toDate: addDaysISO(today, futureOffset2 + Math.floor(Math.random() * 2)),
          note: sampleNotes[Math.floor(Math.random() * sampleNotes.length)]
        });
      }
      appData.longTermRequests = newLt;
    }

    appData.employees.forEach((emp, idx) => {
      emp.availability = randomWeek(idx + Math.floor(Math.random() * 15));
    });

    saveData(appData);
    syncAllEmployeesToCloud(appData.employees);
    syncAllLongTermToCloud(appData.longTermRequests);
    renderManagerView();
    showToast('Δημιουργήθηκαν τυχαίες διαθεσιμότητες!');
  });

  const confirmModal = document.getElementById('confirm-modal');
  const confirmModalSubtitle = document.getElementById('confirm-modal-subtitle');
  const confirmModalMessage = document.getElementById('confirm-modal-message');
  const confirmModalOkBtn = document.getElementById('confirm-modal-ok-btn');
  let pendingConfirmAction = null;

  function closeConfirmModal() {
    if (confirmModal) confirmModal.hidden = true;
    pendingConfirmAction = null;
  }

  if (confirmModal) {
    document.getElementById('confirm-modal-close-btn').addEventListener('click', closeConfirmModal);
    document.getElementById('confirm-modal-cancel-btn').addEventListener('click', closeConfirmModal);
    confirmModal.addEventListener('click', (e) => {
      if (e.target === confirmModal) closeConfirmModal();
    });
    confirmModalOkBtn.addEventListener('click', () => {
      const fn = pendingConfirmAction;
      closeConfirmModal();
      if (typeof fn === 'function') fn();
    });
  }

  document.getElementById('reset-demo-btn').addEventListener('click', () => {
    const nextWeekDates = getWeekDatesForOffset(1);
    const nextSpan = formatWeekSpanLabel(nextWeekDates);
    if (confirmModal) {
      confirmModalSubtitle.textContent = `Επόμενη εβδομάδα (${nextSpan})`;
      confirmModalMessage.textContent = `Θέλεις σίγουρα να καθαρίσεις όλες τις βάρδιες και τα events για την επόμενη εβδομάδα (${nextSpan});`;
      pendingConfirmAction = () => {
        const nextWeekStart = nextWeekDates.mon;
        if (!appData.schedules) appData.schedules = {};
        if (!appData.eventsByWeek) appData.eventsByWeek = {};
        if (!appData.touchedWeeks) appData.touchedWeeks = {};
        appData.schedules[nextWeekStart] = {};
        appData.eventsByWeek[nextWeekStart] = {};
        appData.touchedWeeks[nextWeekStart] = true;
        saveData(appData);
        renderManagerView();
        showToast(`Το πρόγραμμα της επόμενης εβδομάδας (${nextSpan}) καθαρίστηκε`);
      };
      confirmModal.hidden = false;
    }
  });

  const clearAllBtn = document.getElementById('clear-all-btn');
  if (clearAllBtn) {
    clearAllBtn.addEventListener('click', () => {
      if (!confirmModal) return;
      confirmModalSubtitle.textContent = 'Πλήρης καθαρισμός';
      confirmModalMessage.textContent = 'Θέλεις σίγουρα να καθαρίσεις ΟΛΕΣ τις διαθεσιμότητες, τις μακροχρόνιες απουσίες, τα events και τα προγράμματα (τωρινής & επόμενης εβδομάδας);';
      pendingConfirmAction = () => {
        const { openTime, closeTime } = getShopBounds();
        appData.employees.forEach((emp) => {
          const cleanWeek = {};
          DAYS.forEach((d) => {
            cleanWeek[d.id] = { mode: 'available_all', from: openTime, to: closeTime };
          });
          emp.availability = cleanWeek;
        });
        appData.longTermRequests = [];
        appData.schedules = {};
        appData.eventsByWeek = {};
        appData.touchedWeeks = {};
        appData.publishedSchedules = {};
        saveData(appData);
        syncAllEmployeesToCloud(appData.employees);
        syncAllLongTermToCloud([]);
        syncStateToCloud('publishedSchedules', { weeks: {} });
        renderManagerView();
        showToast('Όλες οι διαθεσιμότητες και τα προγράμματα καθαρίστηκαν!');
      };
      confirmModal.hidden = false;
    });
  }

  // Firebase Firestore Real-Time Sync Layer
  function syncEmployeeToCloud(emp) {
    if (!db || !firebaseReady) return;
    db.collection('employees').doc(emp.id).set(emp, { merge: true }).catch(() => {});
  }

  function syncAllEmployeesToCloud(list) {
    if (!db || !firebaseReady) return;
    const batch = db.batch();
    list.forEach((emp, idx) => {
      batch.set(db.collection('employees').doc(emp.id), { ...emp, order: typeof emp.order === 'number' ? emp.order : idx }, { merge: true });
    });
    batch.commit().catch(() => {});
  }

  function deleteEmployeeFromCloud(empId) {
    if (!db || !firebaseReady) return;
    db.collection('employees').doc(empId).delete().catch(() => {});
  }

  function syncLongTermToCloud(req) {
    if (!db || !firebaseReady) return;
    db.collection('longTermRequests').doc(req.id).set(req, { merge: true }).catch(() => {});
  }

  function deleteLongTermFromCloud(reqId) {
    if (!db || !firebaseReady) return;
    db.collection('longTermRequests').doc(reqId).delete().catch(() => {});
  }

  function syncAllLongTermToCloud(list) {
    if (!db || !firebaseReady) return;
    db.collection('longTermRequests').get().then((snap) => {
      const batch = db.batch();
      snap.forEach((doc) => batch.delete(doc.ref));
      list.forEach((req) => {
        batch.set(db.collection('longTermRequests').doc(req.id), req);
      });
      return batch.commit();
    }).catch(() => {});
  }

  function syncStateToCloud(docName, payload) {
    if (!db || !firebaseReady) return;
    db.collection('appState').doc(docName).set(payload).catch(() => {});
  }

  function syncPublishedWeekToCloud(weekStart, entry) {
    if (!db || !firebaseReady) return;
    db.collection('appState').doc('publishedSchedules').set({
      weeks: { [weekStart]: entry }
    }, { merge: true }).catch(() => {});
  }

  function refreshActiveUIFromCloud() {
    saveData(appData);
    renderLoginEmployeeOptions();
    if (currentUserId === 'MANAGER') {
      const editingStaff = document.activeElement && document.activeElement.closest('#mgr-staff-panel, #settings-form');
      if (!editingStaff) {
        renderManagerView();
      } else {
        updateRoleFilterCounts();
      }
    } else if (currentUserId) {
      const me = appData.employees.find((e) => e.id === currentUserId);
      if (me) {
        renderEmpLongTermSection(me.id);
        updateEmpTabState(me);
      } else {
        logout();
      }
    } else if (getSavedSession()) {
      restoreSession();
    }
  }

  function initFirebaseSync() {
    if (!isFirebaseConfigured()) return;
    try {
      if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      db = firebase.firestore();
      firebaseReady = true;

      // Seed cloud database on first launch if empty
      db.collection('employees').limit(1).get().then((snap) => {
        if (snap.empty) {
          const batch = db.batch();
          appData.employees.forEach((emp, idx) => {
            const payload = { ...emp, order: typeof emp.order === 'number' ? emp.order : idx };
            batch.set(db.collection('employees').doc(emp.id), payload);
          });
          appData.longTermRequests.forEach((req) => {
            batch.set(db.collection('longTermRequests').doc(req.id), req);
          });
          batch.set(db.collection('appState').doc('settings'), {
            ...appData.settings,
            eventsWeekStart: appData.eventsWeekStart
          });
          batch.set(db.collection('appState').doc('publishedSchedules'), {
            weeks: appData.publishedSchedules || {}
          });
          return batch.commit();
        }
      }).catch(() => {});

      db.collection('employees').onSnapshot((snap) => {
        if (snap.empty) return;
        const list = [];
        snap.forEach((doc) => list.push(doc.data()));
        list.sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name, 'el'));
        appData.employees = list;
        refreshActiveUIFromCloud();
      }, () => {});

      db.collection('longTermRequests').onSnapshot((snap) => {
        const list = [];
        snap.forEach((doc) => list.push(doc.data()));
        appData.longTermRequests = list;
        refreshActiveUIFromCloud();
      }, () => {});

      db.collection('appState').doc('settings').onSnapshot((doc) => {
        if (!doc.exists) return;
        const d = doc.data();
        if (d) {
          appData.settings = {
            openTime: d.openTime || DEFAULT_SETTINGS.openTime,
            closeTime: d.closeTime || DEFAULT_SETTINGS.closeTime
          };
          if (d.eventsWeekStart) appData.eventsWeekStart = d.eventsWeekStart;
          refreshActiveUIFromCloud();
        }
      }, () => {});

      db.collection('appState').doc('publishedSchedules').onSnapshot((doc) => {
        if (!doc.exists) return;
        const d = doc.data();
        if (d && d.weeks && typeof d.weeks === 'object') {
          appData.publishedSchedules = d.weeks;
          refreshActiveUIFromCloud();
        }
      }, () => {});
    } catch (e) {}
  }

  restoreSession();
  initFirebaseSync();

  // Service Worker Registration (auto-check for latest version)
  if ('serviceWorker' in navigator) {
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      window.location.reload();
    });

    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          reg.update().catch(() => {});
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
              reg.update().catch(() => {});
            }
          });
        })
        .catch(() => {});
    });
  }
})();
