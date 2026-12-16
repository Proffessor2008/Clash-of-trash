# Trash Manal

**Прод:** https://trashmanal.ru

Кибер-фэнтезийная карточная арена в реальном времени: 3-минутные дуэли, 31 карта с анимированными SVG-моделями,
башни и Цитадель, бот с двумя уровнями сложности, полноценный онлайн с аккаунтами,
матчмейкингом и друзьями, а также сундуки с картами и монетами.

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

Деплой на TimeWeb (trashmanal.ru, автодеплой, БД): [docs/DEPLOYMENT_TIMEWEB.md](docs/DEPLOYMENT_TIMEWEB.md).

Админ-панель и Adminer (управление игроками и БД): [docs/ADMIN.md](docs/ADMIN.md).

Производительность и аудит узких мест: [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

Фаервол сервера (nftables + fail2ban): [docs/FIREWALL.md](docs/FIREWALL.md).

Подтверждение e-mail, NotiSend/Gmail SMTP: [docs/EMAIL_VERIFICATION.md](docs/EMAIL_VERIFICATION.md).

PWA и сборка Android APK/AAB: [docs/ANDROID_APK.md](docs/ANDROID_APK.md)
(manifest, service worker и иконки уже в репозитории).

Нативная WebView-обёртка Capacitor с полноэкранным загрузочным экраном:
[docs/ANDROID_CAPACITOR.md](docs/ANDROID_CAPACITOR.md).

Собрать всё и запустить одним процессом:

```powershell
npm run build
npm run server:build
npm run server:start         # клиент + API + WebSocket на одном порту
```

## Проверка

```powershell
npm run server:test          # интеграционные тесты SQLite/PostgreSQL, HUD и тренировки

# баланс: сборка и прогоны headless-симулятора
npm run sim:audit            # эталоны, бюджеты статов, пороги, матрица контр
npm run sim:duel             # 18 дуэльных контрактов
npm run sim:matchups         # 1v1: все боевые карты против всех
npm run sim:2v2              # 2v2: пары из пула архетипов
npm run sim:matrix           # 9 колод × 20 боёв на пару
npm run sim:live -- "http://127.0.0.1:8787/api/balance/cards?mode=ranked&days=30" 500 200
                             # live-аудит 45–55% / 25% по серверной телеметрии
npm run sim:crossbow         # регрессия: Арбалет не переключается на вторую башню
```

## Документация

- [docs/DEPLOY.md](docs/DEPLOY.md) — деплой: один сервер, GitHub Pages, Layero, Docker, nginx.
- [docs/ONLINE.md](docs/ONLINE.md) — архитектура онлайна, протокол, статус реализации.
- [docs/MODES_2V2_TRAINING.md](docs/MODES_2V2_TRAINING.md) — концепция и план реализации
  режимов 2×2 и «Тренировка» без кубков.
- [docs/CHESTS.md](docs/CHESTS.md) — сундуки: 4 слота, бонус дня, тиры, шансы, API и анти-абьюз.
- [docs/FRIENDLY_DRAFTS.md](docs/FRIENDLY_DRAFTS.md) — дружеские режимы «Драфт» и «Мегавыбор».
- [docs/BALANCE.md](docs/BALANCE.md) — математическая модель баланса, эталоны, пороги,
  матрица контр и замеры симулятора.
- [docs/TELEMETRY.md](docs/TELEMETRY.md) — серверная телеметрия карт: win rate, use rate,
  crown share, таблица `card_telemetry` и `GET /api/balance/cards`.
- [docs/CARD_AUDIT_2026-12-13.md](docs/CARD_AUDIT_2026-12-13.md) — полный аудит 31 карты
  по live-телеметрии, 600 случайным матчам и 1v1-матрице.
- [docs/WITCH_PLAN.md](docs/WITCH_PLAN.md) — план внедрения и баланс Некромантки
  (аналог Ведьмы), плюс геометрический фикс Арбалета: башни отодвинуты, 270 дальности.
- [docs/DRAKE_PLAN.md](docs/DRAKE_PLAN.md) — Дракончик: воздушный сплэшер,
  аналог Baby Dragon, 3 эл., 350 HP, 75/1.2, splash 36; реализован в коде.
- [docs/HEAVY_PLAN.md](docs/HEAVY_PLAN.md) — Гелиос (inferno, лучевая башня с разгоном)
  и Гиперион-V (rocket, 6 эл., 780 урона, R65, 1.8с до боковой башни — время зависит от дистанции); реализованы в коде.
- [docs/DESANT_PLAN.md](docs/DESANT_PLAN.md) — Десант (аналог Goblin Barrel):
  3 эл., 3 дрона через 1.6с, деплой в любую точку; реализован в коде.
- [docs/FORTRESS_PLAN.md](docs/FORTRESS_PLAN.md) — Клык (3 эл., наземная пушка)
  и Кратер (4 эл., наземная бомбардировка со сплэшем 60); реализованы в коде.
- [docs/ICEBREAKER_PLAN.md](docs/ICEBREAKER_PLAN.md) — Ледокол (2 эл., танк-приманка,
  только здания, взрыв 40 + замедление 2с на 65%); реализован в коде.
- [docs/STORM_PLAN.md](docs/STORM_PLAN.md) — Штурмовики (5 эл., 5 независимых юнитов,
  скорость 45.5) и Молот/Таран (4 эл., 300 + 2 Штурмовика; 2 и при смерти); реализованы.
- [docs/MELEE_SIGHT.md](docs/MELEE_SIGHT.md) — эффективный обзор всех юнитов ближнего боя 190;
  исправлен перехват цели у центральной линии.
- [docs/LANE_TARGETING.md](docs/LANE_TARGETING.md) — после разрушения боковой башни юниты
  идут по своей стороне к цитадели, а не к оставшейся башне.

## Структура

```
src/game/     движок, карты, ИИ, арены, прогрессия, рендер
src/net/      клиентский слой сети: API, WebSocket, снапшоты
src/components/ UI: колода, арены, онлайн-лобби, аватары
server/src/   API + WebSocket + авторитетная симуляция
tools/sim/    headless-симулятор и эксперименты по балансу
docs/         документация
```
