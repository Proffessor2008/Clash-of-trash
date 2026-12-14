# Деплой «Реакторной Арены»

Игра состоит из **двух частей**, и это определяет, что вообще можно развернуть:

| Часть | Что это | Где живёт |
|---|---|---|
| Клиент | `dist/index.html` — один файл со всей игрой (canvas, React, стили) | любой статический хостинг: GitHub Pages, Layero, nginx, S3 |
| Сервер | Node.js: аккаунты, матчмейкинг, друзья, авторитетный бой по WebSocket | только там, где есть Node 24 и WebSocket |

Отсюда три сценария:

1. **Всё на одном Node-сервере** — рекомендуется, работает всё.
2. **Только статика** (GitHub Pages, Layero) — работают режимы «В бой» (с ботом) и «2 игрока на одном экране». Кнопка «Онлайн» будет ругаться на соединение: сервера на статике нет.
3. **Статика на Pages + сервер отдельно** — работает всё, но нужно прописать адрес сервера при сборке.

---

## 0. Что переносить в репозиторий

В репозиторий попадает **только исходный код**. Всё, что создаётся командами сборки,
устанавливается пакетным менеджером или является локальными данными, не коммитится.

### Обязательно

| Путь | Зачем |
|---|---|
| `package.json`, `package-lock.json` | зависимости и воспроизводимая сборка клиента (`npm ci`) |
| `index.html`, `vite.config.ts`, `tsconfig.json` | сборка клиента |
| `src/` | весь клиент и игровой движок |
| `server/package.json`, `server/package-lock.json`, `server/tsconfig.json` | сборка и запуск сервера |
| `server/src/` | API, WebSocket, PostgreSQL/SQLite, авторитетная симуляция |
| `.gitignore` | чтобы `node_modules`, `dist` и `.env` не попали в коммит |
| `.env.example` | шаблон переменных (без секретов) |

### По желанию

| Путь | Зачем |
|---|---|
| `server/test/` | интеграционные тесты (нужны при доработках, не для запуска) |
| `docs/` | инструкции по деплою, онлайну и балансу |
| `README.md` | быстрый старт |
| `.github/workflows/pages.yml` | авто-деплой клиента на GitHub Pages |
| `tools/` | headless-симулятор баланса, скриншот-тесты, E2E-скрипты (только для разработки) |

### Не переносить

| Путь | Почему |
|---|---|
| `node_modules/`, `server/node_modules/` | ставятся `npm ci` при сборке |
| `dist/`, `server/dist/` | создаются `npm run build` и `npm run server:build` |
| `server/data/` (`arena.db`, `-wal`, `-shm`) | локальная база SQLite — данные, а не код |
| `.tmp/`, `.shots/`, `.sim-build/`, `.npm-cache/`, `build.log` | временные артефакты разработки |
| `.env` и любые файлы с паролями | секреты задаются в панели хостинга |

Проверка перед первым коммитом:

```powershell
git init
git add .
git status --short        # не должно быть node_modules/, dist/, server/data/, .env
git commit -m "arena: deployable source"
```

Если репозиторий не через git, а архивом, соберите staging-папку без мусора:

```powershell
robocopy . ..\arena-deploy /E /XD node_modules dist .tmp .shots .sim-build .npm-cache data /XF build.log .env
Compress-Archive -Path ..\arena-deploy\* -DestinationPath arena-deploy.zip
```

### Минимум под конкретный сценарий

- **Layero / Node-сервер**: всё из таблицы «Обязательно» (без `tools/`, `docs/` и тестов тоже
  заведётся, но тесты полезно держать в репозитории).
- **GitHub Pages**: `package.json`, `package-lock.json`, `index.html`, `vite.config.ts`,
  `tsconfig.json`, `src/`, `.github/workflows/pages.yml`. Папка `server/` не нужна.
- **Готовая статика без сборки**: только `dist/index.html`, полученный локально.

## 1. Сборка

