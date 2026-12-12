# Реакторная Арена

Кибер-фэнтезийная карточная арена в реальном времени: 3-минутные дуэли, 20 карт,
башни и Цитадель, бот с двумя уровнями сложности и полноценный онлайн с аккаунтами,
матчмейкингом и друзьями.

## Стек

- **Клиент**: React 19 + TypeScript + Vite 7 + Tailwind 4, canvas-рендер, сборка в один HTML-файл.
- **Сервер**: Node 24, `node:http`, `node:sqlite`, `ws`; авторитетная симуляция боя тем же движком.
- **Тесты**: интеграционные сценарии сервера + headless-симулятор баланса.

## Быстрый старт

```powershell
npm ci
npm run dev                  # клиент на http://127.0.0.1:5173 (проксирует API на 8787)

# во втором терминале:
npm run server:install
npm run server:build
npm run server:start         # http://127.0.0.1:8787
```

Данные хранятся в SQLite-файле. Для продакшна без постоянного диска задайте
`DATABASE_URL` (PostgreSQL/Supabase) — сервер сам создаст схему и переключится на неё.
Шаблон переменных: [.env.example](.env.example).

Аудит баланса и ИИ: [docs/AUDIT.md](docs/AUDIT.md).

Деплой: [docs/DEPLOY.md](docs/DEPLOY.md) (VPS, Pages, Layero, Render), для Render —
готовый [render.yaml](render.yaml) и [docs/RENDER.md](docs/RENDER.md).

Собрать всё и запустить одним процессом:

```powershell
npm run build
npm run server:build
npm run server:start         # клиент + API + WebSocket на одном порту
```

## Проверка

```powershell
npm run server:test          # 13 интеграционных тестов
node .sim-build/tools/sim/duel.js      # контракты контр (после сборки симуляторов)
```

## Документация

- [docs/DEPLOY.md](docs/DEPLOY.md) — деплой: один сервер, GitHub Pages, Layero, Docker, nginx.
- [docs/ONLINE.md](docs/ONLINE.md) — архитектура онлайна, протокол, статус реализации.
- [docs/BALANCE.md](docs/BALANCE.md) — ростер, контры, замеры и правила баланса.

## Структура

```
src/game/     движок, карты, ИИ, арены, прогрессия, рендер
src/net/      клиентский слой сети: API, WebSocket, снапшоты
src/components/ UI: колода, арены, онлайн-лобби, аватары
server/src/   API + WebSocket + авторитетная симуляция
tools/sim/    headless-симулятор и эксперименты по балансу
docs/         документация
```
