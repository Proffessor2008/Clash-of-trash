import { BALANCE_RULES, COUNTER_MATRIX, checkBreakpointScaling, checkCounterMatrix, checkLevelStep, checkReferenceLock, getBreakpoints, getStatBudget } from '../../src/game/balance';
import { CARDS, CARD_ORDER, TOWER_CONFIG } from '../../src/game/constants';
import { getScaledCardStats } from '../../src/game/progression';
import type { CardId } from '../../src/game/types';

/**
 * Аудит баланса: статические контракты, которые не зависят от ИИ и рендера.
 * Запуск: node .sim-build/tools/sim/balance-audit.js
 * Падает с кодом 1, если нарушен эталон, порог, масштабирование или матрица контр.
 */

const issues: string[] = [];
const warnings: string[] = [];

function line(char = '─'): string {
  return char.repeat(78);
}

function section(title: string): void {
  console.log('\n' + line());
  console.log(title);
  console.log(line());
}

function main(): void {
  console.log('BALANCE AUDIT — Trash Manal');
  console.log(
    'Модель: VP = HP/10 + DPS/10 + лечение/10 + взрыв/10; ожидание = ' +
      BALANCE_RULES.valuePerElixir +
      ' × cost^' +
      BALANCE_RULES.costExponent
  );

  section('1. Эталонные карты (зафиксированы)');
  const referenceIssues = checkReferenceLock();
  issues.push(...referenceIssues);
  for (const id of ['fighter', 'archer', 'swarm', 'orb'] as CardId[]) {
    const c = CARDS[id];
    console.log(
      '  ' +
        id.padEnd(8) +
        ' ' +
        String(c.cost).padStart(2) +
        ' эл. · ' +
        (c.hp ? c.hp + ' HP' : '') +
        (c.damage ? ' · ' + c.damage + ' урона' : '') +
        (c.attackInterval ? ' / ' + c.attackInterval + 'с' : '') +
        (c.spellRadius ? ' · R' + c.spellRadius : '')
    );
  }
  console.log(referenceIssues.length === 0 ? '  ✓ эталоны совпадают с контрактом' : '  ✗ эталоны изменены');

  section('2. Бюджет статов (войска, допустимый коридор 0.75–1.25)');
  console.log('  карта        эл.  боевая ценность  ожидание  индекс  множители');
  for (const id of CARD_ORDER) {
    const b = getStatBudget(id);
    if (!b.auditable) continue;
    const flag = b.index < BALANCE_RULES.budgetBand.min || b.index > BALANCE_RULES.budgetBand.max;
    if (flag) issues.push(id + ': индекс бюджета ' + b.index.toFixed(2));
    console.log(
      '  ' +
        id.padEnd(11) +
        ' ' +
        String(b.cost).padStart(2) +
        '   ' +
        b.value.toFixed(1).padStart(8) +
        '        ' +
        b.expected.toFixed(1).padStart(7) +
        '   ' +
        b.index.toFixed(2) +
        (flag ? '  ✗' : '  ✓') +
        (b.multipliers.length ? '  ' + b.multipliers.join(', ') : '')
    );
  }

  section('3. Бюджет заклинаний и построек (справочно, проверяется контрактами)');
  for (const id of CARD_ORDER) {
    const b = getStatBudget(id);
    if (b.auditable) continue;
    const c = CARDS[id];
    const detail =
      c.role === 'spell'
        ? 'урон/эл. ' +
          ((c.damage ?? 0) / c.cost).toFixed(1) +
          (c.spellRadius ? ' · R' + c.spellRadius : '') +
          (c.freezeDuration ? ' · заморозка ' + c.freezeDuration + 'с' : '') +
          (c.knockback ? ' · отброс ' + c.knockback : '')
        : 'HP/эл. ' +
          ((c.hp ?? 0) / c.cost).toFixed(1) +
          ' · DPS/эл. ' +
          (((c.damage ?? 0) / Math.max(0.1, c.attackInterval ?? 1)) / c.cost).toFixed(1) +
          (c.duration ? ' · ' + c.duration + 'с' : '');
    console.log('  ' + id.padEnd(11) + ' ' + String(b.cost).padStart(2) + ' эл.  ' + detail);
  }

  section('4. Пороги взаимодействия (уровень 1)');
  const breakpoints = getBreakpoints();
  for (const b of breakpoints) {
    if (!b.pass) issues.push('порог ' + b.id);
    console.log(
      '  ' +
        (b.pass ? 'PASS' : 'FAIL') +
        '  ' +
        b.id.padEnd(30) +
        ' ' +
        String(b.actual).padStart(6) +
        ' / ' +
        String(b.threshold).padStart(6) +
        '  ' +
        b.description
    );
  }

  section('5. Масштабирование уровней (+10% HP и урона)');
  const levelIssues = checkLevelStep();
  const scalingIssues = checkBreakpointScaling();
  issues.push(...levelIssues, ...scalingIssues);
  console.log('  шаг уровня: ×' + BALANCE_RULES.levelStep.toFixed(2) + ' за уровень');
  for (const id of ['fighter', 'archer', 'sniper', 'orb'] as CardId[]) {
    const rows = [1, 5, 10].map((level) => {
      const s = getScaledCardStats(id, level);
      return 'ур.' + level + ': ' + (s.hp ?? '—') + ' HP / ' + (s.damage ?? '—') + ' урона';
    });
    console.log('  ' + id.padEnd(9) + ' ' + rows.join('   '));
  }
  console.log(
    levelIssues.length === 0 && scalingIssues.length === 0
      ? '  ✓ все шаги уровня и пороги стабильны на 1–10 уровнях'
      : '  ✗ масштабирование ломает пороги: ' + [...levelIssues, ...scalingIssues].join(' | ')
  );

  section('6. Камень-ножницы-бумага: ответы на каждую карту');
  const counterIssues = checkCounterMatrix();
  issues.push(...counterIssues);
  for (const id of Object.keys(COUNTER_MATRIX) as Array<keyof typeof COUNTER_MATRIX>) {
    const rules = COUNTER_MATRIX[id];
    const card = CARDS[id];
    const affordable = rules.filter((rule) => CARDS[rule.card].cost <= card.cost + 1).length;
    const ok = rules.length >= 2 && affordable >= 1;
    if (!ok) issues.push(id + ': матрица контр неполная');
    console.log(
      '  ' +
        (ok ? 'PASS' : 'FAIL') +
        '  ' +
        id.padEnd(11) +
        ' ' +
        String(card.cost).padStart(2) +
        ' эл. → ' +
        rules.map((rule) => rule.card + '(' + CARDS[rule.card].cost + ')').join(', ')
    );
  }
  if (counterIssues.length) console.log('  ✗ ' + counterIssues.join(' | '));

  section('7. Сводка');
  const audited = CARD_ORDER.map((id) => getStatBudget(id)).filter((b) => b.auditable);
  const min = audited.reduce((a, b) => (a.index < b.index ? a : b));
  const max = audited.reduce((a, b) => (a.index > b.index ? a : b));
  console.log('  карт в ростере: ' + CARD_ORDER.length);
  console.log('  войск в бюджете: ' + audited.length);
  console.log('  самый дешёвый по статам: ' + min.cardId + ' ' + min.index.toFixed(2));
  console.log('  самый дорогой по статам: ' + max.cardId + ' ' + max.index.toFixed(2));
  console.log(
    '  башни: ' +
      TOWER_CONFIG.lane.damage +
      ' урона / ' +
      TOWER_CONFIG.lane.range +
      ' дальности; цитадель ' +
      TOWER_CONFIG.citadel.damage +
      ' / ' +
      TOWER_CONFIG.citadel.range
  );
  if (warnings.length) {
    console.log('\n  ПРЕДУПРЕЖДЕНИЯ:');
    for (const w of warnings) console.log('   - ' + w);
  }
  console.log(
    issues.length === 0
      ? '\n  ✓ AUDIT PASSED: эталоны, бюджеты, пороги и контр-матрица согласованы.'
      : '\n  ✗ AUDIT FAILED (' + issues.length + '):\n   - ' + Array.from(new Set(issues)).join('\n   - ')
  );
  if (issues.length) process.exitCode = 1;
}

main();