Требования: **Node.js 24** (сервер использует встроенный `node:sqlite`), npm.

```powershell
git clone <ваш-репозиторий> arena
cd arena

npm ci                      # зависимости клиента
npm run build               # -> dist/index.html (single-file, ~590 КБ)

npm run server:install      # зависимости сервера (ws)
npm run server:build        # tsc -> server/dist
```

Проверить локально:

```powershell
npm run server:start        # http://127.0.0.1:8787 — отдаёт и клиент, и API
```

Откройте `http://127.0.0.1:8787` — должна открыться игра, а `/api/health` вернуть
`{"ok":true,"cards":20,...}`.

> **Windows:** если `npm run build` падает на `esbuild ... Access is denied`, антивирус
> не даёт esbuild удалить временный файл. Перенаправьте TEMP внутрь проекта:
> `$env:TEMP=(Resolve-Path .tmp).Path; $env:TMP=$env:TEMP`.

---

## 2. Вариант A — всё на одном сервере (рекомендуется)

Сервер сам раздаёт собранный клиент из `dist`, поэтому нужен один процесс.

### Переменные окружения

| Переменная | По умолчанию | Зачем |
|---|---|---|
| `PORT` | `8787` | порт HTTP/WebSocket |
| `HOST` | `0.0.0.0` | интерфейс прослушивания |
| `DATABASE_URL` | — | PostgreSQL вместо SQLite (Supabase transaction pooler, 6543) |
| `DIRECT_URL` | — | session pooler (5432) только для создания схемы |
| `PGSSL` | авто | `require` / `disable` / `prefer`; сертификат проверяется, откат на открытое соединение отключён |
| `PG_CA_PATH` | встроенный CA Supabase | путь к PEM-CA для не-Supabase PostgreSQL |
| `PG_TLS_INSECURE` | `0` | `1` — временно отключить проверку сертификата (не для production) |
| `PG_POOL_MAX` | `4` | размер пула; у Supabase session-пулер даёт всего 15 клиентов |
| `DB_PATH` | `server/data/arena.db` | файл SQLite; **должен лежать на постоянном диске** |
| `AUTH_SECRET` | — | обязателен в production, минимум 32 случайных символа; в dev без него создаётся эфемерный секрет |
| `CORS_ORIGINS` | известные домены проекта | Origin для CORS/WS через запятую |
| `TRUST_PROXY` | авто (Render) | `1` — доверять `X-Forwarded-For` от reverse proxy |
| `RATE_LIMIT_ENABLED` | `1` | `0` — только для тестов |
| `STATIC_DIR` | `dist` | папка со собранным клиентом |
| `MATCH_WINDOW_MS` | `10000` | окно поиска живого соперника |
| `RECONNECT_GRACE_MS` | `25000` | сколько держать место в бою после обрыва |
| `TOKEN_TTL_MS` | 30 дней | срок жизни токена |
| `INVITE_TTL_MS` | `30000` | жизнь приглашения на дружеский бой |
| `QUEUE_TICK_MS` | `250` | шаг матчмейкера |

Запуск:

```bash
AUTH_SECRET="$(openssl rand -hex 32)" DB_PATH=/var/lib/arena/arena.db STATIC_DIR=/srv/arena/dist PORT=8787 node server/dist/server/src/index.js
```

### systemd (пример)

```ini
[Unit]
Description=Reactor Arena
After=network.target

[Service]
WorkingDirectory=/srv/arena
Environment=AUTH_SECRET=СМЕНИТЕ_МЕНЯ
Environment=DB_PATH=/var/lib/arena/arena.db
Environment=STATIC_DIR=/srv/arena/dist
ExecStart=/usr/bin/node server/dist/server/src/index.js
Restart=always

[Install]
WantedBy=multi-user.target
```

### nginx + HTTPS + WebSocket

