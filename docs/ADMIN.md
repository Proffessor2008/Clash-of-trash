# Админ-панель и управление БД

На сервере реализованы **два взаимодополняющих инструмента**:

1. **Встроенная админ-панель** (`/admin.html`) — ежедневное администрирование игроков:
   поиск, баланс, кубки, подтверждение почты, бан/разбан, статистика, безопасный просмотр таблиц.
2. **Adminer** — полноценное управление PostgreSQL (SQL, дампы, импорт, схема), за секретным URL и Basic Auth.

В проекте нет Express: используется собственный лёгкий `node:http` роутер.
Модуль `registerAdmin` подключён к нему как обычный набор защищённых роутов, без новых фреймворков.

## 1. Встроенная панель

### Доступ

- URL: `https://trashmanal.ru/admin.html`
- API: `https://trashmanal.ru/api/admin/*`
- Авторизация API: заголовок `x-admin-key: <ADMIN_SECRET>`
- Ключ вводится в браузере и хранится в `sessionStorage`; «Выйти» очищает его.
- `ADMIN_SECRET` задаётся в `/opt/trashmanal/app/.env`. Если он не задан,
  `/api/admin/*` отвечает `503 admin_disabled`.
- Ключ и пароли в репозиторий не коммитятся; на сервере они лежат в `/root/admin-secret.txt`,
  пароль Basic Auth Adminer — в `/root/adminer-password.txt`.

Сгенерировать новый ключ и применить:

```bash
SECRET="$(openssl rand -hex 32)"
echo "$SECRET" > /root/admin-secret.txt
chmod 600 /root/admin-secret.txt
ENV_FILE=/opt/trashmanal/app/.env
sed -i '/^ADMIN_SECRET=/d' "$ENV_FILE"
printf 'ADMIN_SECRET=%s\n' "$SECRET" >> "$ENV_FILE"
chmod 600 "$ENV_FILE"
systemctl restart trashmanal
```

### API

| Метод | Путь | Назначение |
|---|---|---|
| GET | `/api/admin/stats` | всего игроков, новых за 24ч, активные бои/драфты, онлайн и WebSocket-сокеты |
| GET | `/api/admin/players?q=&page=&limit=` | поиск по ID, нику, e-mail, тегу; пагинация |
| GET | `/api/admin/players/:id` | один игрок |
| PATCH | `/api/admin/players/:id` | `coins`, `trophies`, `emailVerified`, `banned`, `banReason` |
| GET | `/api/admin/tables` | список разрешённых таблиц и колонок |
| GET | `/api/admin/tables/:table?limit=&offset=` | последние записи |

Особенности:
- `x-admin-key` сравнивается через SHA-256 + `crypto.timingSafeEqual` (одинаковая длина буферов).
- Rate-limit: 120 запросов/мин на IP, неудачные попытки ключа — 10 за 10 минут.
- Бан требует непустую причину (до 500 символов). При бане `token_version` увеличивается,
  все старые JWT становятся недействительными, WebSocket-сокеты игрока закрываются.
  Вход, регистрация, verify и resend для забаненного аккаунта заблокированы.
- Браузер таблиц работает по белому списку таблиц/колонок; `pass_hash` и
  `verify_code_hash` не отдаются, произвольный SQL через API невозможен.
- Все значения передаются в SQL как bind-параметры (`$1, $2...` в PostgreSQL;
  `?` в SQLite); идентификаторы таблиц/колонок берутся только из статического whitelist.

### Проверка API

```bash
ADMIN_KEY="$(cat /root/admin-secret.txt)"
curl -sS -H "x-admin-key: $ADMIN_KEY" https://trashmanal.ru/api/admin/stats
```

## 2. Adminer

Установлены только `php-fpm` и `php-pgsql` (PHP 8.5), без Apache.
Adminer лежит в `/var/www/adminer/index.php`, владелец `www-data`.
Порт 80/443 остаётся за nginx; основной Node-прокси и WebSocket не затронуты.

### Установка (что выполнено на сервере)

```bash
export DEBIAN_FRONTEND=noninteractive
apt-get install -y php-fpm php-pgsql
mkdir -p /var/www/adminer
curl -fsSL https://www.adminer.org/latest.php -o /var/www/adminer/index.php
chown -R www-data:www-data /var/www/adminer
chmod 644 /var/www/adminer/index.php

# Basic Auth (без установки Apache2; openssl есть в системе)
PASS="$(openssl rand -base64 18)"
echo "$PASS" > /root/adminer-password.txt
chmod 600 /root/adminer-password.txt
HASH="$(openssl passwd -apr1 "$PASS")"
printf 'adminer:%s\n' "$HASH" > /etc/nginx/.htpasswd_adminer
chown root:www-data /etc/nginx/.htpasswd_adminer
chmod 640 /etc/nginx/.htpasswd_adminer

# Лимиты импорта дампов
PHP_INI=/etc/php/8.5/fpm/php.ini
sed -i -E 's/^;?\s*upload_max_filesize\s*=.*/upload_max_filesize = 80M/' "$PHP_INI"
sed -i -E 's/^;?\s*post_max_size\s*=.*/post_max_size = 90M/' "$PHP_INI"
sed -i -E 's/^;?\s*memory_limit\s*=.*/memory_limit = 256M/' "$PHP_INI"
sed -i -E 's/^;?\s*max_execution_time\s*=.*/max_execution_time = 300/' "$PHP_INI"
sed -i -E 's/^;?\s*max_input_time\s*=.*/max_input_time = 300/' "$PHP_INI"
systemctl enable --now php8.5-fpm
systemctl restart php8.5-fpm
```

