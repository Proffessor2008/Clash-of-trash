# Деплой на TimeWeb — trashmanal.ru

Продакшен перенесён с Render/Supabase на облачный сервер TimeWeb.

## Сервер

- IP: `45.9.122.238`, SSH: `root@45.9.122.238` — новый продакшен.
- Старый сервер `186.246.29.25` оставлен холодным резервом: `trashmanal.service`,
  автодеплой и бэкап-таймер на нём остановлены/отключены, данные сохранены.
- ОС: Ubuntu 26.04, Node.js 22, PostgreSQL 18, nginx 1.28
- Домен: `trashmanal.ru`, `www.trashmanal.ru` → A-запись `45.9.122.238`
- HTTPS: Let's Encrypt, автопродление `certbot.timer`
- Firewall: nftables + fail2ban (UFW отключён); открыты только 22, 80, 443
- PostgreSQL слушает только `127.0.0.1:5432`; Node — только `127.0.0.1:8787`

## Компоненты

| Что | Где |
|---|---|
| Код приложения | `/opt/trashmanal/app` |
| Переменные окружения | `/opt/trashmanal/app/.env` (600, владелец `trashmanal`) |
| systemd-сервис приложения | `trashmanal.service` |
| Автодеплой | `trashmanal-deploy.timer` + `/opt/trashmanal/deploy.sh` |
| Ежедневный бэкап БД | `trashmanal-backup.timer` + `/opt/trashmanal/backup-db.sh` |
| Бэкапы | `/opt/trashmanal/backups/` (14 дней) |
| nginx | `/etc/nginx/sites-available/trashmanal` |
| Пароль БД | `/root/trashmanal-db.pass` (600) |

Рантайм-БД: локальный PostgreSQL, `DATABASE_URL=postgresql://trashmanal:***@127.0.0.1:5432/trashmanal`.
Исходные данные перенесены из Supabase (`--schema=public`, 14 таблиц, 11 пользователей).

## Автодеплой

Таймер проверяет `origin/main` каждые 60 секунд. При новом коммите:
`git fetch → git reset --hard origin/main → npm ci (root и server) → npm run server:build → npm run build → restart trashmanal → health-check`.
Если сборка падает — репозиторий откатывается на предыдущий коммит.

```bash
# Ручной запуск
systemctl start trashmanal-deploy.service
journalctl -u trashmanal-deploy.service -n 50 --no-pager

# Состояние
systemctl status trashmanal
journalctl -u trashmanal -f
curl -sS https://trashmanal.ru/api/health
```

## Бэкап и восстановление БД

```bash
# Создать внеплановый бэкап
systemctl start trashmanal-backup.service

# Восстановить из дампа
DB_PASS="$(cat /root/trashmanal-db.pass)"
PGPASSWORD="$DB_PASS" pg_restore -h 127.0.0.1 -U trashmanal -d trashmanal --clean --if-exists /opt/trashmanal/backups/trashmanal-YYYYMMDD-HHMMSS.dump
```

## Переключение и старый Render

- APK `3.2` (versionCode 5) загружает `https://trashmanal.ru`; старый APK `3.1` загружает Render.
- Пока старый Render/APK используется, его данные уходят в Supabase и **не попадают** в локальную БД.
  После распространения APK 3.2 и остановки Render переключение завершено.
- Для финального слияния данных, созданных на Render после переноса, нужен повторный дамп
  изменённых записей из Supabase и импорт в локальную БД.

## DNS

У регистратора reg.ru должны быть записи:

```
trashmanal.ru      A  45.9.122.238
www.trashmanal.ru  A  45.9.122.238
```

Сертификат уже выпущен для обоих имён; после смены DNS он продолжит продлеваться автоматически.

## Проверки после деплоя

```bash
curl -sS https://trashmanal.ru/api/health
# {"ok":true,...,"persistence":"postgres","db":"ok","mail":"notisend",...}

curl -sSI -H 'Origin: https://trashmanal.ru' https://trashmanal.ru/api/health
# access-control-allow-origin: https://trashmanal.ru
```

## Безопасность

- Пароли и ключи передавались в переписке/на скриншотах: смените root-пароль SSH,
  перевыпустите ключ NotiSend и пароль приложения Yandex, затем обновите `.env`.
- Файлы `/root/clash-of-trash.env`, `/root/app-db.sql`, `/root/trashmanal-db.pass`
  содержат секреты/данные — доступ только root.