```nginx
server {
  listen 443 ssl http2;
  server_name arena.example.com;

  ssl_certificate     /etc/letsencrypt/live/arena.example.com/fullchain.pem;
  ssl_certificate_key /etc/letsencrypt/live/arena.example.com/privkey.pem;

  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 3600s;   # долгие WebSocket-сессии
  }
}
```

### Docker

```dockerfile
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build && node node_modules/typescript/bin/tsc -p server/tsconfig.json
WORKDIR /app/server
RUN npm ci --ignore-scripts

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8787 HOST=0.0.0.0 DB_PATH=/data/arena.db STATIC_DIR=/app/dist
COPY --from=build /app/dist ./dist
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/server/node_modules ./server/node_modules
COPY --from=build /app/server/package.json ./server/package.json
VOLUME ["/data"]
EXPOSE 8787
CMD ["node", "server/dist/server/src/index.js"]
```

```bash
docker build -t arena .
docker run -d --name arena -p 8787:8787 \
  -v arena-data:/data \
  -e AUTH_SECRET=$(openssl rand -hex 32) \
  arena
```

> Docker-сборку я в этом окружении не запускал (Docker недоступен) — проверьте на своей машине.

### Render / Railway / Fly.io

Подходит любой хостинг, который умеет Node 24 и WebSocket:

- команда запуска: `node server/dist/server/src/index.js`;
- build command: `npm ci && npm run build && npm run server:install && npm run server:build`;
- **обязательно постоянный диск** для `DB_PATH`, иначе аккаунты и кубки обнулятся при редеплое;
- проверьте, что платформа не режет WebSocket: откройте сайт и посмотрите в DevTools → Network → WS,
  статус должен быть `101 Switching Protocols`.

---

## 3.1. База данных: SQLite или PostgreSQL (Supabase)

| Ситуация | Что выбрать |
|---|---|
| Локальная разработка, VPS с постоянным диском | **SQLite** — ничего настраивать не нужно |
| PaaS/Layero без постоянного диска, несколько инстансов, бэкапы | **PostgreSQL** (Supabase, Neon, Railway) |

Сервер выбирает бэкенд по `DATABASE_URL`: есть строка — PostgreSQL, нет — SQLite.

### Подключение Supabase

В панели Supabase: **Project Settings → Database → Connection string**. Нужны два адреса:

```env
# Transaction pooler, порт 6543 — рабочие запросы приложения (IPv4-only)
DATABASE_URL=postgresql://postgres.<ref>:<PASSWORD>@aws-0-eu-west-1.pooler.supabase.com:6543/postgres?pgbouncer=true
# Session pooler, порт 5432 — только создание схемы при старте
DIRECT_URL=postgresql://postgres.<ref>:<PASSWORD>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres
```

**Пароль храните только в переменных окружения хостинга** (или в локальном `.env`, который
в `.gitignore`). В репозиторий и в этот документ его вписывать нельзя. Шаблон переменных —
`.env.example`.

Что делает сервер при старте:

1. подключается к `DIRECT_URL` (если задан) и создаёт таблицы:
   `users, profiles, card_progress, decks, friendships, matches, invites`
   (`CREATE TABLE IF NOT EXISTS` — повторный запуск безопасен);
2. закрывает прямое соединение и работает через `DATABASE_URL` (пулер);
3. пишет в лог `[arena] persistence: PostgreSQL`.

Почему так: transaction pooler на 6543 не предназначен для DDL, а session pooler на 5432 —
предназначен. Приложение использует только простые запросы без именованных prepared statements,
поэтому с pgbouncer совместимо; регистрация выполняется в транзакции на одном соединении.

TLS включается автоматически для хостов `*.supabase.com/co/net` и при `sslmode=require`.
Сертификат проверяется (для Supabase используется встроенный `server/certs/supabase-prod-ca-2021.crt`),
откат на незашифрованное соединение отключён. Для своего CA задайте `PG_CA_PATH`, для
временной диагностики — `PG_TLS_INSECURE=1`.

