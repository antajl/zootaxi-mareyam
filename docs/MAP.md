---
title: Docs Map — Agent Router
description: Единая навигация по документации ZooTaxi Mareyam. Задача → один файл.
confidence: stable
verified: 2026-12-29
---

# MAP — куда смотреть

**Правило:** `AGENTS.md` → этот файл → **один** целевой документ/скилл. Не искать правду в git history и не перечитывать всё подряд.

## Задача → файл

| Задача | Читать |
|--------|--------|
| Факты о сервисе, тон, каналы, отзывы | [invariants/service.md](invariants/service.md) |
| Дизайн, порядок секций, вёрстка, анимации, шапка, hero | [invariants/ui-site.md](invariants/ui-site.md) |
| Сборка, деплой, SSOT-данные (даты/отзывы/тарифы) | [invariants/ops.md](invariants/ops.md) |
| Тексты, фото, контакты, отзывы на странице | [.agents/skills/zootaxi-content/SKILL.md](../.agents/skills/zootaxi-content/SKILL.md) |
| Калькулятор, тарифы, календарь занятых дней | [.agents/skills/zootaxi-pricing-calendar/SKILL.md](../.agents/skills/zootaxi-pricing-calendar/SKILL.md) |
| Чеклист перед публикацией на домен | [.agents/skills/zootaxi-release/SKILL.md](../.agents/skills/zootaxi-release/SKILL.md) |
| Любая дизайн/вёрстка-задача | [.devin/skills/zootaxi-design/SKILL.md](../.devin/skills/zootaxi-design/SKILL.md) |
| Архитектурные решения (почему так) | [decisions/](decisions/) |

## Прод-факты (проверено 2026-12-29)

| Факт | Значение |
|------|----------|
| Package manager | **yarn@1.22.22** |
| Публичный сайт | Статика Vite → **Yandex Object Storage** (`deploy-yandex.yml`, push в `main`); GitHub Pages — резерв |
| Стек | Vanilla HTML/CSS/ES-модули, без фреймворков и бэкенда |
| Файлы | `index.html` + `styles.css` + `script.js` + `js/*` + `sticker.html` (утилита) |
| SSOT данных | `busy-dates.js`, `reviews-data.js` |
| Dev | `yarn dev` → Vite `:5280` |
