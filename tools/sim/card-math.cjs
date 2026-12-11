const { CARDS, CARD_ORDER } = require('../../.sim-build/game/constants');

const rows = CARD_ORDER.map((id) => {
  const c = CARDS[id];
  const count = c.count ?? 1;
  const hp = (c.hp ?? 0) * count;
  const dps = c.damage && c.attackInterval ? (c.damage / c.attackInterval) * count : 0;
  const spellValue = c.role === 'spell' ? (c.damage ?? 0) : 0;
  return {
    id,
    role: c.role,
    cost: c.cost,
    hp,
    dps: Math.round(dps),
    hpPer: hp ? +(hp / c.cost).toFixed(0) : 0,
    dpsPer: dps ? +(dps / c.cost).toFixed(1) : 0,
    spellPer: spellValue ? +(spellValue / c.cost).toFixed(0) : 0,
    range: c.range ?? 0,
    armor: c.armor ?? 0,
  };
});

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const troops = rows.filter((r) => r.role === 'troop');
const hpMedian = median(troops.map((r) => r.hpPer));
const dpsMedian = median(troops.filter((r) => r.dpsPer > 0).map((r) => r.dpsPer));

console.log('card         cost  hp    dps   hp/el  dps/el  range  armor');
for (const r of rows) {
  console.log(
    r.id.padEnd(12) + String(r.cost).padStart(4) + String(r.hp).padStart(6) + String(r.dps).padStart(6) +
    String(r.hpPer).padStart(7) + String(r.dpsPer).padStart(8) + String(r.range).padStart(7) + String(r.armor).padStart(7)
  );
}
console.log('\ntroop medians: hp/elixir', hpMedian, '| dps/elixir', dpsMedian.toFixed(1));
console.log('\noutliers:');
for (const r of troops) {
  const hpRatio = r.hpPer / hpMedian;
  const dpsRatio = r.dpsPer / dpsMedian;
  if (hpRatio > 1.35) console.log('  high HP/elixir', r.id, r.hpPer, 'x' + hpRatio.toFixed(2));
  if (hpRatio < 0.62 && r.hpPer > 0) console.log('  low HP/elixir', r.id, r.hpPer, 'x' + hpRatio.toFixed(2));
  if (dpsRatio > 1.45) console.log('  high DPS/elixir', r.id, r.dpsPer, 'x' + dpsRatio.toFixed(2));
  if (dpsRatio < 0.55 && r.dpsPer > 0) console.log('  low DPS/elixir', r.id, r.dpsPer, 'x' + dpsRatio.toFixed(2));
}
