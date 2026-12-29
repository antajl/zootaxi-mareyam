# ЗооТакси с Мариям

Статичный одностраничный сайт личного зоотакси Мариям (vanilla HTML + CSS + ES-модули, сборка Vite без фреймворков и бэкенда).

- **Прод:** `https://zootaxi-mariyam.website.yandexcloud.net/` (Yandex Object Storage, `.github/workflows/deploy-yandex.yml`)
- **Резерв:** GitHub Pages (`.github/workflows/deploy.yml`)
- **Документация и инварианты:** начните с [AGENTS.md](AGENTS.md) и [docs/MAP.md](docs/MAP.md)

## Команды

```bash
yarn dev        # Vite dev-сервер :5280 (с inline-админкой дат внутри #calendar)
yarn build      # Продакшн-сборка в dist/ (index.html + sticker.html)
yarn preview    # Локальный просмотр сборки
```

## Данные и структура

- `index.html` — основная страница (все секции, SEO/OG, JSON-LD)
- `sticker.html` — внутренняя утилита генерации QR-наклейки (не публикуется в S3)
- `script.js` + `js/` (`config.js`, `carousels.js`, `snap-scroll.js`, `calendar-admin.js`) — логика сайта
- `styles.css` — стили и адаптив (десктоп + мобильный 1 блок = 1 экран)
- `busy-dates.js` — список занятых дат (`BUSY_DATES`)
- `reviews-data.js` — отзывы с Профи.ру и Авито (счётчики на сайте считаются автоматически)
- `public/assets/` — оптимизированные WebP-изображения, `og-preview.jpg` и иконки
