// Inline-режим отметки занятых дней прямо в календаре (подгружается только в dev)
export function initInlineCalendarAdmin({ busyDateSet, getAdminMode, setAdminMode, renderCalendar }) {
  const calendarCard = document.querySelector('#calendar .calendar-card');
  const calendarHead = document.querySelector('#calendar .calendar-head');
  if (!calendarCard || !calendarHead) return;

  const style = document.createElement('style');
  style.textContent = `
    .cal-admin-btn{margin-left:0;min-height:30px;padding:3px 9px;font-size:.74rem}
    .cal-admin-bar{margin-top:16px;padding-top:14px;border-top:1px dashed var(--border-strong);display:flex;flex-direction:column;gap:10px}
    .cal-admin-bar[hidden],.cal-admin-bar [hidden]{display:none}
    .cal-admin-row{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
    .cal-admin-hint{font-size:.82rem;color:var(--text-secondary);margin:0}
    .cal-admin-status{font-size:.82rem;font-weight:600;color:var(--accent)}
    .cal-admin-status--err{color:var(--accent-warm)}
    .calendar-card--editing{outline:2px dashed var(--accent-warm);outline-offset:2px}
    .calendar-card--editing .cal-day:not(.cal-day--past):not(.cal-day--empty){cursor:pointer}`;
  document.head.append(style);

  const adminBtn = document.createElement('button');
  adminBtn.type = 'button';
  adminBtn.id = 'calendarAdminToggleBtn';
  adminBtn.className = 'btn btn-outline btn-sm cal-admin-btn';
  adminBtn.setAttribute('aria-pressed', 'false');
  adminBtn.title = 'Режим отметки занятых дней (только dev)';
  adminBtn.textContent = 'Админка';
  calendarHead.append(adminBtn);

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

  const setAdminStatus = (text, isErr = false) => {
    statusEl.hidden = !text;
    statusEl.textContent = text;
    statusEl.classList.toggle('cal-admin-status--err', isErr);
  };

  const syncAdminUi = () => {
    const active = getAdminMode();
    adminBtn.setAttribute('aria-pressed', String(active));
    adminBtn.classList.toggle('btn-warm', active);
    adminBtn.classList.toggle('btn-outline', !active);
    adminBtn.textContent = active ? 'Админка: ВКЛ' : 'Админка';
    bar.hidden = !active;
    calendarCard.classList.toggle('calendar-card--editing', active);
    hintEl.textContent = `Кликайте по датам выше, чтобы отметить занятые дни (сейчас занято: ${busyDateSet.size}).`;
  };

  adminBtn.addEventListener('click', () => {
    const scrollYBefore = window.scrollY;
    setAdminMode(!getAdminMode());
    setAdminStatus('');
    syncAdminUi();
    renderCalendar();
    requestAnimationFrame(() => window.scrollTo(0, scrollYBefore));
  });

  document.addEventListener('zootaxi:busy-changed', () => {
    setAdminStatus('');
    syncAdminUi();
  });

  const buildFileContent = () => {
    const lines = Array.from(busyDateSet).sort().map((d) => `  '${d}',`).join('\n');
    return `// Занятые дни Мариям (формат YYYY-MM-DD).
// Источник правды для сайта (js/calendar.js через script.js) и dev-админки внутри #calendar.
// После правок выполните \`yarn build\` и обновите файлы на хостинге.
export const BUSY_DATES = [
${lines}
];
`;
  };

  saveBtn.addEventListener('click', async () => {
    const content = buildFileContent();
    if ('showSaveFilePicker' in window) {
      try {
        const handle = await showSaveFilePicker({
          suggestedName: 'busy-dates.js',
          types: [{ description: 'JavaScript', accept: { 'text/javascript': ['.js'] } }],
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
