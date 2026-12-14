# Деплой на Render

Render подходит для этой игры лучше Layero: есть исходящий IPv4 (значит доступен Supabase
pooler), поддержка WebSocket и отдельные поля build/start.

В репозитории лежит `render.yaml` — Blueprint, по которому Render сам создаёт сервис.

## Шаги

1. Зарегистрируйтесь на [render.com](https://render.com) через GitHub.
2. **New → Blueprint** → выберите репозиторий `Proffessor2008/Clash-of-trash`.
3. Render прочитает `render.yaml` и попросит значения для двух переменных:
   - `DATABASE_URL` — **transaction pooler** Supabase, порт **6543**
     (`postgresql://postgres.<ref>:<пароль>@...pooler.supabase.com:6543/postgres?pgbouncer=true`);
   - `DIRECT_URL` — **session pooler** Supabase, порт **5432**.
   Прямой хост `db.<ref>.supabase.co` **не подходит**: он IPv6-only.
4. Нажмите **Apply** и дождитесь сборки (3–5 минут).
5. Откройте `https://<имя-сервиса>.onrender.com` — там уже клиент и API.

## Что задаёт render.yaml

| Параметр | Значение |
|---|---|
| Регион | `frankfurt` (ближе всего к Supabase eu-west-1) |
| План | `free` |
| Build | `npm ci --include=dev && npm run build && npm ci --prefix server --include=dev --ignore-scripts && npm run server:build` |
| Start | `node server/dist/server/src/index.js` |
| Health check | `/api/health` |
| `NODE_VERSION` | `22.18.0` |
| `STATIC_DIR` | `dist` |
| `PG_POOL_MAX` | `4` (у session-пулера Supabase лимит 15 клиентов) |
| `AUTH_SECRET` | генерируется Render автоматически |
| `DATABASE_URL`, `DIRECT_URL` | вводятся в панели, в репозитории их нет |

`PORT` Render передаёт сам, сервер его читает. WebSocket на Render работает; клиент на https
автоматически использует `wss://<домен>/ws`.

## Проверка

В логах сервиса:

```
[arena] persistence: PostgreSQL
[arena] API + WS listening on http://0.0.0.0:<port> (db: postgres)
```

В браузере:

```
https://<сервис>.onrender.com/api/health
{"ok":true,"cards":20,"persistence":"postgres","db":"ok",...}
```

Дальше: зарегистрируйтесь в игре, сыграйте бой с ботом, проверьте, что кубки сохранились после
перезагрузки страницы.

## Особенности бесплатного плана

- Сервис **засыпает через ~15 минут** без запросов. Первый запрос после сна — 30–60 секунд.
- Пока сервис спит, WebSocket-соединения рвутся; клиент переподключается сам.
- Постоянного диска нет — и не нужно: данные в Supabase.
- 750 часов в месяц на один бесплатный сервис.

## Если что-то пошло не так

| Симптом | Решение |
|---|---|
| `EMAXCONNSESSION: max clients reached` | `PG_POOL_MAX=4`, подождать пару минут, пока пулер отпустит старые сессии |
| Старт падает с ошибкой TLS/сертификата | Проверьте системное время и CA. Для Supabase должен использоваться встроенный `server/certs/supabase-prod-ca-2021.crt` (он есть в репозитории) или `PG_CA_PATH`. Откат на незашифрованное соединение намеренно отключён; `PG_TLS_INSECURE=1` допустим только для временной диагностики |
| `db:"unavailable"` в health | сервис жив, но база недоступна: проверьте `DATABASE_URL`/`DIRECT_URL` и статус проекта Supabase |
| Сборка падает на `npm ci` | `package-lock.json` рассинхронизирован с `package.json` — обновите lock локально |
| 502/503 сразу после деплоя | бесплатный сервис просыпается, подождите минуту |
