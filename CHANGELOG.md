# Changelog

Все заметные изменения проекта документируются здесь. Формат — [Keep a Changelog](https://keepachangelog.com/ru/1.1.0/).

## [Unreleased]

### Добавлено
- Дизайн-система проекта: `.devin/skills/zootaxi-design` (токены, порядок секций, anti-slop чеклист, верификация).
- Документационная структура по образцу CoursingStats: `docs/MAP.md`, `docs/invariants/` (service, ui-site, ops), `docs/decisions/001-ia-hero-header.md`; `AGENTS.md` переписан как lean-роутер.
- Деплой на **Yandex Object Storage**: `.github/workflows/deploy-yandex.yml` (build → `aws s3 sync`, `/assets/` кэш 1 день, остальное no-cache, `sticker.html` исключён) + `public/404.html` для error-документа бакета. GitHub Pages оставлен резервом.

### Изменено
- Порядок секций: `#reviews` перенесён сразу после `#order`, `#about` — после `#scenarios`; меню шапки синхронизировано с порядком страницы.
- Hero — редакционный layout: `.hero-kicker` (Caveat), h1 «Возил козлика. Повезу и вашего.» с маркер-подсветкой `.hero-mark`, полоса фактов `.hero-meta`, фото `interior-hammock.jpg` со срезом `clip-path`.
- Шапка: `position: fixed`, прозрачная при `scrollY ≤ 24`, `.is-scrolled` (фон + blur + тень) после скролла.
- Логотип: PNG-ассеты `logo.png` + `brand-logo.png` вместо текстового варианта.

## [2026-12-17] — Initial commit

- Публичный сайт «ЗооТакси Мариям»: `index.html`, `styles.css`, `script.js`, `sticker.html`, `busy-dates.js`, `reviews-data.js`.
- Калькулятор стоимости, календарь занятых дат, секционный snap-скролл, галерейная и отзывная rAF-ленты, лайтбокс, форма заявки в Telegram/WhatsApp.
- Деплой на GitHub Pages через `.github/workflows/deploy.yml`.
- Логотип-эмблема (сгенерированная), кнопка «наверх», тёплый hero-текст.
