---
title: Ops — сборка, деплой, релиз
domain: ops
description: Команды, GitHub Pages деплой, правила работы с датами/отзывами как источниками данных.
---

# Ops — сборка, деплой, данные

> Читать вместе с [AGENTS.md](../../AGENTS.md) и скиллами [.agents/skills/zootaxi-release/SKILL.md](../../.agents/skills/zootaxi-release/SKILL.md), [.agents/skills/zootaxi-pricing-calendar/SKILL.md](../../.agents/skills/zootaxi-pricing-calendar/SKILL.md).

---

## Архитектура

- **Публичный сайт:** чистый статический Vite-билд (`dist/`), основной хостинг — **Yandex Object Storage** (`.github/workflows/deploy-yandex.yml`, триггер — push в `main`), резерв — GitHub Pages (`.github/workflows/deploy.yml`). Никаких серверных БД и рантаймов.
- **Multi-page:** `index.html` (сайт) + `sticker.html` (внутренняя утилита-генератор наклейки/QR, не для публикации как страница).
- **Package manager:** строго `yarn@1.22.22` (не npm).
- **Логика клиентская** в `script.js` + модулях `js/` (`config.js`, `carousels.js`, `snap-scroll.js`, dev-only `calendar-admin.js`) и `styles.css` — без фреймворков.
- **Модули отвечают за:** калькулятор стоимости, календарь свободных/занятых дат (`BUSY_DATES`), секционный скролл (`js/snap-scroll.js`), галерейную и отзывную rAF-ленты (`js/carousels.js`), динамические счётчики отзывов (`js/config.js`), лайтбокс, копирование контактов, мягкую валидацию и формирование заявки в мессенджер.
- **`vite.config.js`** — multi-page сборка (index + sticker).

## Источники данных (SSOT)

| Данные | Файл | Примечание |
|--------|------|------------|
| Занятые даты | `busy-dates.js` (`BUSY_DATES`, `YYYY-MM-DD`) | В dev-режиме админ-панель метит даты и сохраняет файл через File System Access API; в прод не попадает |
| Отзывы | `reviews-data.js` (`PROFI_REVIEWS` 36, `AVITO_REVIEWS` 2) | `plus: true` = «5 с плюсом» на Профи.ру |
| Тарифы калькулятора | `script.js` + описание в `index.html` | База 1200 ₽, 38/32/26 ₽/км по диапазонам — см. zootaxi-pricing-calendar |

## Деплой и релиз

- **Хостинг: Yandex Object Storage** (статический сайт, free tier: 1 ГБ + 100k GET + 100 ГБ трафика/мес — наш сайт ~4.6 МБ, запас огромный).
- **CI:** `.github/workflows/deploy-yandex.yml` — на push в `main`: `yarn build` → `aws s3 sync` в бакет (`/assets/` — кэш 1 день, остальное — `no-cache`; `sticker.html` не деплоится). Проверено по паттерну CoursingStats `deploy.yml`.
- **GitHub Pages** (`.github/workflows/deploy.yml`) — оставлен как резерв/зеркало; при желании отключить в Settings → Pages.
- **Secrets в GitHub repo** (уже настроены): `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (статический ключ сервисного аккаунта `zootaxi-deploy`, роль `storage.editor` на каталог), `S3_BUCKET` = `zootaxi-mariyam`.
- **Yandex Cloud (настроено 2026-12-18 через `yc` CLI):** бакет `zootaxi-mariyam` (STANDARD, public read), static website `index.html`/`404.html`, SA `zootaxi-deploy` (`ajekdcejb27t32f00c06`). Сайт: `https://zootaxi-mariyam.website.yandexcloud.net`.
- **DNS:** пока дефолтный `*.website.yandexcloud.net`; свой домен — отдельная задача (A/ALIAS на бакет + сертификат).
- Push в `main` = автодеплой на Yandex Cloud. **Push только по явному запросу владельца.**
- Перед релизом — чеклист [.agents/skills/zootaxi-release/SKILL.md](../../.agents/skills/zootaxi-release/SKILL.md): заглушки, SEO/OG, `yarn build`, проверка 1280×800 и 390×844, `sticker.html` (дефолтный URL → домен).
- Временные артефакты (`header-shots*/`, `logo-variants.html`) удалены из корня и остаются в `.gitignore`.
- **SEO:** `public/robots.txt` + `public/sitemap.xml`, `canonical`, абсолютные `og:image`/`twitter:image`, JSON-LD (`LocalBusiness` + `FAQPage`) в `index.html`.
- **Аналитика:** слот для кода Яндекс.Метрики отмечен комментарием в `<head>` `index.html` (вставить после привязки своего домена).
