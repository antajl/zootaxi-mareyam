import { BUSY_DATES } from './busy-dates.js';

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
      document.getElementById('calendar')?.scrollIntoView({ behavior: 'smooth' });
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
    document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth' });
    document.getElementById('clientName')?.focus({ preventScroll: true });
  });

  renderCalendar();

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

  document.querySelectorAll('[data-lightbox-src]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!lightbox || !lightboxImg || !lightboxCaption) return;
      lightboxImg.src = btn.getAttribute('data-lightbox-src') || '';
      lightboxImg.alt = btn.getAttribute('data-lightbox-caption') || '';
      lightboxCaption.textContent = btn.getAttribute('data-lightbox-caption') || '';
      lightbox.showModal();
    });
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
})();
