import { BUSY_DATES } from './busy-dates.js';
import { PROFI_REVIEWS, AVITO_REVIEWS } from './reviews-data.js';

(() => {
  const CONTACTS = {
    phoneDisplay: '+7 977 729 45 20',
    phoneRaw: '+79777294520',
    telegramUsername: 'MarishkaLoveS18',
    whatsappNumber: '79777294520'
  };

  // Занятые дни берутся из busy-dates.js (редактируется через admin.html)
  const BUSY_DATE_SET = new Set(BUSY_DATES);

  // --- Fare Calculator (по логике Google Таблицы: база 1200 + убывающий км-тариф) ---
  const calcForm = document.getElementById('calcForm');
  const distanceKmInput = document.getElementById('distanceKm');
  const distanceKmValue = document.getElementById('distanceKmValue');
  const totalPriceEl = document.getElementById('totalPrice');
  const priceBreakdownEl = document.getElementById('priceBreakdown');
  const applyCalcBtn = document.getElementById('applyCalcBtn');
  const tripNotesEl = document.getElementById('tripNotes');

  let lastCalcSummaryText = '';
  let lastCalcTotal = 0;
  let selectedDateIso = null;
  const bookingSummaryEl = document.getElementById('bookingSummary');

  function formatRub(amount) {
    return `${Math.round(amount).toLocaleString('ru-RU')} ₽`;
  }

  function calcDistanceCost(km) {
    if (km <= 0) return { cost: 0, rateLabel: '0 ₽/км' };
    if (km <= 50) return { cost: km * 38, rateLabel: '38 ₽/км' };
    if (km <= 300) return { cost: km * 32, rateLabel: '32 ₽/км' };
    return { cost: km * 26, rateLabel: '26 ₽/км (межгород)' };
  }

  function updateCalculator() {
    if (!calcForm || !distanceKmInput) return;
    const data = new FormData(calcForm);
    const km = Number(distanceKmInput.value || 0);
    const format = data.get('format') || 'courier';
    const isNight = data.get('night') !== null;
    const isUrgent = data.get('urgent') !== null;

    if (distanceKmValue) {
      distanceKmValue.textContent = `${km} км`;
    }

    const items = [];
    let total = 1200;
    items.push(['Базовая подача машины', 1200]);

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
    totalPriceEl.textContent = `~ ${formatRub(total)}`;

    // При срочном выезде кнопка ведёт сразу к заявке, минуя календарь
    if (applyCalcBtn) {
      applyCalcBtn.textContent = isUrgent
        ? 'Оставить заявку'
        : 'Далее — выбрать свободный день';
    }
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

    const formatName =
      format === 'courier'
        ? 'без хозяина (зоокурьер)'
        : format === 'roundtrip'
          ? 'туда и обратно'
          : 'с хозяином';

    lastCalcSummaryText = `Предварительный расчёт (${formatName}, ${km} км): ${items.map(([l, p]) => `${l} — ${formatRub(p)}`).join('; ')}. Итого: ~ ${formatRub(total)}.`;
    updateBookingSummary();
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

  document.querySelectorAll('.km-preset-btn').forEach((btn) => {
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

  if (applyCalcBtn && tripNotesEl) {
    applyCalcBtn.addEventListener('click', () => {
      updateCalculator();
      const existing = tripNotesEl.value.trim();
      const withoutOld = existing.replace(/Предварительный расчёт[\s\S]*$/m, '').trim();
      tripNotesEl.value = withoutOld ? `${withoutOld}\n\n${lastCalcSummaryText}` : lastCalcSummaryText;
      // При срочном выезде сегодня свободные дни пропускаем — сразу к заявке
      const urgentChecked = calcForm.querySelector('input[name="urgent"]')?.checked;
      goToOrderPart(urgentChecked ? 'booking' : 'calendar');
    });
  }

  // --- Availability Calendar ---
  const calendarDaysEl = document.getElementById('calendarDays');
  const calendarMonthLabel = document.getElementById('calendarMonthLabel');
  const prevMonthBtn = document.getElementById('prevMonthBtn');
  const nextMonthBtn = document.getElementById('nextMonthBtn');
  const selectedDateTitle = document.getElementById('selectedDateTitle');
  const selectedDateDesc = document.getElementById('selectedDateDesc');
  const goBookingFromCalBtn = document.getElementById('goBookingFromCalBtn');
  const tripDateInput = document.getElementById('tripDate');

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let viewYear = today.getFullYear();
  let viewMonth = today.getMonth();
  let isAdminEditMode = false;

  const MONTHS_RU = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
  ];

  function toIsoDate(y, m, d) {
    const mm = String(m + 1).padStart(2, '0');
    const dd = String(d).padStart(2, '0');
    return `${y}-${mm}-${dd}`;
  }

  function formatRuDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('ru-RU', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      weekday: 'long'
    });
  }

  function renderCalendar() {
    if (!calendarDaysEl || !calendarMonthLabel) return;
    calendarMonthLabel.textContent = `${MONTHS_RU[viewMonth]} ${viewYear}`;
    calendarDaysEl.innerHTML = '';

    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Mon=0 .. Sun=6
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();

    for (let i = 0; i < startOffset; i++) {
      const span = document.createElement('span');
      span.className = 'cal-day cal-day--empty';
      span.setAttribute('aria-hidden', 'true');
      calendarDaysEl.append(span);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = toIsoDate(viewYear, viewMonth, day);
      const cellDate = new Date(viewYear, viewMonth, day);
      const isPast = cellDate < today;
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
        btn.title = isBusy
          ? 'Занято — клик чтобы освободить'
          : 'Свободно — клик чтобы отметить занятым';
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
        btn.addEventListener('click', () => {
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
        });
      }

      calendarDaysEl.append(btn);
    }
  }

  prevMonthBtn?.addEventListener('click', () => {
    if (viewYear === today.getFullYear() && viewMonth === today.getMonth()) return;
    viewMonth -= 1;
    if (viewMonth < 0) {
      viewMonth = 11;
      viewYear -= 1;
    }
    renderCalendar();
  });

  nextMonthBtn?.addEventListener('click', () => {
    viewMonth += 1;
    if (viewMonth > 11) {
      viewMonth = 0;
      viewYear += 1;
    }
    renderCalendar();
  });

  goBookingFromCalBtn?.addEventListener('click', () => {
    goToOrderPart('booking');
    document.getElementById('clientName')?.focus({ preventScroll: true });
  });

  renderCalendar();

  // --- Блок записи: табы «Расчёт / Даты / Заявка» ---
  const orderSection = document.getElementById('order');
  const orderTabs = [...document.querySelectorAll('.order-tab')];
  const orderBlocks = [...document.querySelectorAll('.order-block')];

  const activateOrderTab = (name) => {
    orderTabs.forEach((t) => {
      const on = t.dataset.orderTab === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', String(on));
    });
    orderBlocks.forEach((b) => b.classList.toggle('is-active', b.dataset.orderTab === name));
  };
  orderTabs.forEach((t) => {
    t.addEventListener('click', () => activateOrderTab(t.dataset.orderTab));
  });
  // Стандартная клавиатурная навигация по табам: стрелки, Home, End
  document.querySelector('.order-tabs')?.addEventListener('keydown', (e) => {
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

  const goToOrderPart = (name) => {
    activateOrderTab(name);
    orderSection?.scrollIntoView({ behavior: 'smooth' });
  };

  // --- Copy Phone ---
  const copyPhoneBtn = document.getElementById('copyPhoneBtn');
  if (copyPhoneBtn) {
    copyPhoneBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(CONTACTS.phoneDisplay);
        const orig = copyPhoneBtn.textContent;
        copyPhoneBtn.textContent = 'Скопировано';
        setTimeout(() => {
          copyPhoneBtn.textContent = orig;
        }, 2000);
      } catch {
        copyPhoneBtn.textContent = CONTACTS.phoneDisplay;
      }
    });
  }

  // --- Booking Form ---
  const bookingForm = document.getElementById('bookingForm');
  const bookingStatus = document.getElementById('bookingStatus');

  if (bookingForm) {
    bookingForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!bookingForm.checkValidity()) {
        bookingForm.reportValidity();
        const firstInvalid = bookingForm.querySelector(':invalid');
        firstInvalid?.focus();
        return;
      }

      const submitter = e.submitter;
      const channel = submitter?.dataset.channel || 'telegram';
      const fd = new FormData(bookingForm);

      const lines = [
        'Здравствуйте, Мариям! Хочу договориться о поездке в зоотакси:',
        fd.get('clientName') ? `Имя: ${fd.get('clientName')}` : null,
        fd.get('clientPhone') ? `Телефон: ${fd.get('clientPhone')}` : null,
        fd.get('routeFrom') ? `Откуда: ${fd.get('routeFrom')}` : null,
        fd.get('routeTo') ? `Куда: ${fd.get('routeTo')}` : null,
        fd.get('tripDate') ? `Дата и время: ${fd.get('tripDate')}` : null,
        lastCalcTotal > 0 ? `Ориентировочная стоимость: ~ ${formatRub(lastCalcTotal)} (по калькулятору, уточняется при подтверждении)` : null,
        fd.get('petInfo') ? `Питомец: ${fd.get('petInfo')}` : null,
        fd.get('tripNotes') ? `Детали: ${fd.get('tripNotes')}` : null
      ].filter(Boolean);

      const encoded = encodeURIComponent(lines.join('\n'));
      const url =
        channel === 'whatsapp'
          ? `https://wa.me/${CONTACTS.whatsappNumber}?text=${encoded}`
          : `https://t.me/${CONTACTS.telegramUsername}?text=${encoded}`;

      window.open(url, '_blank', 'noopener,noreferrer');

      if (bookingStatus) {
        bookingStatus.hidden = false;
        bookingStatus.textContent =
          'Заявка сформирована и открыта в мессенджере. Если окно не открылось автоматически, проверьте блокировку всплывающих окон или напишите напрямую по контактам слева.';
      }
    });
  }

  // --- Inline Admin Mode: отметка занятых дней прямо в основном календаре (только dev-режим) ---
  function initInlineCalendarAdmin() {
    const calendarCard = document.querySelector('#calendar .calendar-card');
    const headerActions = document.querySelector('.header-actions');
    if (!calendarCard || !headerActions) return;

    const style = document.createElement('style');
    style.textContent = `
      .header-admin-btn{padding:6px 11px;font-size:.78rem;line-height:1.2;white-space:nowrap}
      @media (max-width:639px){.header-inner{flex-wrap:wrap;row-gap:8px}.header-actions{gap:8px}.header-admin-btn{padding:5px 10px;font-size:.74rem}}
      .cal-admin-bar{margin-top:16px;padding-top:14px;border-top:1px dashed var(--border-strong);display:flex;flex-direction:column;gap:10px}
      .cal-admin-bar[hidden],.cal-admin-bar [hidden]{display:none}
      .cal-admin-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
      .cal-admin-hint{font-size:.82rem;color:var(--text-secondary);margin:0}
      .cal-admin-status{font-size:.82rem;font-weight:600;color:var(--accent)}
      .cal-admin-status--err{color:var(--accent-warm)}
      .calendar-card--editing{outline:2px dashed var(--accent-warm);outline-offset:2px}
      .calendar-card--editing .cal-day:not(.cal-day--past):not(.cal-day--empty){cursor:pointer}`;
    document.head.append(style);

    const headerBtn = document.createElement('button');
    headerBtn.type = 'button';
    headerBtn.id = 'headerAdminToggleBtn';
    headerBtn.className = 'btn btn-outline btn-sm header-admin-btn';
    headerBtn.setAttribute('aria-pressed', 'false');
    headerBtn.title = 'Режим отметки занятых дней (только dev)';
    headerBtn.textContent = 'Админка';
    headerActions.append(headerBtn);

    const bar = document.createElement('div');
    bar.className = 'cal-admin-bar';
    bar.hidden = true;
    bar.innerHTML = `
      <div class="cal-admin-row">
        <p class="cal-admin-hint" id="adminHint"></p>
        <button type="button" class="btn btn-primary btn-sm" id="adminSaveBtn">
          Сохранить busy-dates.js
        </button>
      </div>
      <span class="cal-admin-status" id="adminStatus" role="status" aria-live="polite" hidden></span>`;

    calendarCard.append(bar);

    const saveBtn = bar.querySelector('#adminSaveBtn');
    const hintEl = bar.querySelector('#adminHint');
    const statusEl = bar.querySelector('#adminStatus');

    function setAdminStatus(text, isErr = false) {
      statusEl.hidden = !text;
      statusEl.textContent = text;
      statusEl.classList.toggle('cal-admin-status--err', isErr);
    }

    function syncAdminUi() {
      headerBtn.setAttribute('aria-pressed', String(isAdminEditMode));
      headerBtn.classList.toggle('btn-warm', isAdminEditMode);
      headerBtn.classList.toggle('btn-outline', !isAdminEditMode);
      headerBtn.textContent = isAdminEditMode ? 'Админка: ВКЛ' : 'Админка';

      bar.hidden = !isAdminEditMode;
      calendarCard.classList.toggle('calendar-card--editing', isAdminEditMode);
      hintEl.textContent = `Кликайте по датам выше, чтобы отметить занятые дни (сейчас занято: ${BUSY_DATE_SET.size}).`;
    }

    headerBtn.addEventListener('click', () => {
      isAdminEditMode = !isAdminEditMode;
      setAdminStatus('');
      syncAdminUi();
      renderCalendar();
      if (isAdminEditMode) {
        document.getElementById('calendar')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });

    document.addEventListener('zootaxi:busy-changed', () => {
      setAdminStatus('');
      syncAdminUi();
    });

    function adminFileContent() {
      const lines = Array.from(BUSY_DATE_SET).sort().map((d) => `  '${d}',`).join('\n');
      return `// Занятые дни Мариям (формат YYYY-MM-DD).
// Источник правды для сайта (script.js).
// После правок выполните \`yarn build\` и обновите файлы на хостинге.
export const BUSY_DATES = [
${lines}
];
`;
    }

    saveBtn.addEventListener('click', async () => {
      const content = adminFileContent();
      if ('showSaveFilePicker' in window) {
        try {
          const handle = await showSaveFilePicker({
            suggestedName: 'busy-dates.js',
            types: [{ description: 'JavaScript', accept: { 'text/javascript': ['.js'] } }]
          });
          const writable = await handle.createWritable();
          await writable.write(content);
          await writable.close();
          setAdminStatus('Сохранено в busy-dates.js. Затем выполните yarn build и обновите файлы на хостинге.');
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      const blob = new Blob([content], { type: 'text/javascript' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'busy-dates.js';
      a.click();
      URL.revokeObjectURL(a.href);
      setAdminStatus('Браузер не смог записать файл — скачан busy-dates.js, замените им файл в папке проекта.', true);
    });

    syncAdminUi();
  }

  if (import.meta.env.DEV) {
    initInlineCalendarAdmin();
  }

  // --- Scroll progress + header shrink ---
  const siteHeader = document.querySelector('.site-header');
  const scrollProgress = document.getElementById('scrollProgress');
  let scrollTicking = false;

  function updateScrollUI() {
    const y = window.scrollY;
    siteHeader?.classList.toggle('is-scrolled', y > 24);
    if (scrollProgress) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      scrollProgress.style.transform = `scaleX(${max > 0 ? Math.min(y / max, 1) : 0})`;
    }
  }

  window.addEventListener(
    'scroll',
    () => {
      if (scrollTicking) return;
      scrollTicking = true;
      requestAnimationFrame(() => {
        updateScrollUI();
        scrollTicking = false;
      });
    },
    { passive: true }
  );
  updateScrollUI();

  // --- Scroll reveals (fade-up при входе во viewport, stagger по соседям) ---
  const REVEAL_SELECTOR = [
    '.section-header',
    '.scenario-item',
    '.equipment-photo',
    '.equipment-list',
    '.calc-card',
    '.summary-card',
    '.calendar-card',
    '.selected-date-box',
    '.gallery-reel',
    '.about-box',
    '.reviews-carousel',
    '.reviews-actions',
    '.faq-item',
    '.phone-box',
    '.channel-card',
    '.booking-card',
    '.area-card'
  ].join(',');

  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.classList.add('reveal-ready');
    const revealIO = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in-view');
            revealIO.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -32px 0px' }
    );

    document.querySelectorAll(REVEAL_SELECTOR).forEach((el) => {
      const peers = [...el.parentElement.children].filter((c) => c.matches(REVEAL_SELECTOR));
      el.style.setProperty('--reveal-i', Math.min(peers.indexOf(el), 8));
      // .section-header не прячем целиком — её дети анимируются отдельно (h2 шторкой, p fade)
      if (!el.matches('.section-header')) el.classList.add('reveal');
      revealIO.observe(el);
    });
  }

  // --- Floating Back-to-Top Button ---
  const backToTopBtn = document.getElementById('backToTopBtn');
  if (backToTopBtn) {
    const toggleBackToTop = () => {
      backToTopBtn.classList.toggle('is-visible', window.scrollY > 400);
    };
    window.addEventListener('scroll', toggleBackToTop, { passive: true });
    toggleBackToTop();

    backToTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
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
    lightboxCaption.textContent = btn.getAttribute('data-lightbox-caption') || '';
    lightbox.showModal();
  });

  if (lightbox && !('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    lightbox.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e, lightbox);
    });
    lightbox.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e, lightbox)) {
        lightbox.close();
      }
    });
  }

  // Gallery reel: дублируем ленту для бесшовного цикла и задаём скорость скролла
  const gallery = document.getElementById('gallerySlideshow');
  if (gallery) {
    const track = gallery.querySelector('.gallery-reel-track');
    if (track) {
      // Бесконечная лента-конвейер: поток фото никогда не повторяется.
      // DOM держит окно из ROWS строк; d0 — потоковый индекс первой строки.
      // Экранный сдвиг = d0*rowH - pos. Когда pos пересекает границу строки,
      // верхний ряд уходит вниз с новой случайной подборкой (и наоборот при drag вверх).
      const photos = [...track.children].map((img) => ({
        src: img.getAttribute('src'),
        lb: img.getAttribute('data-lightbox-src'),
        cap: img.getAttribute('data-lightbox-caption'),
        alt: img.getAttribute('alt'),
      }));
      track.innerHTML = '';

      const BT = 1;    // буферных строк над вьюпортом (для обратного drag)
      const BB = 1;    // буферных строк под вьюпортом
      const SLACK = 2;
      const BASE_SPEED = 36;
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      let COLS = 3, rowH = 0, ROWS = 10;
      let pos = 0, vel = reducedMotion ? 0 : BASE_SPEED;
      let d0 = -BT, paused = false, drag = null, dragged = false;
      const cache = new Map(); // потоковый индекс строки -> индексы фото (для возврата назад)

      const makeImg = () => {
        const img = document.createElement('img');
        img.className = 'gallery-reel-img';
        img.draggable = false;
        return img;
      };
      const applyPhoto = (img, pi) => {
        const p = photos[pi];
        img._pi = pi;
        img.src = p.src;
        img.alt = p.alt;
        img.setAttribute('data-lightbox-src', p.lb);
        img.setAttribute('data-lightbox-caption', p.cap);
      };
      // Случайная строка: без повторов внутри ряда и без фото в соседнем
      // ряду рядом (своя колонка + две соседние — вертикаль и диагонали)
      const randRow = (adj) => {
        const row = [];
        for (let c = 0; c < COLS; c++) {
          let pi, guard = 0;
          do {
            pi = Math.floor(Math.random() * photos.length);
          } while (photos.length > 1 && guard++ < 30 &&
            (row.includes(pi) || (adj && [c - 1, c, c + 1].some((k) => adj[k] === pi))));
          row.push(pi);
        }
        return row;
      };
      const remember = (idx, sources) => {
        if (cache.size > 400) cache.delete(cache.keys().next().value);
        cache.set(idx, sources);
      };
      const recycleDown = () => {
        const top = [...track.children].slice(0, COLS);
        const sources = randRow(cache.get(d0 + ROWS - 1));
        top.forEach((img, i) => applyPhoto(img, sources[i]));
        top.forEach((img) => track.appendChild(img));
        remember(d0 + ROWS, sources);
      };
      const recycleUp = () => {
        const bottom = [...track.children].slice(-COLS);
        const idx = d0 - 1;
        const adj = cache.get(d0);
        let sources = cache.get(idx);
        // кэш мог нарушить соседство, если соседний ряд сменился — тогда генерируем заново
        const valid = sources && !sources.some((pi, c) => [c - 1, c, c + 1].some((k) => adj?.[k] === pi));
        if (!valid) sources = randRow(adj);
        bottom.forEach((img, i) => applyPhoto(img, sources[i]));
        track.prepend(...bottom);
        remember(idx, sources);
      };
      const fillRows = (count) => {
        track.innerHTML = '';
        cache.clear();
        const frag = document.createDocumentFragment();
        let prev = null;
        for (let r = -BT; r < count - BT; r++) {
          const sources = randRow(prev);
          prev = sources;
          sources.forEach((pi) => {
            const im = makeImg();
            applyPhoto(im, pi);
            frag.appendChild(im);
          });
          remember(r, sources);
        }
        track.appendChild(frag);
      };
      const measure = () => {
        const first = track.querySelector('.gallery-reel-img');
        if (!first) return;
        const cols = Math.max(1, getComputedStyle(track).gridTemplateColumns.split(' ').length);
        const gap = parseFloat(getComputedStyle(track).rowGap) || 0;
        const rh = first.offsetHeight + gap;
        const reel = gallery.clientHeight;
        if (!rh || !reel) return;
        const rows = Math.ceil(reel / rh) + BT + BB + SLACK;
        rowH = rh;
        if (cols !== COLS || rows !== ROWS) {
          COLS = cols;
          ROWS = rows;
          pos = 0;
          d0 = -BT;
          fillRows(ROWS);
        }
      };
      const maintain = () => {
        if (!rowH) return;
        const desired = Math.floor(pos / rowH) - BT;
        let guard = 0;
        while (d0 < desired && guard++ < 600) { recycleDown(); d0++; }
        while (d0 > desired && guard++ < 600) { recycleUp(); d0--; }
      };
      const render = () => {
        track.style.transform = `translate3d(0, ${(d0 * rowH - pos).toFixed(2)}px, 0)`;
      };

      let last = 0;
      const tick = (t) => {
        const dt = Math.min(0.05, (t - last) / 1000 || 0);
        last = t;
        if (!drag) {
          // цель: 0 при паузе/reduced-motion, иначе базовая скорость;
          // на паузе торможение резче, в движении — плавный разгон/инерция
          const target = paused || reducedMotion ? 0 : BASE_SPEED;
          vel += (target - vel) * (1 - Math.exp(-dt / (paused ? 0.35 : 0.55)));
          pos += vel * dt;
        }
        maintain();
        render();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame((t) => { last = t; tick(t); });

      fillRows(ROWS);
      measure();
      let resizeTimer = null;
      window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(measure, 200);
      });
      window.addEventListener('load', () => setTimeout(measure, 300));
      if (document.fonts?.ready) document.fonts.ready.then(() => setTimeout(measure, 300));

      gallery.addEventListener('pointerenter', () => { paused = true; });
      gallery.addEventListener('pointerleave', () => { paused = false; });

      gallery.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        drag = { y: e.clientY, pos0: pos, samples: [] };
        dragged = false;
        gallery.classList.add('is-dragging');
        gallery.setPointerCapture(e.pointerId);
      });
      gallery.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const now = performance.now();
        drag.samples.push({ y: e.clientY, t: now });
        if (drag.samples.length > 6) drag.samples.shift();
        const dy = e.clientY - drag.y;
        if (Math.abs(dy) > 6) dragged = true;
        if (dragged) pos = drag.pos0 - dy; // палец вниз → контент вниз
      });
      const endDrag = () => {
        if (!drag) return;
        const s = drag.samples;
        if (s.length >= 2) {
          const dt = (s[s.length - 1].t - s[0].t) / 1000;
          if (dt > 0.01) {
            // скорость пальца (clientY) → скорость контента с обратным знаком
            vel = -((s[s.length - 1].y - s[0].y) / dt);
            vel = Math.max(-1600, Math.min(1600, vel));
          }
        }
        drag = null;
        gallery.classList.remove('is-dragging');
      };
      gallery.addEventListener('pointerup', endDrag);
      gallery.addEventListener('pointercancel', endDrag);
      // После реального drag не даём сработать клику (лайтбокс)
      gallery.addEventListener('click', (e) => {
        if (dragged) {
          e.preventDefault();
          e.stopPropagation();
          dragged = false;
        }
      }, true);
    }
  }

  // Reviews carousel: HTML-карточки отзывов (Профи.ру + Авито)
  const STAR_SVG = '<svg viewBox="0 0 52 49" fill="currentColor" aria-hidden="true"><path d="M23.4997 2.19323C24.3237 -0.17737 27.6763 -0.177363 28.5003 2.19324L32.8635 14.7457C33.227 15.7915 34.203 16.5006 35.3099 16.5231L48.5964 16.7939C51.1056 16.845 52.1416 20.0335 50.1416 21.5498L39.5518 29.5784C38.6696 30.2472 38.2968 31.3945 38.6174 32.4543L42.4656 45.1741C43.1924 47.5763 40.4801 49.5469 38.42 48.1134L27.5119 40.5228C26.6032 39.8905 25.3968 39.8905 24.488 40.5228L13.5799 48.1134C11.5199 49.5469 8.80759 47.5763 9.53435 45.1741L13.3826 32.4543C13.7032 31.3945 13.3304 30.2472 12.4481 29.5784L1.85834 21.5497C-0.141601 20.0335 0.894411 16.845 3.40362 16.7939L16.6901 16.5231C17.797 16.5006 18.7729 15.7915 19.1364 14.7457L23.4997 2.19323Z"/></svg>';
  const SPARK_SVG = '<svg class="review-spark" viewBox="0 0 30 47" fill="currentColor" aria-hidden="true"><path d="M12.7479 35.4797C13.3449 34.1952 11.8583 32.9478 10.697 33.7589L6.9208 36.3962C6.82733 36.4615 6.70618 36.4721 6.60279 36.424L2.42595 34.4825C1.14144 33.8854 -0.105942 35.372 0.705115 36.5333L3.34245 40.3096C3.40773 40.403 3.41833 40.5242 3.37028 40.6276L1.42874 44.8044C0.831662 46.0889 2.31825 47.3363 3.47955 46.5252L7.25579 43.8879C7.34927 43.8226 7.47042 43.812 7.57381 43.8601L11.7506 45.8016C13.0352 46.3987 14.2825 44.9121 13.4715 43.7508L10.8341 39.9746C10.7689 39.8811 10.7583 39.7599 10.8063 39.6566L12.7479 35.4797Z"/><path d="M22.0429 2.60389C21.8677 0.628553 19.1921 0.156791 18.3519 1.95306L15.6196 7.79403C15.5519 7.93861 15.4125 8.03627 15.2535 8.05037L8.83023 8.62017C6.8549 8.7954 6.38314 11.471 8.1794 12.3112L14.0204 15.0435C14.165 15.1112 14.2626 15.2506 14.2767 15.4096L14.8465 21.8329C15.0217 23.8082 17.6973 24.28 18.5376 22.4837L21.2699 16.6427C21.3375 16.4981 21.477 16.4005 21.636 16.3864L28.0592 15.8166C30.0345 15.6413 30.5063 12.9658 28.71 12.1255L22.8691 9.39321C22.7245 9.32558 22.6268 9.1861 22.6127 9.02711L22.0429 2.60389Z"/></svg>';
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const starsHtml = (plus) => plus
    ? STAR_SVG.repeat(4) +
      '<span class="review-star-tilt">' + STAR_SVG + '</span>' +
      SPARK_SVG
    : STAR_SVG.repeat(5);

  const carousel = document.getElementById('reviewsCarousel');
  if (carousel) {
    const track = carousel.querySelector('.reviews-track');
    // Отзывы с фото распределяем равномерно — через 2 текстовых
    const allReviews = [...PROFI_REVIEWS, ...AVITO_REVIEWS];
    const photoReviews = allReviews.filter(r => r.photo);
    const textReviews = allReviews.filter(r => !r.photo);
    const boostedReviews = [];
    let pi = 0, ti = 0;
    while (pi < photoReviews.length || ti < textReviews.length) {
      // 2 текстовых отзыва, потом 1 с фото
      for (let i = 0; i < 2 && ti < textReviews.length; i++) {
        boostedReviews.push(textReviews[ti++]);
      }
      if (pi < photoReviews.length) boostedReviews.push(photoReviews[pi++]);
    }
    boostedReviews.forEach((r) => {
      const card = document.createElement('article');
      card.className = 'review-shot-card review-card' + (r.photo ? ' has-photo' : '');
      card.innerHTML =
        '<div class="review-card-head">' +
          '<strong class="review-card-name"></strong>' +
          '<span class="review-stars" aria-label="' + (r.plus ? '5 с плюсом' : '5 из 5 звёзд') + '">' + starsHtml(r.plus) + '</span>' +
        '</div>' +
        '<div class="review-card-sub">' +
          '<span class="review-card-service"></span>' +
          '<span class="review-card-date"></span>' +
        '</div>' +
        '<p class="review-card-text"></p>' +
        (r.photo
          ? '<div class="review-card-photo"><img src="' + esc(r.photo) + '" alt="Фото к отзыву ' + esc(r.name) + '" loading="lazy" data-lightbox-src="' + esc(r.photo) + '" data-lightbox-caption="Фото из отзыва ' + esc(r.name) + ' на Профи.ру"></div>'
          : '');
      card.querySelector('.review-card-name').textContent = r.name;
      card.querySelector('.review-card-date').textContent = r.date;
      card.querySelector('.review-card-service').textContent = r.service;
      card.querySelector('.review-card-text').textContent = r.text;
      track.appendChild(card);
    });
    // Горизонтальный «барабан»: дублируем ленту для бесшовного цикла.
    // Лента на rAF: pos — сдвиг вправо (px), vel — скорость (px/s).
    // Drag только мышью; при отпускании vel берётся из последних сэмплов
    // и экспоненциально возвращается к базовой скорости.
    const allCards = [...track.children];
    if (allCards.length) {
      // Дублируем ленту; клоны скрываем от скринридеров
      const fragment = track.cloneNode(true);
      fragment.querySelectorAll('.review-card').forEach((c) => c.setAttribute('aria-hidden', 'true'));
      while (fragment.firstChild) track.appendChild(fragment.firstChild);

      const BASE_SPEED = -44; // отрицательная = движение влево (классическая карусель)
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      let halfW = 0;
      const measure = () => { halfW = track.scrollWidth / 2; };
      measure();
      document.fonts?.ready.then(measure);
      window.addEventListener('load', measure);
      window.addEventListener('resize', measure);

      let pos = 0;
      let vel = reducedMotion ? 0 : BASE_SPEED;
      let paused = false;
      let drag = null;
      let dragged = false;

      const render = () => {
        const p = halfW ? (((pos % halfW) + halfW) % halfW) : 0;
        track.style.transform = `translate3d(${(p - halfW).toFixed(2)}px, 0, 0)`;
      };

      let last = 0;
      const tick = (t) => {
        const dt = Math.min(0.05, (t - last) / 1000 || 0);
        last = t;
        if (!drag) {
          // цель: 0 при паузе/reduced-motion, иначе базовая скорость;
          // на паузе торможение резче, в движении — плавный разгон/инерция
          const target = paused || reducedMotion ? 0 : BASE_SPEED;
          vel += (target - vel) * (1 - Math.exp(-dt / (paused ? 0.35 : 0.55)));
          pos += vel * dt;
        }
        render();
        requestAnimationFrame(tick);
      };
      requestAnimationFrame((t) => { last = t; tick(t); });

      carousel.addEventListener('pointerenter', () => { paused = true; });
      carousel.addEventListener('pointerleave', () => { paused = false; });

      carousel.addEventListener('pointerdown', (e) => {
        // Фото отзыва — не drag, а клик для лайтбокса
        if (e.target.closest('.review-card-photo img')) return;
        if (e.pointerType !== 'mouse' || e.button !== 0) return;
        drag = { x: e.clientX, pos0: pos, samples: [] };
        dragged = false;
        carousel.classList.add('is-dragging');
        carousel.setPointerCapture(e.pointerId);
      });
      carousel.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const now = performance.now();
        drag.samples.push({ x: e.clientX, t: now });
        if (drag.samples.length > 6) drag.samples.shift();
        const dx = e.clientX - drag.x;
        if (Math.abs(dx) > 6) dragged = true;
        if (dragged) pos = drag.pos0 + dx; // мышь вправо → контент вправо
      });
      const endDrag = () => {
        if (!drag) return;
        const s = drag.samples;
        if (s.length >= 2) {
          const dt = (s[s.length - 1].t - s[0].t) / 1000;
          if (dt > 0.01) {
            // скорость мыши (clientX) → скорость контента с тем же знаком
            vel = (s[s.length - 1].x - s[0].x) / dt;
            vel = Math.max(-1600, Math.min(1600, vel));
          }
        }
        drag = null;
        carousel.classList.remove('is-dragging');
      };
      carousel.addEventListener('pointerup', endDrag);
      carousel.addEventListener('pointercancel', endDrag);
    }
  }

  // --- Секционный скролл: колесо перелистывает блоки как слайды ---
  const SNAP_SECTIONS = [...document.querySelectorAll('main > section')];
  const topOf = (i) => (i <= 0 ? 0 : SNAP_SECTIONS[i].offsetTop);

  // Hero должен занять ровно первый экран (шапка fixed — hero начинается от верха окна,
  // её место освобождает padding-top в CSS)
  const heroSection = SNAP_SECTIONS[0];
  const fitHero = () => {
    heroSection.style.minHeight = Math.max(0, window.innerHeight - heroSection.offsetTop) + 'px';
  };
  fitHero();
  window.addEventListener('resize', fitHero);
  document.fonts?.ready.then(fitHero);
  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let snapTarget = null;
  let lastLanded = null;
  let wheelAcc = 0;
  let wheelIdleTimer = null;

  // Плавный перелёт своей анимацией — scrollTo({behavior:'smooth'})
  // может прерываться wheel-событиями, поэтому двигаем скролл по кадрам
  const animateScrollTo = (targetY) => {
    const clamped = Math.max(0, targetY);
    const startY = window.scrollY;
    const dist = clamped - startY;
    if (Math.abs(dist) < 2) return;
    snapTarget = clamped;
    const duration = Math.min(900, 220 + Math.abs(dist) * 0.22);
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      window.scrollTo({ top: startY + dist * eased, behavior: 'instant' });
      if (p < 1) {
        requestAnimationFrame(step);
      } else {
        snapTarget = null;
        lastLanded = clamped;
      }
    };
    requestAnimationFrame(step);
    setTimeout(() => { snapTarget = null; }, 2000);
  };

  const isInsideScrollable = (el) => {
    let node = el;
    while (node && node.nodeType === 1 && node !== document.body) {
      if (node.closest('input, textarea, select, [contenteditable="true"]')) return true;
      const style = getComputedStyle(node);
      if ((style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 4) {
        return true;
      }
      node = node.parentElement;
    }
    return false;
  };

  const currentSectionIndex = () => {
    const mid = window.scrollY + window.innerHeight * 0.5;
    let idx = 0;
    SNAP_SECTIONS.forEach((s, i) => {
      if (mid >= s.offsetTop) idx = i;
    });
    return idx;
  };

  window.addEventListener('wheel', (e) => {
    if (reduceMotionQuery.matches || e.ctrlKey) return;
    if (isInsideScrollable(e.target)) return;
    const dialog = document.getElementById('lightboxDialog');
    if (dialog && dialog.open) return;
    if (siteNav?.classList.contains('is-open')) {
      closeNav();
      return; // меню закрыли — этот жест скроллит страницу нативно
    }

    // Пока идёт плавный перелёт — глотаем колесо, чтобы не было «догоняющих» мини-скроллов
    if (snapTarget !== null) {
      e.preventDefault();
      if (Math.abs(window.scrollY - snapTarget) > 4) return;
      snapTarget = null; // уже долетели — этот же жест обрабатываем как новый
    }

    e.preventDefault();
    wheelAcc += e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
    clearTimeout(wheelIdleTimer);
    wheelIdleTimer = setTimeout(() => { wheelAcc = 0; }, 220);
    if (Math.abs(wheelAcc) < 90) return;

    const dir = Math.sign(wheelAcc);
    wheelAcc = 0;

    const idx = currentSectionIndex();
    const sec = SNAP_SECTIONS[idx];
    const secTop = sec.offsetTop;
    const secBottom = secTop + sec.offsetHeight;
    const vh = window.innerHeight;
    const lastPage = secBottom - vh - 2; // последний «экран» внутри блока (−2px запас от субпикселей)

    let target;
    if (idx === 0 && dir > 0) {
      // Первый блок — всегда один экран, листаем сразу к следующему
      target = topOf(1);
    } else if (dir > 0) {
      if (secBottom <= window.scrollY + vh + 8) {
        // блок помещается на экран — сразу к следующему
        target = idx + 1 < SNAP_SECTIONS.length ? topOf(idx + 1) : lastPage;
      } else {
        // листаем внутри блока шагами ровно в один экран
        const rel = Math.max(0, window.scrollY - secTop);
        let page = secTop + (Math.floor(rel / vh) + 1) * vh;
        if (page >= lastPage) page = lastPage;
        if (page - window.scrollY < 60) {
          // микро-шаг меньше экрана — перескакиваем на следующую остановку
          const further = Math.min(secTop + (Math.floor(rel / vh) + 2) * vh, lastPage);
          page = further > window.scrollY + 60
            ? further
            : (idx + 1 < SNAP_SECTIONS.length ? topOf(idx + 1) : lastPage);
        }
        target = page;
      }
    } else {
      if (secTop >= window.scrollY - 8) {
        target = topOf(idx - 1);
      } else {
        const rel = window.scrollY - secTop;
        let page = Math.max(secTop, secTop + (Math.ceil(rel / vh) - 1) * vh);
        if (window.scrollY - page < 60) {
          // микро-шаг меньше экрана — перескакиваем на предыдущую остановку
          const further = Math.max(secTop, page - vh);
          page = further < window.scrollY - 60 ? further : topOf(idx - 1);
        }
        target = page;
      }
    }

    animateScrollTo(target);
  }, { passive: false });

  // Якорные ссылки (меню, кнопки) — ведём к snap-точке блока,
  // иначе браузер встаёт на 84px выше и подглядывает соседний блок
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const id = a.getAttribute('href').slice(1);
    const el = id ? document.getElementById(id) : null;
    if (!el) return;
    e.preventDefault();
    if (typeof siteNav !== 'undefined' && siteNav?.classList.contains('is-open')) closeNav();
    history.replaceState(null, '', '#' + id);

    // Цель внутри блока записи — активируем нужную вкладку,
    // иначе скрытая панель даст нулевой rect
    const orderBlock = el.closest('.order-block');
    if (orderBlock) activateOrderTab(orderBlock.dataset.orderTab);

    let targetY;
    if (el.matches('section') && SNAP_SECTIONS.includes(el)) {
      targetY = topOf(SNAP_SECTIONS.indexOf(el));
    } else {
      // цель внутри блока (например #booking) — к ней с отступом под шапку
      targetY = el.getBoundingClientRect().top + window.scrollY - 84;
    }
    animateScrollTo(targetY);
  });

  // --- Навигация: мобильное меню + активный раздел ---
  const navToggle = document.getElementById('navToggle');
  const siteNav = document.getElementById('siteNav');
  const navTargets = [...document.querySelectorAll('.nav-list a[href^="#"]')].map((a) => ({
    el: a,
    section: document.getElementById(a.getAttribute('href').slice(1))?.closest('section') || null,
  }));

  const closeNav = () => {
    siteNav?.classList.remove('is-open');
    navToggle?.setAttribute('aria-expanded', 'false');
  };

  navToggle?.addEventListener('click', () => {
    const open = siteNav.classList.toggle('is-open');
    navToggle.setAttribute('aria-expanded', String(open));
  });
  siteNav?.addEventListener('click', (e) => {
    if (e.target.closest('a')) closeNav();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeNav();
  });
  document.addEventListener('click', (e) => {
    if (siteNav?.classList.contains('is-open') && !e.target.closest('.site-header')) closeNav();
  });

  const updateActiveNav = () => {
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

  let navTicking = false;
  window.addEventListener(
    'scroll',
    () => {
      if (navTicking) return;
      navTicking = true;
      requestAnimationFrame(() => {
        updateActiveNav();
        navTicking = false;
      });
    },
    { passive: true }
  );
  updateActiveNav();

  // После загрузки шрифтов/картинок вёрстка может «досесть» на пару пикселей —
  // возвращаем скролл точно на последнюю точку прилипания
  const settleSnap = () => {
    if (lastLanded !== null && Math.abs(window.scrollY - lastLanded) < 60) {
      window.scrollTo({ top: lastLanded, behavior: 'instant' });
    }
  };
  window.addEventListener('load', settleSnap);
  document.fonts?.ready.then(() => setTimeout(settleSnap, 300));
})();