### Лимиты и адреса Supabase

- **Session-пулер держит максимум 15 клиентов.** Если пул больше, при старте можно получить
  `EMAXCONNSESSION: max clients reached in session mode`. Поэтому `PG_POOL_MAX=4`
  (или `3`), а не 10.
- **Прямой хост** `db.<ref>.supabase.co` отдаётся **только по IPv6**. Он удобен локально
  (если у провайдера есть IPv6) и не подходит для площадок без IPv6 — там нужен пулер
  или платная IPv4-надстройка Supabase.
- При старте схема создаётся с **5 повторами** (пауза 1.5–7.5 с): пулер может кратко
  отказывать в DDL, когда его клиентский лимит занят. Если все попытки неудачны — в логе
  будет понятная ошибка с подсказкой.
- `EHOSTUNREACH` при старте означает, что **сеть хостинга не может достучаться до адреса БД**:
  проверьте, IPv4 это или IPv6, и доступен ли порт 6543/5432 с площадки. Это не ошибка кода.

Проверка после деплоя:

```bash
curl https://<домен>/api/health
# {"ok":true,"cards":20,"persistence":"postgres",...}
```

Если в ответе `"persistence":"sqlite"` — `DATABASE_URL` не попал в окружение процесса.

**Перенос старых данных из SQLite** автоматически не делается: база стартует пустой.
Если прогресс из локального файла нужен на сервере — это отдельный скрипт экспорта, скажите,
и я напишу импорт (пользователи, кубки, карты, колоды, друзья, история).

## 3.2. Вариант B — GitHub Pages (только офлайн)

Файл `.github/workflows/pages.yml` уже лежит в проекте: он собирает клиент и публикует `dist`.

1. Запушьте репозиторий на GitHub (ветка `main`).
2. **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Сделайте пуш (или Actions → «Deploy client to GitHub Pages» → Run workflow).
4. Через минуту игра откроется по адресу `https://<логин>.github.io/<репозиторий>/`.

Особенности:

- Клиент собирается в **один самодостаточный HTML**, поэтому подкаталог вида `/repo/`
  не ломает пути — `base` в `vite.config.ts` менять не нужно.
- **Pages не запускает Node**: «Онлайн», аккаунты и друзья работать не будут. Кнопки «В бой»
  и «2 игрока на одном экране» работают полностью, прогресс хранится в `localStorage`.
- Pages для приватного репозитория на бесплатном тарифе GitHub недоступен — репозиторий
  должен быть публичным либо нужен платный план.
- Если хотите онлайн, переходите к варианту C.

---

## 4. Вариант C — Pages (клиент) + сервер отдельно (онлайн)

Клиент на Pages, сервер — на любом Node-хостинге из варианта A.

1. **Разверните сервер** (вариант A) и получите HTTPS-адрес, например
   `https://arena-api.example.com` (`/api/health` должен отвечать).
2. В GitHub: **Settings → Secrets and variables → Actions → Variables** добавьте:
   - `VITE_API_BASE` = `https://arena-api.example.com`
   - `VITE_WS_URL` = `wss://arena-api.example.com/ws`
3. Перезапустите workflow Pages. Workflow передаёт эти переменные в `npm run build`,
   и адреса «запекаются» в бандл.
4. Откройте Pages-сайт, зарегистрируйтесь — запросы пойдут на ваш сервер.

Важные ограничения:

- **Только HTTPS**: Pages отдаётся по https, поэтому API должен быть https, а WebSocket — wss.
  Иначе браузер заблокирует запросы как mixed content.
- **CORS уже открыт** на сервере (`access-control-allow-origin: *`), дополнительная настройка не нужна.
- Если сервер тоже раздаёт клиент (`STATIC_DIR`), можно вообще не использовать Pages —
  один адрес проще.

### Правка адреса без пересборки

