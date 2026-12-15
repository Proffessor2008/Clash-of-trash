# Подтверждение e-mail

Новые аккаунты создаются неподтверждёнными и получают 6-значный код на почту.
Войти в игру можно только после ввода кода.

## Как это работает

1. `POST /api/auth/register` создаёт пользователя с `email_verified = 0`,
   генерирует 6-значный код, сохраняет **HMAC-SHA256 хеш** кода и срок жизни 15 минут.
2. Сервер отправляет письмо через **NotiSend HTTP API (HTTPS 443)** — это работает на Render.
   Дополнительно поддержаны Brevo HTTP и SMTP (Yandex/Gmail/Mail.ru) для хостингов, где SMTP не заблокирован.
3. Ответ регистрации: `{ "verificationRequired": true, "email": "..." }` — токена ещё нет.
4. `POST /api/auth/verify` с `{ email, code }` проверяет код, срок и число попыток;
   при успехе ставит `email_verified = 1` и возвращает обычную сессию.
5. `POST /api/auth/resend` повторно отправляет код (не чаще раза в 60 секунд).

## Настройка почты на Render

Render блокирует исходящие соединения на SMTP-порты 465/587 — это подтверждено
`ETIMEDOUT` на обоих портах и логом Render «Connection timeout». Поэтому Yandex/Gmail SMTP
на Render работать не будет; нужен HTTP API (порт 443).

### Вариант 1: NotiSend (рекомендуется)

1. В ЛК NotiSend откройте **Автоматизация → API и SMTP** и скопируйте API-ключ.
2. Убедитесь, что отправитель (например, `Abdulla-000@yandex.ru`) подтверждён в NotiSend.
3. В Render → Environment добавьте:
   - `NOTISEND_API_KEY` — API-ключ NotiSend;
   - опционально `NOTISEND_FROM` — `Trash Manal <Abdulla-000@yandex.ru>`.
4. Отправитель по умолчанию: `NOTISEND_FROM` → `YANDEX_USER` → `GMAIL_USER` → `MAIL_FROM`.
5. Сервер отправляет POST на `https://api.notisend.ru/v1/email/messages` с заголовком
   `Authorization: Bearer <ключ>`. `YANDEX_USER`/`YANDEX_PASS` при этом не нужны.
6. Проверьте `/api/health`: должно быть `"mail":"notisend"`, а `mailError` — отсутствовать.
7. Если ваш IP ограничен со стороны РКН, задайте `NOTISEND_API_URL=https://api-reserve.msndr.net/v1`.

### Вариант 2: Brevo (HTTPS)

1. Зарегистрируйтесь на brevo.com.
2. В **Senders & IP → Senders** добавьте и подтвердите адрес отправителя.
3. Создайте API key в **SMTP & API → API Keys**.
4. На Render добавьте `BREVO_API_KEY` и `MAIL_FROM`.
5. При наличии `NOTISEND_API_KEY` приоритет у NotiSend; иначе выбирается Brevo.

### Вариант 3: SMTP (только вне Render)

1. Яндекс: `YANDEX_USER` + `YANDEX_PASS` (пароль приложения из Яндекс ID), `smtp.yandex.ru:465`.
2. Gmail: `GMAIL_USER` + `GMAIL_PASS` (App Password того же Google-аккаунта), `smtp.gmail.com:465`.
3. Mail.ru поддерживается автоматически по домену.
4. Адрес From принудительно совпадает с логином, чтобы провайдер не отклонил письмо.

Приоритет провайдеров: **NotiSend → Brevo → Yandex SMTP → Gmail/SMTP**.

### Диагностика

- В логах старта: `[arena] mail provider: NotiSend HTTP`, `Brevo HTTP` или `Yandex SMTP smtp.yandex.ru:465 secure=true`.
- `GET /api/health` после неудачной отправки показывает `mailError: { provider, code, at }`:
  - `NOTISEND_401` — неверный API-ключ; `NOTISEND_402` — недостаточно средств/лимит;
  - `NOTISEND_400` / `NOTISEND_422` — неверные поля или неподтверждённый отправитель;
  - `NOTISEND_429` — превышен лимит отправки;
  - `BREVO_xxx` — ошибка HTTP API Brevo;
  - `EAUTH` / `SMTP_535` — неверный пароль приложения;
  - `ETIMEDOUT` / `ESOCKET` / `ECONNECTION` — SMTP-порт заблокирован хостингом.
- «Сервер не отвечает» при регистрации означает таймаут; аккаунт и код уже созданы,
  поэтому после исправления настроек нажмите «Отправить код ещё раз».
- Если почтовый провайдер не настроен, регистрация вернёт `503 mail_unavailable`.
- API-ключ или пароль, опубликованные в чате/на скриншоте, считаются скомпрометированными —
  перевыпустите их и обновите переменные Render.

## API

| Метод | Путь | Тело | Ответ |
|---|---|---|---|
| POST | `/api/auth/register` | email, nick, password | `{ verificationRequired: true, email }` или сессия (если проверка выключена) |
| POST | `/api/auth/login` | email, password | сессия или `403 email_not_verified` |
| POST | `/api/auth/verify` | email, code | сессия или `400 invalid_code` / `code_expired` |
| POST | `/api/auth/resend` | email | `{ ok: true }` или `429 resend_too_soon` |

## Безопасность

- Код не хранится в открытом виде: только HMAC с `AUTH_SECRET`.
- Срок жизни 15 минут, не более 5 попыток ввода, повторная отправка не чаще 60 секунд.
- Лимиты по IP и e-mail на регистрацию, вход, подтверждение и повторную отправку.
- Подтверждённый аккаунт нельзя получить через `/verify` без пароля: повторный вызов возвращает 409.
- Существующие аккаунты при миграции получают `email_verified = 1` и не теряют доступ.
- Неподтверждённая почта при повторной регистрации с верным паролем получает новый код.
- Для локальных тестов проверку можно отключить: `EMAIL_VERIFICATION=0`.

## Тесты

`server/test/verification.test.ts` проверяет регистрацию, блокировку входа, неверный код,
повторную отправку, замену кода, истечение срока, повторную регистрацию, выбор провайдера
и формат запроса NotiSend.
