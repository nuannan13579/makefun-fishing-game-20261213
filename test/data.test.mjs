// Headless sanity test: data integrity + a simulated tension fight.
// Run: node test/data.test.mjs
import { SPECIES, ZONES, RODS, BAITS, GEAR, QUEST_POOL } from '../game/src/data.js';
import assert from 'node:assert';

assert.equal(SPECIES.length, 14, 'fourteen species');
assert.equal(new Set(SPECIES.map((s) => s.id)).size, 14, 'unique species ids');
for (const sp of SPECIES) {
  assert.ok(ZONES[sp.zone], `${sp.id} zone exists`);
  assert.ok(BAITS.some((b) => b.id === sp.bait), `${sp.id} bait exists`);
  assert.ok(sp.kg[0] < sp.kg[1] && sp.price > 0 && sp.fight > 0 && sp.fight <= 1, `${sp.id} sane numbers`);
  assert.ok(sp.blurb.length > 20, `${sp.id} has a blurb`);
}
for (const z of ZONES) assert.ok(SPECIES.some((s) => s.zone === z.id), `${z.name} has fish`);
for (let i = 1; i < RODS.length; i++) {
  assert.ok(RODS[i].price > RODS[i - 1].price, 'rod prices climb');
  assert.ok(RODS[i].safe > RODS[i - 1].safe, 'better rods widen the safe zone');
}
assert.ok(GEAR.length >= 4 && QUEST_POOL.length >= 6, 'gear and quests stocked');

// Simulate the fight model from main.js: a patient angler (reel below 70%
// tension, release above) should land even a strong fish; a greedy angler
// (never release) should snap the line.
function simulate(fight, sizeT, rodIdx, greedy) {
  const rod = RODS[rodIdx];
  const strength = 0.35 + fight * 0.85 + sizeT * 0.35;
  let progress = 0.22, tension = 0.25, runTimer = 2, running = 0;
  for (let t = 0; t < 180; t += 1 / 60) {
    runTimer -= 1 / 60;
    if (runTimer <= 0 && running <= 0) { running = 1; runTimer = 2.6 / (0.6 + strength * 0.5); }
    if (running > 0) running -= 1 / 60;
    const reeling = greedy || (tension < rod.safe * 0.92 && running <= 0);
    if (reeling) {
      progress += (1 / 60) * 0.16 * rod.reel / strength;
      tension += (1 / 60) * (0.34 + strength * 0.34) * (running > 0 ? 2.1 : 1);
    } else {
      tension -= (1 / 60) * 0.85;
      progress -= (1 / 60) * (running > 0 ? 0.05 * strength : 0.012);
    }
    tension = Math.max(0, Math.min(1.05, tension));
    progress = Math.max(0.02, Math.min(1, progress));
    if (tension >= 1) return 'snapped';
    if (progress >= 1) return 'landed';
  }
  return 'timeout';
}
assert.equal(simulate(0.22, 0.4, 0, false), 'landed', 'patient angler lands a sunperch on the twig');
assert.equal(simulate(0.8, 0.72, 2, false), 'landed', 'patient angler lands a stonejaw on carbon');
assert.equal(simulate(1.0, 0.9, 4, false), 'landed', 'patient angler can land Old Glassback on the Moonreel');
assert.equal(simulate(0.62, 0.6, 1, true), 'snapped', 'greedy reeling snaps the line');
console.log('data.test.mjs: all checks passed');