Клиент читает `window.__ARENA_CONFIG__` раньше, чем переменные сборки. Если нужно быстро
переключить адрес, откройте `dist/index.html` и вставьте **перед** тегом `<script type="module">`:

```html
<script>
  window.__ARENA_CONFIG__ = {
    apiBase: "https://arena-api.example.com",
    wsUrl: "wss://arena-api.example.com/ws"
  };
</script>
```

---

## 5. Layero

**Честно:** точный интерфейс Layero я не проверял. Ниже — универсальный сценарий; для Node-тарифа
используйте настройки из блока «Node-приложение на Layero».

### Layero: Node-приложение (клиент + API + WebSocket + PostgreSQL)

В панели Layero **три разных поля**, их нельзя путать:

| Поле | Значение |
|---|---|
| **Install / Build dependencies** | `npm ci --include=dev && npm run build && npm ci --prefix server --include=dev --ignore-scripts && npm run server:build` |
| **Build command** | оставить **пустым** (сборка уже выполнена на шаге Install) |
| **Start / Run command** | `node server/dist/server/src/index.js` |

Типичная ошибка: вписать `node server/dist/server/src/index.js` в **Build command**. Тогда
сервер запускается на этапе сборки, пытается подключиться к базе и деплой падает с
`EHOSTUNREACH` — при этом код и сборка тут ни при чём.

`--include=dev` обязателен: на некоторых платформах `NODE_ENV=production` на этапе сборки,
и без него не поставятся Vite и TypeScript.

**Node.js version: 24.** С Postgres путь `node:sqlite` не загружается, поэтому 22.x тоже
заведётся; на 22.x с SQLite нужен флаг `node --experimental-sqlite`.
**Переменные окружения** (панель Layero):
   - `DATABASE_URL` — transaction pooler Supabase (6543)
   - `DIRECT_URL` — session pooler Supabase (5432)
   - `AUTH_SECRET` — случайная строка (`openssl rand -hex 32`)
   - `STATIC_DIR=dist`
   - `PG_POOL_MAX=4` — у session-пулера всего 15 клиентов
   - `PORT` обычно выдаёт платформа сама; если нет — `8787`
   - опционально `PGSSL`, `MATCH_WINDOW_MS`, `RECONNECT_GRACE_MS`

**Health check**: `/api/health` должен вернуть `ok:true`, `persistence:"postgres"` и `db:"ok"`.
Если `db:"unavailable"` — сервер поднялся, но база недоступна; смотрите лог старта.
Код ответа при недоступной базе всё равно `200`: иначе health-check хостинга перезапускает живой
сервис при кратком сбое БД.

Убедитесь, что прокси пропускает **WebSocket upgrade** на `/ws`; если Layero даёт отдельный
домен для API — соберите статику с `VITE_API_BASE`/`VITE_WS_URL` (см. вариант 4).

### Render (альтернатива Layero)

Если Layero не подходит по сети или тарифу — в репозитории есть `render.yaml`:
**New → Blueprint** в Render, вставить `DATABASE_URL`/`DIRECT_URL` (pooler Supabase) и
нажать Apply. Подробно: [RENDER.md](RENDER.md).

### Layero: только статика (офлайн)

1. Соберите клиент: `npm run build` → получится один файл `dist/index.html`.
2. В панели создайте сайт/приложение типа **«Статический сайт»** (не PHP/Node).
3. Загрузите содержимое `dist/` **или** подключите Git-репозиторий с publish-каталогом `dist`.
   Через FTP/файловый менеджер достаточно положить один `index.html` в корень сайта.
