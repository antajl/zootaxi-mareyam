import { BUSY_DATES } from './busy-dates.js';
import { PROFI_REVIEWS, AVITO_REVIEWS } from './reviews-data.js';
import { CONTACTS, formatRub, calcDistanceCost, syncReviewCounts } from './js/config.js';
import { initGalleryReel, initReviewsCarousel } from './js/carousels.js';
import { initSnapScroll } from './js/snap-scroll.js';

(() => {
  syncReviewCounts(PROFI_REVIEWS.length, PROFI_REVIEWS.length + AVITO_REVIEWS.length);

  // Занятые дни берутся из busy-dates.js (в dev-режиме редактируются прямо в #calendar)
  const BUSY_DATE_SET = new Set(BUSY_DATES);

  // --- Navigation state (нужен до initSnapScroll) ---
  const siteHeader = document.querySelector('.site-header');
  const navToggle = document.getElementById('navToggle');
  const siteNav = document.getElementById('siteNav');
  const closeNav = () => {
    siteNav?.classList.remove('is-open');
    navToggle?.setAttribute('aria-expanded', 'false');
  };

  // --- Блок записи: табы «Расчёт / Даты / Заявка» ---
  const orderSection = document.getElementById('order');
  const orderTabsWrap = document.querySelector('.order-tabs');
  const orderTabs = [...document.querySelectorAll('.order-tab')];
  const orderBlocks = [...document.querySelectorAll('.order-block')];

  const syncOrderTabIndicator = (instant = false) => {
    if (!orderTabsWrap) return;
    const active = orderTabs.find((t) => t.classList.contains('is-active'));
    if (!active) return;
    if (instant) orderTabsWrap.classList.add('no-anim');
    const tabL = Math.max(0, active.offsetLeft - 4);
    const tabR = Math.max(0, (orderTabsWrap.clientWidth - 4) - (active.offsetLeft + active.offsetWidth));
    orderTabsWrap.style.setProperty('--tab-l', `${tabL}px`);
    orderTabsWrap.style.setProperty('--tab-r', `${tabR}px`);
    orderTabsWrap.classList.add('has-indicator');
    if (instant) {
      void orderTabsWrap.offsetWidth;
      orderTabsWrap.classList.remove('no-anim');
    }
  };

  const activateOrderTab = (name) => {
    orderTabs.forEach((t) => {
      const on = t.dataset.orderTab === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    orderBlocks.forEach((b) => b.classList.toggle('is-active', b.dataset.orderTab === name));
    syncOrderTabIndicator(false);
  };
  syncOrderTabIndicator(true);
  window.addEventListener('resize', () => syncOrderTabIndicator(true));
  document.fonts?.ready.then(() => syncOrderTabIndicator(true));

  orderTabs.forEach((t) => {
    t.addEventListener('click', () => activateOrderTab(t.dataset.orderTab));
  });
  orderTabsWrap?.addEventListener('keydown', (e) => {
    const idx = orderTabs.indexOf(document.activeElement);
    if (idx === -1) return;
    let next = null;
    if (e.key === 'ArrowRight') next = (idx + 1) % orderTabs.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + orderTabs.length) % orderTabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = orderTabs.length - 1;
    if (next !== null) {
      e.preventDefault();
      orderTabs[next].focus();
      activateOrderTab(orderTabs[next].dataset.orderTab);
    }
  });

  // --- Секционный скролл (wheel + touch) ---
  const { SNAP_SECTIONS, topOf, animateScrollTo, currentSectionIndex } = initSnapScroll({
    siteHeader,
    siteNav,
    closeNav,
    orderSection,
    activateOrderTab,
  });

  const goToOrderPart = (name) => {
    activateOrderTab(name);
    const orderIdx = orderSection ? SNAP_SECTIONS.indexOf(orderSection) : -1;
    if (orderIdx !== -1) animateScrollTo(topOf(orderIdx));
    else orderSection?.scrollIntoView({ behavior: 'smooth' });
  };

  // --- Fare Calculator (база 1200 ₽ + убывающий км-тариф) ---
  const calcForm = document.getElementById('calcForm');
  const distanceKmInput = document.getElementById('distanceKm');
  const distanceKmValue = document.getElementById('distanceKmValue');
  const totalPriceEl = document.getElementById('totalPrice');
  const priceBreakdownEl = document.getElementById('priceBreakdown');
  const applyCalcBtn = document.getElementById('applyCalcBtn');
  const tripNotesEl = document.getElementById('tripNotes');
  const bookingSummaryEl = document.getElementById('bookingSummary');
  const kmPresetBtns = [...document.querySelectorAll('.km-preset-btn')];
  const calcReduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let lastCalcSummaryText = '';
  let lastCalcTotal = 0;
  let displayedCalcTotal = null;
  let priceAnimRaf = null;
  let selectedDateIso = null;
  let availabilityReady = false;

  const setAnimatedPrice = (target) => {
    if (!totalPriceEl) return;
    if (priceAnimRaf) cancelAnimationFrame(priceAnimRaf);
    if (calcReduceMotion.matches || displayedCalcTotal === null || displayedCalcTotal === target) {
      displayedCalcTotal = target;
      totalPriceEl.textContent = `~ ${formatRub(target)}`;
      return;
    }
    const startVal = displayedCalcTotal;
    const diff = target - startVal;
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / 360);
      const eased = 1 - Math.pow(1 - p, 3);
      const current = startVal + diff * eased;
      displayedCalcTotal = current;
      totalPriceEl.textContent = `~ ${formatRub(current)}`;
      if (p < 1) {
        priceAnimRaf = requestAnimationFrame(step);
      } else {
        displayedCalcTotal = target;
        totalPriceEl.textContent = `~ ${formatRub(target)}`;
        priceAnimRaf = null;
      }
    };
    priceAnimRaf = requestAnimationFrame(step);
  };

  function toIsoDate(y, m, d) {
    return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function formatRuDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      weekday: 'long',
    });
  }

  function updateBookingSummary() {
    if (!bookingSummaryEl) return;
    const parts = [];
    if (selectedDateIso) parts.push(`день: ${formatRuDate(selectedDateIso)}`);
    if (lastCalcTotal > 0) parts.push(`цена: ~ ${formatRub(lastCalcTotal)}`);
    if (parts.length) {
      bookingSummaryEl.hidden = false;
      bookingSummaryEl.textContent = `Выбрано на сайте (добавится в заявку автоматически): ${parts.join(', ')}.`;
    } else {
      bookingSummaryEl.hidden = true;
    }
  }

  function updateCalculator() {
    if (!calcForm || !distanceKmInput) return;
    const data = new FormData(calcForm);
    const km = Number(distanceKmInput.value || 0);
    const format = data.get('format') || 'courier';
    const isNight = data.get('night') !== null;
    const isUrgent = data.get('urgent') !== null;

    if (distanceKmValue) distanceKmValue.textContent = `${km} км`;
    const maxKm = Number(distanceKmInput.max || 1000);
    distanceKmInput.style.setProperty('--range-fill', `${maxKm > 0 ? Math.min(100, Math.max(0, (km / maxKm) * 100)) : 0}%`);
    kmPresetBtns.forEach((btn) => btn.classList.toggle('is-active', Number(btn.dataset.km) === km));

    const items = [['Базовая подача машины', 1200]];
    let total = 1200;
    if (km > 0) {
      const { cost, rateLabel } = calcDistanceCost(km);
      total += cost;
      items.push([`Маршрут (${km} км × ${rateLabel})`, cost]);
    }
    if (format === 'roundtrip') {
      const returnPart = Math.max(800, Math.round(calcDistanceCost(km).cost * 0.7));
      total += returnPart;
      items.push(['Обратная дорога (ориентировочно)', returnPart]);
    }
    if (isNight) {
      total += 500;
      items.push(['Ночное время (22:00–07:00)', 500]);
    }
    if (isUrgent) {
      total += 400;
      items.push(['Срочный выезд сегодня', 400]);
    }

    lastCalcTotal = total;
    setAnimatedPrice(total);
    if (applyCalcBtn) {
      applyCalcBtn.textContent = isUrgent ? 'Оставить заявку' : 'Далее — выбрать свободный день';
    }
    if (priceBreakdownEl) {
      priceBreakdownEl.innerHTML = '';
      for (const [label, price] of items) {
        const li = document.createElement('li');
        const left = document.createElement('span');
        const right = document.createElement('span');
        left.textContent = label;
        right.textContent = formatRub(price);
        li.append(left, right);
        priceBreakdownEl.append(li);
      }
    }

    const formatName = format === 'courier'
      ? 'без хозяина (зоокурьер)'
      : format === 'roundtrip' ? 'туда и обратно' : 'с хозяином';
    lastCalcSummaryText = `Предварительный расчёт (${formatName}, ${km} км): ${items.map(([l, p]) => `${l} — ${formatRub(p)}`).join('; ')}. Итого: ~ ${formatRub(total)}.`;
    updateBookingSummary();
    if (availabilityReady) updateAvailabilityStatus();
  }

  kmPresetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!distanceKmInput) return;
      distanceKmInput.value = btn.getAttribute('data-km') || '25';
      updateCalculator();
    });
  });

  if (calcForm) {
    calcForm.addEventListener('input', updateCalculator);
    calcForm.addEventListener('change', updateCalculator);
    updateCalculator();
  }

  applyCalcBtn?.addEventListener('click', () => {
    updateCalculator();
    if (tripNotesEl) {
      const withoutOld = tripNotesEl.value.trim().replace(/Предварительный расчёт[\s\S]*$/m, '').trim();
      tripNotesEl.value = withoutOld ? `${withoutOld}\n\n${lastCalcSummaryText}` : lastCalcSummaryText;
    }
    const urgentChecked = Boolean(calcForm?.querySelector('input[name="urgent"]')?.checked);
    goToOrderPart(urgentChecked ? 'booking' : 'calendar');
  });

  // --- Availability Calendar ---
  const calendarDaysEl = document.getElementById('calendarDays');
  const calendarMonthLabel = document.getElementById('calendarMonthLabel');
  const prevMonthBtn = document.getElementById('prevMonthBtn');
  const nextMonthBtn = document.getElementById('nextMonthBtn');
  const selectedDateTitle = document.getElementById('selectedDateTitle');
  const selectedDateDesc = document.getElementById('selectedDateDesc');
  const goBookingFromCalBtn = document.getElementById('goBookingFromCalBtn');
  const tripDateInput = document.getElementById('tripDate');
  const heroAvailabilityEl = document.getElementById('heroAvailability');
  const heroAvailabilityText = document.getElementById('heroAvailabilityText');
  const summaryNextFreeEl = document.getElementById('summaryNextFree');

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let viewYear = today.getFullYear();
  let viewMonth = today.getMonth();
  let isAdminEditMode = false;
  let nearestFreeDateInfo = null;

  const MONTHS_RU = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
  ];

  function findNearestFreeDate() {
    for (let offset = 0; offset <= 90; offset++) {
      const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
      const iso = toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
      if (!BUSY_DATE_SET.has(iso)) {
        return {
          iso,
          year: d.getFullYear(),
          month: d.getMonth(),
          offset,
          shortLabel: d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }),
        };
      }
    }
    return null;
  }

  function updateAvailabilityStatus() {
    nearestFreeDateInfo = findNearestFreeDate();
    if (heroAvailabilityEl && heroAvailabilityText) {
      if (nearestFreeDateInfo) {
        heroAvailabilityText.textContent = nearestFreeDateInfo.offset === 0
          ? 'Сегодня свободно'
          : nearestFreeDateInfo.offset === 1
            ? 'Ближайшее свободное окно — завтра'
            : `Ближайшее свободное окно — ${nearestFreeDateInfo.shortLabel}`;
        heroAvailabilityEl.hidden = false;
      } else {
        heroAvailabilityEl.hidden = true;
      }
    }
    if (summaryNextFreeEl) {
      const urgentChecked = Boolean(calcForm?.querySelector('input[name="urgent"]')?.checked);
      if (nearestFreeDateInfo && !urgentChecked) {
        summaryNextFreeEl.textContent = nearestFreeDateInfo.offset === 0
          ? 'Свободно уже сегодня'
          : nearestFreeDateInfo.offset === 1
            ? 'Ближайший свободный день — завтра'
            : `Ближайший свободный день — ${nearestFreeDateInfo.shortLabel}`;
        summaryNextFreeEl.hidden = false;
      } else {
        summaryNextFreeEl.hidden = true;
      }
    }
  }

  function selectCalendarDate(iso) {
    selectedDateIso = iso;
    const pretty = formatRuDate(iso);
    if (selectedDateTitle) selectedDateTitle.textContent = `Выбран день: ${pretty}`;
    if (selectedDateDesc) {
      selectedDateDesc.textContent = 'День свободен для предварительной записи. Нажмите кнопку ниже, чтобы подставить дату в заявку.';
    }
    if (goBookingFromCalBtn) goBookingFromCalBtn.disabled = false;
    if (tripDateInput) tripDateInput.value = pretty;
    renderCalendar();
    updateBookingSummary();
  }

  function renderCalendar() {
    if (!calendarDaysEl || !calendarMonthLabel) return;
    calendarMonthLabel.textContent = `${MONTHS_RU[viewMonth]} ${viewYear}`;
    calendarDaysEl.innerHTML = '';

    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    for (let i = 0; i < startOffset; i++) {
      const span = document.createElement('span');
      span.className = 'cal-day cal-day--empty';
      span.setAttribute('aria-hidden', 'true');
      calendarDaysEl.append(span);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = toIsoDate(viewYear, viewMonth, day);
      const isPast = new Date(viewYear, viewMonth, day) < today;
      const isBusy = BUSY_DATE_SET.has(iso);
      const isSelected = selectedDateIso === iso;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = String(day);
      btn.className = 'cal-day';

      if (isPast) {
        btn.classList.add('cal-day--past');
        btn.disabled = true;
      } else if (isAdminEditMode) {
        btn.classList.add(isBusy ? 'cal-day--busy' : 'cal-day--free');
        btn.title = isBusy ? 'Занято — клик чтобы освободить' : 'Свободно — клик чтобы отметить занятым';
        btn.addEventListener('click', () => {
          if (BUSY_DATE_SET.has(iso)) {
            BUSY_DATE_SET.delete(iso);
          } else {
            BUSY_DATE_SET.add(iso);
            if (selectedDateIso === iso) {
              selectedDateIso = null;
              if (tripDateInput) tripDateInput.value = '';
              if (selectedDateTitle) selectedDateTitle.textContent = 'Дата пока не выбрана';
              if (goBookingFromCalBtn) goBookingFromCalBtn.disabled = true;
              updateBookingSummary();
            }
          }
          renderCalendar();
          document.dispatchEvent(new CustomEvent('zootaxi:busy-changed'));
        });
      } else if (isBusy) {
        btn.classList.add('cal-day--busy');
        btn.disabled = true;
        btn.title = 'День занят';
      } else {
        btn.classList.add('cal-day--free');
        if (isSelected) {
          btn.classList.add('cal-day--selected');
          btn.setAttribute('aria-pressed', 'true');
        }
        btn.addEventListener('click', () => selectCalendarDate(iso));
      }
      calendarDaysEl.append(btn);
    }
  }

  prevMonthBtn?.addEventListener('click', () => {
    if (viewYear === today.getFullYear() && viewMonth === today.getMonth()) return;
    viewMonth -= 1;
    if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
    renderCalendar();
  });
  nextMonthBtn?.addEventListener('click', () => {
    viewMonth += 1;
    if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
    renderCalendar();
  });
  goBookingFromCalBtn?.addEventListener('click', () => {
    goToOrderPart('booking');
    document.getElementById('clientName')?.focus({ preventScroll: true });
  });

  renderCalendar();
  availabilityReady = true;
  updateAvailabilityStatus();
  document.addEventListener('zootaxi:busy-changed', updateAvailabilityStatus);

  heroAvailabilityEl?.addEventListener('click', (e) => {
    if (!nearestFreeDateInfo) return;
    e.preventDefault();
    viewYear = nearestFreeDateInfo.year;
    viewMonth = nearestFreeDateInfo.month;
    selectCalendarDate(nearestFreeDateInfo.iso);
    goToOrderPart('calendar');
  });

  if (import.meta.env.DEV) {
    import('./js/calendar-admin.js').then(({ initInlineCalendarAdmin }) => {
      initInlineCalendarAdmin({
        busyDateSet: BUSY_DATE_SET,
        getAdminMode: () => isAdminEditMode,
        setAdminMode: (val) => { isAdminEditMode = val; },
        renderCalendar,
      });
    });
  }

  // --- Hero interactive "козлик" polaroid ---
  const heroGoatWrap = document.getElementById('heroGoatWrap');
  const heroGoatBtn = document.getElementById('heroGoatBtn');
  const heroGoatCard = document.getElementById('heroGoatCard');
  if (heroGoatWrap && heroGoatBtn && heroGoatCard) {
    const setGoatOpen = (open) => {
      heroGoatWrap.classList.toggle('is-open', open);
      heroGoatBtn.setAttribute('aria-expanded', String(open));
      heroGoatCard.setAttribute('aria-hidden', String(!open));
    };
    heroGoatBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setGoatOpen(!heroGoatWrap.classList.contains('is-open'));
    });
    heroGoatWrap.addEventListener('pointerenter', () => heroGoatCard.setAttribute('aria-hidden', 'false'));
    heroGoatWrap.addEventListener('pointerleave', () => {
      if (!heroGoatWrap.classList.contains('is-open')) heroGoatCard.setAttribute('aria-hidden', 'true');
    });
    document.addEventListener('click', (e) => {
      if (heroGoatWrap.classList.contains('is-open') && !heroGoatWrap.contains(e.target)) setGoatOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && heroGoatWrap.classList.contains('is-open')) {
        setGoatOpen(false);
        heroGoatBtn.focus();
      }
    });
  }

  // --- Safety: 3-zone LADA Granta cabin switcher ---
  const equipmentPhotoImg = document.getElementById('equipmentPhotoImg');
  const equipmentPhotoCaption = document.getElementById('equipmentPhotoCaption');
  const equipmentZones = [...document.querySelectorAll('.equipment-zone')];
  if (equipmentPhotoImg && equipmentZones.length) {
    let swapToken = 0;
    let preloadedZones = false;
    const preloadZonePhotos = () => {
      if (preloadedZones) return;
      preloadedZones = true;
      equipmentZones.forEach((btn) => {
        const src = btn.getAttribute('data-zone-src');
        if (src && src !== equipmentPhotoImg.getAttribute('src')) new Image().src = src;
      });
    };
    const safetySection = document.getElementById('safety');
    if (safetySection && 'IntersectionObserver' in window) {
      const zoneIO = new IntersectionObserver((entries) => {
        if (entries.some((en) => en.isIntersecting)) { preloadZonePhotos(); zoneIO.disconnect(); }
      }, { rootMargin: '200px 0px' });
      zoneIO.observe(safetySection);
    }
    const activateZone = (btn) => {
      preloadZonePhotos();
      const nextSrc = btn.getAttribute('data-zone-src');
      const nextAlt = btn.getAttribute('data-zone-alt') || '';
      const nextCap = btn.getAttribute('data-zone-cap') || '';
      equipmentZones.forEach((z) => {
        const on = z === btn;
        z.classList.toggle('is-active', on);
        z.setAttribute('aria-pressed', String(on));
      });
      if (equipmentPhotoCaption) equipmentPhotoCaption.textContent = nextCap;
      if (!nextSrc || equipmentPhotoImg.getAttribute('src') === nextSrc) return;
      const myToken = ++swapToken;
      equipmentPhotoImg.classList.add('is-swapping');
      const loader = new Image();
      loader.onload = () => {
        if (myToken !== swapToken) return;
        equipmentPhotoImg.src = nextSrc;
        equipmentPhotoImg.alt = nextAlt;
        requestAnimationFrame(() => equipmentPhotoImg.classList.remove('is-swapping'));
      };
      loader.onerror = () => {
        if (myToken === swapToken) equipmentPhotoImg.classList.remove('is-swapping');
      };
      loader.src = nextSrc;
    };
    equipmentZones.forEach((btn) => {
      btn.addEventListener('click', () => activateZone(btn));
      btn.addEventListener('focus', () => activateZone(btn));
      btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') activateZone(btn); });
    });
  }

  // --- Mobile accordions (#scenarios & #faq) + #contacts tabs ---
  const mobileMq = window.matchMedia('(max-width: 767.98px)');
  const scenarioItems = [...document.querySelectorAll('.scenario-item')];
  const scenarioToggles = scenarioItems.map((item) => item.querySelector('.scenario-toggle')).filter(Boolean);
  const syncScenariosMode = () => {
    scenarioToggles.forEach((btn) => {
      if (mobileMq.matches) {
        btn.removeAttribute('tabindex');
        btn.setAttribute('aria-expanded', String(btn.closest('.scenario-item').classList.contains('is-open')));
      } else {
        btn.setAttribute('tabindex', '-1');
        btn.setAttribute('aria-expanded', 'true');
      }
    });
  };
  scenarioToggles.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!mobileMq.matches) return;
      const item = btn.closest('.scenario-item');
      const willOpen = !item.classList.contains('is-open');
      scenarioItems.forEach((other) => {
        const open = other === item && willOpen;
        other.classList.toggle('is-open', open);
        other.querySelector('.scenario-toggle')?.setAttribute('aria-expanded', String(open));
      });
    });
  });
  syncScenariosMode();
  mobileMq.addEventListener?.('change', syncScenariosMode);

  const faqItems = [...document.querySelectorAll('#faq .faq-item')];
  if (mobileMq.matches) faqItems.forEach((d) => { d.open = false; });
  faqItems.forEach((d) => {
    d.addEventListener('toggle', () => {
      if (!mobileMq.matches || !d.open) return;
      faqItems.forEach((other) => { if (other !== d) other.open = false; });
    });
  });

  const contactsTabs = [...document.querySelectorAll('.contacts-tab')];
  const contactsPanels = [...document.querySelectorAll('[data-contacts-panel]')];
  const activateContactsTab = (name) => {
    contactsTabs.forEach((t) => {
      const on = t.dataset.contactsTab === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    contactsPanels.forEach((p) => p.classList.toggle('is-active', p.dataset.contactsPanel === name));
  };
  contactsTabs.forEach((t) => t.addEventListener('click', () => activateContactsTab(t.dataset.contactsTab)));
  document.querySelector('.contacts-tabs')?.addEventListener('keydown', (e) => {
    const idx = contactsTabs.indexOf(document.activeElement);
    if (idx === -1) return;
    let next = null;
    if (e.key === 'ArrowRight') next = (idx + 1) % contactsTabs.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + contactsTabs.length) % contactsTabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = contactsTabs.length - 1;
    if (next !== null) {
      e.preventDefault();
      contactsTabs[next].focus();
      activateContactsTab(contactsTabs[next].dataset.contactsTab);
    }
  });

  // --- Copy Phone ---
  const copyPhoneBtn = document.getElementById('copyPhoneBtn');
  copyPhoneBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(CONTACTS.phoneDisplay);
      const orig = copyPhoneBtn.textContent;
      copyPhoneBtn.textContent = 'Скопировано';
      setTimeout(() => { copyPhoneBtn.textContent = orig; }, 2000);
    } catch {
      copyPhoneBtn.textContent = CONTACTS.phoneDisplay;
    }
  });

  // --- Booking Form (мягкая валидация: нельзя отправить полностью пустую заявку) ---
  const bookingForm = document.getElementById('bookingForm');
  const bookingStatus = document.getElementById('bookingStatus');
  bookingForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const fd = new FormData(bookingForm);
    const name = String(fd.get('clientName') || '').trim();
    const phone = String(fd.get('clientPhone') || '').trim();
    const from = String(fd.get('routeFrom') || '').trim();
    const to = String(fd.get('routeTo') || '').trim();
    const date = String(fd.get('tripDate') || '').trim();
    const pet = String(fd.get('petInfo') || '').trim();
    const notes = String(fd.get('tripNotes') || '').trim();

    if (!from && !to && !pet && !notes) {
      if (bookingStatus) {
        bookingStatus.hidden = false;
        bookingStatus.classList.add('is-error');
        bookingStatus.textContent = 'Укажите хотя бы маршрут (откуда/куда), кто едет или пару слов в комментарии — так Мариям сможет сразу посчитать подачу.';
      }
      document.getElementById('routeFrom')?.focus();
      return;
    }

    const channel = e.submitter?.dataset.channel || 'telegram';
    const lines = [
      'Здравствуйте, Мариям! Хочу договориться о поездке в зоотакси:',
      name ? `Имя: ${name}` : null,
      phone ? `Телефон: ${phone}` : null,
      from ? `Откуда: ${from}` : null,
      to ? `Куда: ${to}` : null,
      date ? `Дата и время: ${date}` : null,
      lastCalcTotal > 0 ? `Ориентировочная стоимость: ~ ${formatRub(lastCalcTotal)} (по калькулятору, уточняется при подтверждении)` : null,
      pet ? `Питомец: ${pet}` : null,
      notes ? `Детали: ${notes}` : null,
    ].filter(Boolean);

    const encoded = encodeURIComponent(lines.join('\n'));
    const url = channel === 'whatsapp'
      ? `https://wa.me/${CONTACTS.whatsappNumber}?text=${encoded}`
      : `https://t.me/${CONTACTS.telegramUsername}?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');

    if (bookingStatus) {
      bookingStatus.hidden = false;
      bookingStatus.classList.remove('is-error');
      bookingStatus.textContent = 'Заявка сформирована и открыта в мессенджере. Если окно не открылось автоматически, проверьте блокировку всплывающих окон или напишите напрямую в разделе «Контакты».';
    }
  });

  // --- Scroll progress, header shadow, back-to-top, active nav ---
  const scrollProgress = document.getElementById('scrollProgress');
  const backToTopBtn = document.getElementById('backToTopBtn');
  const navTargets = [...document.querySelectorAll('.nav-list a[href^="#"]')].map((a) => ({
    el: a,
    section: document.getElementById(a.getAttribute('href').slice(1))?.closest('section') || null,
  }));

  const updateScrollUI = () => {
    const y = window.scrollY;
    siteHeader?.classList.toggle('is-scrolled', y > 24);
    backToTopBtn?.classList.toggle('is-visible', y > 400);
    if (scrollProgress) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      scrollProgress.style.transform = `scaleX(${max > 0 ? Math.min(y / max, 1) : 0})`;
    }
    const idx = currentSectionIndex();
    let activeIdx = -1;
    navTargets.forEach((t, i) => {
      const secIdx = t.section ? SNAP_SECTIONS.indexOf(t.section) : -1;
      if (secIdx !== -1 && secIdx <= idx) activeIdx = i;
    });
    navTargets.forEach((t, i) => {
      const on = i === activeIdx;
      t.el.classList.toggle('is-active', on);
      if (on) t.el.setAttribute('aria-current', 'true');
      else t.el.removeAttribute('aria-current');
    });
  };

  let scrollTicking = false;
  window.addEventListener('scroll', () => {
    if (scrollTicking) return;
    scrollTicking = true;
    requestAnimationFrame(() => { updateScrollUI(); scrollTicking = false; });
  }, { passive: true });
  updateScrollUI();

  backToTopBtn?.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));

  navToggle?.addEventListener('click', () => {
    const open = siteNav.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(open));
  });
  siteNav?.addEventListener('click', (e) => { if (e.target.closest('a')) closeNav(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeNav(); });
  document.addEventListener('click', (e) => {
    if (siteNav?.classList.contains('is-open') && !e.target.closest('.site-header')) closeNav();
  });

  // --- Scroll reveals ---
  const REVEAL_SELECTOR = [
    '.section-header', '.scenario-item', '.equipment-photo', '.equipment-zones',
    '.calc-card', '.summary-card', '.calendar-card', '.selected-date-box',
    '.gallery-reel', '.about-visual', '.about-story', '.reviews-carousel',
    '.reviews-actions', '.faq-item', '.phone-box', '.channel-card',
    '.booking-card', '.area-card',
  ].join(',');

  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.add('reveal-ready');
    const revealIO = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in-view');
          revealIO.unobserve(entry.target);
        }
      }
    }, { threshold: 0.08, rootMargin: '0px 0px -16px 0px' });

    document.querySelectorAll(REVEAL_SELECTOR).forEach((el) => {
      const peers = [...el.parentElement.children].filter((c) => c.matches(REVEAL_SELECTOR));
      el.style.setProperty('--reveal-i', Math.min(peers.indexOf(el), 8));
      if (!el.matches('.section-header')) el.classList.add('reveal');
      revealIO.observe(el);
    });
  }

  // --- Lightbox Dialog ---
  const lightbox = document.getElementById('lightboxDialog');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxCaption = document.getElementById('lightboxCaption');
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lightbox-src]');
    if (!btn || !lightbox || !lightboxImg || !lightboxCaption) return;
    lightboxImg.src = btn.getAttribute('data-lightbox-src') || '';
    lightboxImg.alt = btn.getAttribute('data-lightbox-caption') || '';
    lightboxImg.hidden = false;
    lightboxCaption.textContent = btn.getAttribute('data-lightbox-caption') || '';
    lightbox.showModal();
  });
  if (lightbox && !('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    lightbox.addEventListener('pointerdown', (e) => { pressedOutside = outside(e, lightbox); });
    lightbox.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e, lightbox)) lightbox.close(); });
  }

  // --- Carousels ---
  initGalleryReel();
  initReviewsCarousel(PROFI_REVIEWS, AVITO_REVIEWS);
})();
