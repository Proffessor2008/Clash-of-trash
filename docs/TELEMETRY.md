# Серверная телеметрия карт

Данные для аудита баланса собираются на авторитетном сервере, а не на клиенте. Каждый
серверный бой (ranked и friendly) после завершения пишет строку на каждую карту каждой
колоды. Отдельная таблица `card_telemetry` — это и есть вход для правила 45–55% и 25% use rate.

## Что пишется

| Таблица | Зерно | Назначение |
|---|---|---|
| `card_telemetry` | карта + UTC-день + режим | матчи, победы, поражения, ничьи, розыгрыши, эликсир, короны |
| `balance_samples` | UTC-день + режим | знаменатель: матчи и side-decks для use rate |

Одна строка `card_telemetry` обновляется upsert-ом, поэтому таблица не растёт от каждого
розыгрыша: за день на карту в режиме максимум одна строка.

### `card_telemetry`

| Колонка | Смысл |
|---|---|
| `card_id` | id карты (`fighter`, `orb`, …) |
| `day` | UTC-день, `YYYY-MM-DD` |
| `mode` | `ranked` / `friendly` / `bot` |
| `matches` | сколько player-deck'ов с этой картой сыграно (зеркало считается дважды) |
| `wins` / `losses` / `draws` | исходы этих deck'ов |
| `plays` | сколько раз карту реально разыграли |
| `elixir` | суммарно потрачено эликсира на карту |
| `crowns` / `opponent_crowns` | короны стороны с картой и её соперника |
| `updated_at` | время последнего обновления |

### `balance_samples`

| Колонка | Смысл |
|---|---|
| `matches` | число завершённых матчей |
| `side_decks` | число player-deck'ов: `2 × matches` для ranked/friendly |

## Формулы

```
use rate   = matches / side_decks × 100
win rate   = wins / (wins + losses) × 100      // ничьи не входят в знаменатель
crown share= crowns / (crowns + opponent_crowns) × 100
avg plays  = plays / matches
avg elixir = elixir / matches
```

Порог `use rate ≤ 25%`: если карту берут в более чем четверти колод — это кандидат на
нерф/пересмотр, даже если win rate в норме. `win rate` считается по решённым играм; ничьи
хранятся отдельно (`draws`), чтобы не размывать процент.

## Поток данных

```
GameEngine.tryPlayCard
  └─ player.stats.byCard[cardId] { plays, elixir }
Battle.finish
  └─ BattleResult { winner, crowns, blueStats, redStats, decks }
Hub.endBattle
  └─ buildCardTelemetryRows(sides, day, mode)
  └─ repo.recordCardTelemetry(rows, sample)   // одна транзакция
       ├─ card_telemetry   (upsert + накопление)
       └─ balance_samples  (upsert + накопление)
```

## API

Публичный агрегат без PII:

```http
GET /api/balance/cards?mode=ranked&days=7
```

- `mode`: `ranked` (по умолчанию), `friendly`, `bot`, `all`;
- `days`: 1–90, по умолчанию 7.

Пример ответа:

```json
{
  "mode": "ranked",
  "days": 7,
  "since": "2026-12-06",
  "sample": { "matches": 120, "sideDecks": 240 },
  "cards": [
    {
      "cardId": "fighter",
      "name": "Страж",
      "cost": 3,
      "role": "troop",
      "matches": 150,
      "wins": 78,
      "losses": 66,
      "draws": 6,
      "plays": 640,
      "elixir": 1920,
      "crowns": 201,
      "opponentCrowns": 188,
      "winRate": 54.2,
      "useRate": 62.5,
      "crownShare": 51.7,
      "avgPlays": 4.27,
      "avgElixir": 12.8
    }
  ]
}
```

Карты без данных тоже возвращаются: `matches = 0`, `winRate = null`, `useRate = null`.
Это удобно для аудита — видно, что карту вообще не берут.

## Что не пишется

- **bot-result** (`POST /api/match/bot-result`): результат приходит с клиента, его нельзя
  использовать для баланса. Бот-матчи в `card_telemetry` не попадают.
- **локальные бои** в браузере и headless-симулятор: у них нет серверного `Battle`.
- **attract/menu**: это не матч.

Запись телеметрии — best-effort: если хранилище недоступно, бой всё равно завершается и
игрок получает `match.end`. Потеря одной строки не должна ломать матч.

Если позже понадобится аналитика бот-меты, для неё нужен отдельный `source`-колонка и
пометка `client_reported`, чтобы не смешивать с авторитетными данными.

## Аудит

1. Накопить **1000+ решённых игр на карту** (или 1000 матчей на режим).
2. Выгрузить `/api/balance/cards?mode=ranked&days=30` или прогнать авто-аудит:

   ```powershell
   npm run sim:live -- "http://127.0.0.1:8787/api/balance/cards?mode=ranked&days=30" 500 200
   ```

   Аргументы: URL, минимум матчей на режим, минимум матчей на карту. Скрипт сам применяет
   правило 45–55% / 25% и падает с кодом 1 при нарушении.
3. Для каждой карты проверить:
   - `winRate` в **45–55%**;
   - `useRate` не выше **25%**;
   - `matches` достаточно для вывода (мало матчей — не менять карту).
4. Если карта вышла за коридор — менять **скорость атаки (0.1–0.2 с) или дальность**,
   затем повторить `npm run sim:audit` и `npm run sim:duel`.
5. HP/урон менять только с пересчётом порогов в `src/game/balance.ts`.

### SQL для ручной проверки (SQLite)

```sql
SELECT card_id, SUM(matches) AS matches, SUM(wins) AS wins, SUM(losses) AS losses
FROM card_telemetry
WHERE mode = 'ranked' AND day >= date('now', '-30 day')
GROUP BY card_id
ORDER BY matches DESC;
```

```sql
SELECT (SELECT SUM(side_decks) FROM balance_samples
        WHERE mode = 'ranked' AND day >= date('now', '-30 day')) AS side_decks;
```

## Ретеншн

Автоочистки нет: строки маленькие (31 карта × 2 режима × день). При необходимости:

```sql
DELETE FROM card_telemetry WHERE day < date('now', '-180 day');
DELETE FROM balance_samples WHERE day < date('now', '-180 day');
```

Индекс `idx_card_telemetry_day (day, mode)` уже создан в обеих схемах.

## Проверки

- `server/test/integration.test.ts`: после PvP-матча `/api/balance/cards` отдаёт строки,
  use rate в 0–100, `matches = wins + losses + draws`.
- `server/test/postgres.test.ts`: upsert в PostgreSQL накапливает, а не перезаписывает;
  агрегат считает win rate/use rate/crown share.