4. Включите HTTPS (Let's Encrypt в панели) — без него онлайн всё равно не заработает.
5. Проверьте: главная должна открыть меню, «В бой» — запустить матч с ботом.

Что нужно уточнить в поддержке Layero, если хотите онлайн:

- поддерживается ли **Node.js 24**;
- разрешены ли **WebSocket**-соединения (некоторые прокси их режут);
- есть ли **постоянный диск** для SQLite;
- можно ли задать переменные окружения и команду запуска.

Если Node нет — используйте Layero для клиента и отдельный сервер (вариант C), прописав
`VITE_API_BASE`/`VITE_WS_URL` при сборке или через `window.__ARENA_CONFIG__`.

---

## 6. Проверка после деплоя

1. `GET https://<ваш-домен>/api/health` → `{"ok":true,"cards":20,...}`.
2. Главная страница открывает меню, «В бой» запускает матч.
3. «Онлайн» → регистрация → в шапке появляется ник и кубки.
4. Два браузера (или телефон + ПК): оба жмут «В бой» → попадают в один матч,
   юнит одного виден у другого.
5. DevTools → Network → WS: соединение `/ws` в статусе `101`, кадры `match.state` идут ~20 раз в секунду.
6. Перезапустите сервер и войдите снова — кубки и карты на месте (значит диск постоянный).

---

## 7. Обновление и бэкапы

- **Обновление**: `git pull && npm ci && npm run build && npm run server:install && npm run server:build`,
  затем перезапуск процесса. Миграции базы аддитивные (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE`
  под try/catch) — пересоздавать базу не нужно.
- **Бэкап**: остановите сервер (или используйте `sqlite3 arena.db ".backup backup.db"`) и скопируйте
  файл `DB_PATH`. Больше ничего состояния на сервере нет.
- Деплой статики (Pages/Layero) обновляется пересборкой и повторной публикацией `dist`.

---

## 8. Частые проблемы

| Симптом | Причина и решение |
|---|---|
| `esbuild ... Access is denied` при сборке | антивирус/права на TEMP (Windows). `$env:TEMP=(Resolve-Path .tmp).Path` |
| «Не удалось подключиться к серверу» в онлайне | клиент собран без адреса сервера (вариант B) — задайте `VITE_API_BASE`/`VITE_WS_URL` |
| Браузер пишет mixed content | Pages https + API http. Нужен https/wss |
| WS не подключается, в консоли 401 | истёк/отозван токен или не выдан одноразовый ticket; войдите заново |
| WS обрывается через 60 секунд | прокси режет upgrade: `proxy_read_timeout 3600s` и заголовки `Upgrade/Connection` |
| Аккаунты пропали после редеплоя | нет постоянного диска под `DB_PATH` |
| Страница 404 на Pages | публикуется не `dist`, либо Pages не включён в Settings → Pages |
| `node:sqlite` не найден | Node ниже 22.5; нужен Node 24 |
| `EHOSTUNREACH` при старте | сеть хостинга не видит адрес БД (IPv4/IPv6 или закрытый порт). Проверьте доступность 6543/5432 с площадки |
| `EMAXCONNSESSION: max clients reached` | у Supabase session-пулера лимит 15 клиентов: `PG_POOL_MAX=4`, лишние соединения закрыть |
| `db:"unavailable"` в /api/health | сервер работает, база недоступна: смотрите лог старта и лимиты пулера |
| В лобби пусто, хотя друзья есть | оба игрока должны быть в сети; статус обновляется по WebSocket |

---

## 9. Что где лежит

- `dist/index.html` — собранный клиент (один файл).
- `server/dist/server/src/index.js` — точка входа сервера.
- `server/src/config.ts` — все переменные окружения.
- `server/src/store.ts` — выбор бэкенда, интерфейс хранилища.
- `server/src/postgres.ts` — PostgreSQL/Supabase (TLS, пулер, схема, ping).
- `server/src/env.ts` — загрузка локального `.env` (в процесс-окружении приоритет выше).
- `server/src/db.ts` — SQLite для локальной разработки.
- `.env.example` — шаблон переменных (секреты не коммитятся).
- `.github/workflows/pages.yml` — авто-деплой клиента на GitHub Pages.
- `docs/ONLINE.md` — архитектура онлайна, протокол и статус.
- `docs/BALANCE.md` — баланс и замеры.
