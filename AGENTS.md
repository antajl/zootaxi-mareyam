# AGENTS.md — AI Agent Entry Point & Invariant Router

> Start here → **[docs/MAP.md](docs/MAP.md)** (задача → файл). Правила доменов живут в **[docs/invariants/](docs/invariants/)**. Код — источник правды.

## Quick Links

- [docs/MAP.md](docs/MAP.md) — навигатор «задача → шпаргалка»
- [docs/invariants/service.md](docs/invariants/service.md) — факты о сервисе, тон, каналы
- [docs/invariants/ui-site.md](docs/invariants/ui-site.md) — дизайн-система, порядок секций, тех. решения
- [docs/invariants/ops.md](docs/invariants/ops.md) — сборка, деплой, SSOT-данные
- [docs/decisions/](docs/decisions/) — архитектурные решения (ADR)
- `.agents/skills/*/SKILL.md` — контент, тарифы/календарь, релиз
- `.devin/skills/zootaxi-design/SKILL.md` — дизайн-система и anti-slop правила

## Core Principles

- **ponytail**: простейшее рабочее решение (YAGNI, stdlib first, минимум кода/зависимостей).
- **unslop / zootaxi-design**: чистый крафт без AI-мусора; дизайн-задачи — через проектный скилл.
- **verification-before-completion**: `yarn build` + визуальная проверка обязательны перед отчётом.
- **incremental-implementation**: тонкие вертикальные срезы с проверкой каждого шага.
- **file-budget**: `index.html`/`styles.css`/`script.js` — осознанный vanilla-монолит; при росте >~1500 строк на файл декомпозировать, не плодить новые.

## Fundamental Architecture Facts

| Факт | Значение |
|------|----------|
| **Public site** | Чистый статический Vite-билд → **Yandex Object Storage** (`deploy-yandex.yml`, push в `main`); GitHub Pages — резерв |
| **Package manager** | Строго **yarn@1.22.22** (не npm) |
| **Стек** | Vanilla HTML/CSS/JS, multi-page (`index.html` + `sticker.html`), без бэкенда и БД |
| **SSOT данных** | `busy-dates.js` (`BUSY_DATES`), `reviews-data.js` (`PROFI_REVIEWS`/`AVITO_REVIEWS`) |
| **Dev** | `yarn dev` → Vite `:5173`; `yarn build` → `dist/`; `yarn preview` → просмотр сборки |
| **Дизайн** | Палитра/шрифты/порядок секций — [invariants/ui-site.md](docs/invariants/ui-site.md) + `.devin/skills/zootaxi-design` |

## Universal Forbidden Rules

- **ZERO эмодзи** на сайте, в коде и git-коммитах (иконки — inline SVG, `stroke-width: 1.75`, `currentColor`).
- **Нет авто-push:** коммиты только локальные. Push в `main` = автодеплой на GitHub Pages — только по прямому явному запросу.
- **Никаких выдуманных фактов:** контакты, ссылки на соцсети, отзывы, тарифы, даты — только из [invariants/service.md](docs/invariants/service.md) и подтверждённые владельцем.
- **Мессенджер MAX не добавлять.**
- **Не ломать механику:** snap-скролл секций, rAF-ленты (галерея/отзывы), `prefers-reduced-motion`, drag только мышью в галерее.
- **Заглушки помечать** до замены на реальные данные (телефон, username, фото, домен в `sticker.html`).
- **Нет фреймворков/бэкенда/серверных БД** без явной причины и согласования.
- **Нет `Co-Authored-By`** и коммитов от бот-аккаунтов.

## Critical Commands

```bash
yarn dev        # Vite dev-сервер :5173 (с админ-панелью дат)
yarn build      # Продакшн-сборка в dist/ (index.html + sticker.html)
yarn preview    # Локальный просмотр собранной версии
```

## UI & Visual Verification Router (авто-выбор, минимум достаточного)

| Тип задачи | Инструмент |
|---|---|
| Логика, калькулятор, календарь, данные | `yarn build` (+ `yarn dev` для ручной проверки) |
| Вёрстка, стили, новый блок, mobile | `yarn dev` + скриншоты **1280×800** и **390×844** (chrome-devtools / agent-desktop MCP): нет гориз. скролла, работает snap-скролл |
| Доступность | `a11y-debugging` (Lighthouse, tap-targets ≥44px, контраст ≥4.5:1) |
| Скорость / LCP | `debug-optimize-lcp` (hero-фото — не lazy, `fetchpriority`) |
| Дизайн-аудит / редизайн | Сначала `zootaxi-design`; глубокое ревью — `impeccable` (`critique`/`audit`/`polish`); AI-мусор — `unslop` |
| Новые UI-паттерны (диалоги, якоря, scroll-анимации) | `modern-web-guidance` (`npx modern-web-guidance search "<query>"`) — ДО написания кода |

## Протокол «Лёрн и коммит» (строго локально, без push)

1. **Learn:** извлечь новые правила/решения/фиксы (проблема → решение → файлы):
   - факты о сервисе, тон, контакты → [docs/invariants/service.md](docs/invariants/service.md);
   - UI, порядок секций, механика → [docs/invariants/ui-site.md](docs/invariants/ui-site.md);
   - архитектурные решения «почему так» → [docs/decisions/](docs/decisions/) (новый ADR);
   - ops/данные → [docs/invariants/ops.md](docs/invariants/ops.md);
   - **не раздувать `AGENTS.md`** — сюда только глобальные архитектурные изменения.
2. **Verify:** `git status` + `git diff` (без мусора и `console.log`), `yarn build` без ошибок.
3. **Atomic Commits:** разбить на атомарные Conventional Commits на английском (`feat|fix|docs|refactor|perf: ...`, lowercase, imperative, без точки, без эмодзи, без союза `and`). Для документации — `docs(learn): ...`. Вывести отчёт-квитанцию.
4. **Push Protocol:** только по прямому запросу «пуш» / «git push». Помнить: push в `main` публикует сайт.

## External Sources

Соседние репозитории владельца (брать факты/решения по необходимости, не тащить код без причины):

- `D:\Site\Personal` — личная база знаний (данные о Мариям, собаках, имуществе/машине, контакты, локальные скиллы в `.agents`).
- `D:\Site\CoursingStats` — боевой проект владельца; отсюда взят паттерн документации (`docs/MAP.md`, `docs/invariants/`, `docs/decisions/`, протокол «Лёрн и коммит»).

Персональные данные и контакты из личной базы перед публикацией перепроверять с владельцем.

## Done When

| Область | Критерий |
|---------|----------|
| **Вёрстка / стили / скрипты** | `yarn build` без ошибок + проверка в браузере 1280×800 и 390×844 |
| **Контент / факты** | Сверено с [invariants/service.md](docs/invariants/service.md), без выдуманных данных |
| **Дизайн** | Прошёл чеклист [.devin/skills/zootaxi-design](.devin/skills/zootaxi-design/SKILL.md) |
| **Релиз** | Чеклист [.agents/skills/zootaxi-release](.agents/skills/zootaxi-release/SKILL.md) |
| **Документация** | Инварианты в `docs/invariants/`, `AGENTS.md` < 12 КБ |
