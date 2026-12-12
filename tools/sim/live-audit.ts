import type { CardTelemetryEntry, CardTelemetryReport } from '../../server/src/telemetry';

/**
 * Live balance audit: reads the server aggregate and applies the 45-55 / 25% rules.
 *
 *   node .sim-build/tools/sim/live-audit.js [url] [minMatches] [minCardMatches]
 *
 * Defaults: http://127.0.0.1:8787/api/balance/cards?mode=ranked&days=30, 500, 200.
 * Exit code 1 means at least one card is outside the corridor on a big enough sample.
 */

const DEFAULT_URL = 'http://127.0.0.1:8787/api/balance/cards?mode=ranked&days=30';
const WIN_MIN = 45;
const WIN_MAX = 55;
const USE_MAX = 25;

function pct(value: number | null): string {
  return value === null ? '  —  ' : value.toFixed(1).padStart(5) + '%';
}

function statusOf(card: CardTelemetryEntry, minCardMatches: number): 'PASS' | 'FAIL' | 'SKIP' {
  if (card.matches < minCardMatches) return 'SKIP';
  const winBad = card.winRate !== null && (card.winRate < WIN_MIN || card.winRate > WIN_MAX);
  const useBad = card.useRate !== null && card.useRate > USE_MAX;
  return winBad || useBad ? 'FAIL' : 'PASS';
}

async function main(): Promise<void> {
  const url = process.argv[2] ?? DEFAULT_URL;
  const minMatches = Number(process.argv[3] ?? 500);
  const minCardMatches = Number(process.argv[4] ?? 200);

  const response = await fetch(url);
  if (!response.ok) {
    console.error('HTTP ' + response.status + ' from ' + url);
    process.exitCode = 1;
    return;
  }
  const report = (await response.json()) as CardTelemetryReport;

  const shownUrl = url.length > 120 ? url.slice(0, 117) + '...' : url;
  console.log('LIVE BALANCE AUDIT — ' + shownUrl);
  console.log(
    'mode=' +
      report.mode +
      ' days=' +
      report.days +
      ' since=' +
      report.since +
      ' matches=' +
      report.sample.matches +
      ' side-decks=' +
      report.sample.sideDecks
  );
  console.log('rule: win rate ' + WIN_MIN + '-' + WIN_MAX + '%, use rate <= ' + USE_MAX + '%');
  if (report.sample.matches < minMatches) {
    console.warn(
      'WARNING: sample ' + report.sample.matches + ' < ' + minMatches + ' matches; verdicts are preliminary'
    );
  }
  console.log('');
  console.log('card        cost  matches   win%   use%   crown%  status');

  const failures: string[] = [];
  let pass = 0;
  let skip = 0;
  for (const card of report.cards) {
    const status = statusOf(card, minCardMatches);
    if (status === 'PASS') pass++;
    if (status === 'SKIP') skip++;
    if (status === 'FAIL') {
      failures.push(
        card.cardId +
          ': win ' +
          (card.winRate === null ? 'n/a' : card.winRate.toFixed(1) + '%') +
          ', use ' +
          (card.useRate === null ? 'n/a' : card.useRate.toFixed(1) + '%')
      );
    }
    console.log(
      card.cardId.padEnd(11) +
        String(card.cost).padStart(4) +
        String(card.matches).padStart(8) +
        '  ' +
        pct(card.winRate) +
        ' ' +
        pct(card.useRate) +
        '  ' +
        pct(card.crownShare) +
        '  ' +
        status
    );
  }

  console.log('');
  console.log('pass ' + pass + ', fail ' + failures.length + ', skip ' + skip + ' (min card sample ' + minCardMatches + ')');
  if (failures.length) {
    console.log('');
    console.log('OUT OF CORRIDOR:');
    for (const failure of failures) console.log('  - ' + failure);
    process.exitCode = 1;
  } else {
    console.log('✓ all cards with enough data are inside 45-55% win rate and <=25% use rate');
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