Сокет PHP-FPM: Ubuntu создаёт стабильный симлинк `/run/php/php-fpm.sock`
(реальный — `/run/php/php8.5-fpm.sock`). Nginx использует `/run/php/php-fpm.sock`.

### Nginx-фрагмент (внутри HTTPS server-блока)

Секретный путь в репозитории не публикуется; в рабочем конфиге он находится в
`/etc/nginx/sites-available/trashmanal`.

```nginx
location = /<SECRET_PATH> {
    return 301 /<SECRET_PATH>/;
}

location ^~ /<SECRET_PATH>/ {
    auth_basic "Trash Manal DB";
    auth_basic_user_file /etc/nginx/.htpasswd_adminer;
    client_max_body_size 100m;
    include fastcgi_params;
    fastcgi_param SCRIPT_FILENAME /var/www/adminer/index.php;
    fastcgi_param SCRIPT_NAME /<SECRET_PATH>/index.php;
    fastcgi_param DOCUMENT_ROOT /var/www/adminer;
    fastcgi_pass unix:/run/php/php-fpm.sock;
    fastcgi_read_timeout 300s;
    fastcgi_send_timeout 300s;
}
```

Важно: `location /` с проксированием на Node и WebSocket должен остаться ниже/рядом без изменений;
все запросы к `/api/*` и `/ws` идут в Node, а запросы к секретному префиксу — в Adminer.

### Вход в Adminer

Откройте секретный URL, введите Basic Auth (логин `adminer`, пароль из
`/root/adminer-password.txt`), затем подключение к БД:

- System: **PostgreSQL**
- Server: `127.0.0.1`
- Username: `trashmanal`
- Password: `cat /root/trashmanal-db.pass`
- Database: `trashmanal`

## Диагностика и частые ошибки

| Симптом | Причина / решение |
|---|---|
| `502 Bad Gateway` на Adminer | `php8.5-fpm` не запущен или сокет не совпадает: `systemctl status php8.5-fpm`, `ls -l /run/php/`, `nginx -t`, `systemctl reload nginx`. |
| `403 Forbidden` | Basic Auth не передан/неверный; проверьте `curl -u adminer:<pass>`; файл `/etc/nginx/.htpasswd_adminer` должен быть доступен `www-data` (640 root:www-data), хеш — `$apr1$`. |
| `404` на Adminer | Неверный секретный путь или location не попал в активный конфиг: проверьте `nginx -T` и `systemctl reload nginx`. |
| `413 Request Entity Too Large` | Увеличьте `client_max_body_size` в Adminer-location (сейчас 100m) — глобальный лимит игры 2m не трогайте. |
| `500` / пустая страница Adminer | Смотрите `journalctl -u php8.5-fpm -n 50` и `tail /var/log/nginx/error.log`; проверьте `php -m | grep pgsql`. |
| Adminer не подключается к БД | Проверьте `pg_isready -h 127.0.0.1`, пароль из `/root/trashmanal-db.pass`, драйвер PostgreSQL; локальный PostgreSQL слушает только localhost. |
| API `401 invalid_admin_key` | Неверный `x-admin-key`; сверьте с `/root/admin-secret.txt`. Частые ошибки блокируются на 10 минут. |
| API `503 admin_disabled` | `ADMIN_SECRET` отсутствует в `.env` или сервис не перезапущен: `systemctl restart trashmanal`. |
| `429 rate_limited` | Слишком много запросов/неудачных попыток ключа; подождите или перезапустите сервис (счётчик в памяти). |
| Страница админки не обновляется | После изменения `admin.html` нужен rebuild/деплой; CSP-хэши инлайн-скрипта и стиля пересчитываются при старте Node. |

## Безопасность

- Не публикуйте `ADMIN_SECRET`, пароль Basic Auth, пароль БД и секретный URL в открытых источниках.
  Репозиторий проекта публичный — эти значения хранятся только на сервере.
- Для Adminer рекомендуется дополнительно ограничить доступ по IP или временно отключать location.
- После первого входа смените сгенерированные пароли; для Basic Auth:
  `printf 'adminer:%s\n' "$(openssl passwd -apr1 'НОВЫЙ_ПАРОЛЬ')" > /etc/nginx/.htpasswd_adminer && systemctl reload nginx`.
- Пароль БД и .env доступны только root/trashmanal; не добавляйте их в git.
- Adminer имеет полный доступ к БД, включая DROP/TRUNCATE: используйте ежедневные бэкапы
  `/opt/trashmanal/backups` (14 дней) перед массовыми операциями.
