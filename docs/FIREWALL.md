# Firewall на TimeWeb (nftables + fail2ban)

Сервер: `186.246.29.25`, Ubuntu 26.04.

## Что установлено

- **nftables 1.1.6** — основной фаервол, таблица `inet trashmanal_fw`.
- **fail2ban 1.1.0** — защита SSH, действие `nftables-multiport` (отдельная таблица `f2b-table`).
- **UFW отключён** и убран из автозагрузки; не включайте его обратно, иначе появятся две конкурирующие таблицы.

Файлы:
- `/etc/nftables.conf` — правила (600, root);
- `/etc/fail2ban/jail.local` — джейл `sshd`;
- `/root/fw-backup/` — снимок UFW и правил до переключения;
- `/root/fw-fallback.sh` — аварийный возврат на UFW (по таймеру на 180 с при применении, сейчас таймер остановлен).

## Политика

Входящий трафик по умолчанию **drop**, исходящий — accept, forward — drop.

Разрешено:
- loopback;
- established/related соединения;
- ICMPv4 (destination-unreachable, time-exceeded, parameter-problem, echo-request);
- ICMPv6 (neighbor discovery, PMTU, диагностика);
- TCP 22 (SSH) — не более 12 новых подключений/мин, burst 20 пакетов;
- TCP 80/443 (nginx);
- TCP 10050 (Zabbix agent) **только** с 92.53.116.12, 92.53.116.111, 92.53.116.119;
- остальное дропается и логируется с rate-limit 5/мин (prefix `trashmanal-fw-drop:`).

## nftables

`/etc/nftables.conf`:

```nft
#!/usr/sbin/nft -f

table inet trashmanal_fw
delete table inet trashmanal_fw

table inet trashmanal_fw {
    chain input {
        type filter hook input priority filter; policy drop;

        iif "lo" accept
        ct state established,related accept
        ct state invalid counter drop

        ip protocol icmp icmp type { destination-unreachable, time-exceeded, parameter-problem, echo-request } accept
        meta l4proto ipv6-icmp accept

        tcp dport 22 ct state new limit rate 12/minute burst 20 packets accept
        tcp dport { 80, 443 } accept
        tcp dport 10050 ip saddr { 92.53.116.12, 92.53.116.111, 92.53.116.119 } accept

        limit rate 5/minute log prefix "trashmanal-fw-drop: " level info
        counter drop
    }

    chain forward {
        type filter hook forward priority filter; policy drop;
        ct state established,related accept
    }

    chain output {
        type filter hook output priority filter; policy accept;
    }
}
```

Перезагрузка правил не затрагивает таблицу fail2ban (проверено: забаненный IP сохраняется):

```bash
nft -c -f /etc/nftables.conf
systemctl reload nftables
nft list table inet trashmanal_fw
```

## fail2ban

`/etc/fail2ban/jail.local`:

```ini
[DEFAULT]
backend = auto
banaction = nftables-multiport
banaction_allports = nftables-allports
ignoreip = 127.0.0.1/8 ::1
bantime = 1h
findtime = 10m
maxretry = 5
bantime.increment = true
bantime.factor = 2
bantime.maxtime = 1w

[sshd]
enabled = true
port = ssh
filter = sshd
logpath = /var/log/auth.log
maxretry = 4
findtime = 10m
bantime = 1h
```

Проверка:

```bash
fail2ban-client status sshd
fail2ban-client set sshd banip 203.0.113.10   # тестовый IP
nft list ruleset | grep 203.0.113.10
fail2ban-client set sshd unbanip 203.0.113.10
```

## Аварийный откат

```bash
/root/fw-fallback.sh
```

Скрипт сбрасывает nftables, включает UFW и отключает автозагрузку nftables. Снимок UFW: `/root/fw-backup/ufw-status.txt`, `user.rules`, `user6.rules`.

## Проверка после настройки

- Новое SSH-подключение — проходит.
- `https://trashmanal.ru/api/health` — 200.
- Порт 10050 с постороннего IP — недоступен.
- Порты 8787 и 5432 наружу не слушают (только 127.0.0.1).
- `ufw status` → inactive; `systemctl is-enabled nftables fail2ban` → enabled.
- Fail2ban обнаруживает неудачные попытки `sshd-session` и применяет бан через nftables.

## Рекомендации по SSH

Сейчас вход root по паролю включён (пароль передавался в переписке). Fail2ban защищает от перебора, но лучше:
1. Добавить SSH-ключ в `/root/.ssh/authorized_keys`.
2. Проверить вход по ключу в отдельной сессии.
3. После этого отключить `PasswordAuthentication` / `PermitRootLogin` в `/etc/ssh/sshd_config.d/` и перезапустить `ssh`.
4. Сменить root-пароль, если он где-либо публиковался.
