---
title: Ops — сборка, деплой, релиз
domain: ops
description: Команды, GitHub Pages деплой, правила работы с датами/отзывами как источниками данных.
---

# Ops — сборка, деплой, данные

> Читать вместе с [AGENTS.md](../../AGENTS.md) и скиллами [.agents/skills/zootaxi-release/SKILL.md](../../.agents/skills/zootaxi-release/SKILL.md), [.agents/skills/zootaxi-pricing-calendar/SKILL.md](../../.agents/skills/zootaxi-pricing-calendar/SKILL.md).

---

## Архитектура

- **Публичный сайт:** чистый статический Vite-билд (`dist/`), хостинг — **GitHub Pages** (`.github/workflows/deploy.yml`, триггер — push в `main`). Никаких серверных БД и рантаймов.
- **Multi-page:** `index.html` (сайт) + `sticker.html` (внутренняя утилита-генератор наклейки/QR, не для публикации как страница).
- **Package manager:** строго `yarn@1.22.22` (не npm).
- **Вся логика клиентская** в `script.js` (~1.2k строк) + `styles.css` (~2.9k строк) — осознанный vanilla-монолит без фреймворков.
- **`script.js` отвечает за:** калькулятор стоимости, календарь свободных/занятых дат (`BUSY_DATES`), секционный скролл, галерейную и отзывную rAF-ленты, лайтбокс, копирование контактов, формирование заявки в мессенджер.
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
- **Secrets в GitHub repo** (нужны для deploy-yandex): `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (статический ключ сервисного аккаунта Yandex Cloud), `S3_BUCKET` (имя бакета).
- **Ручная настройка в Yandex Cloud (один раз):**
  1. Биллинг-аккаунт + каталог (folder).
  2. Bucket с именем = будущий домен или любым; публичный доступ на чтение.
  3. Static website hosting: index-документ `index.html`, error-документ `404.html` (workflow продублирует это сам).
  4. Сервисный аккаунт с ролью `storage.editor` на каталог + статический access key.
  5. URL сайта: `https://<bucket>.website.yandexcloud.net`.
- Push в `main` = автодеплой на Yandex Cloud. **Push только по явному запросу владельца.**
- Перед релизом — чеклист [.agents/skills/zootaxi-release/SKILL.md](../../.agents/skills/zootaxi-release/SKILL.md): заглушки, SEO/OG, `yarn build`, проверка 1280×800 и 390×844, `sticker.html` (дефолтный URL → домен).
- Временные артефакты в корне (`logo-variants.html`, `header-shots*/`) в деплой не должны попадать — проверить `.gitignore`/`publicDir` при чистке.
