// Ashen Banner - the battle engine. Pure rules, no drawing and no DOM,
// so the same code that resolves a sword swing in the browser also runs
// under Node in the headless tests: movement floods, damage forecasts,
// status ticks, the enemy AI, and win or lose checks.

import { CLASSES, TERRAIN, GRID_W, GRID_H } from './config.js';

// A small seeded generator: same seed, same battle, every time.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < GRID_W && y < GRID_H;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(mission, x, y) {
  if (!inBounds(x, y)) return TERRAIN['M'];
  return TERRAIN[mission.rows[y][x]] || TERRAIN['.'];
}

export function unitAt(units, x, y) {
  return units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Effective stats: class base plus level growth and difficulty.
export function statsOf(unit) {
  const c = CLASSES[unit.cls];
  const lv = unit.level - 1;
  return {
    hp: c.hp + lv * 3,
    atk: c.atk + lv + (unit.atkBonus || 0),
    def: c.def + Math.floor(lv / 2),
    move: Math.max(1, c.move - (unit.status.pinned > 0 ? 2 : 0)),
    speed: c.speed,
    range: c.range,
    hit: c.hit,
    crit: c.crit,
  };
}

// Flood fill of every tile the unit can reach this turn, with the path
// and movement cost to each. Enemies block passage, allies can be
// passed through but not stopped on, terrain charges its move cost.
export function reachableTiles(mission, units, unit) {
  const budget = statsOf(unit).move;
  const best = new Map();
  const start = key(unit.x, unit.y);
  best.set(start, { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] });
  const queue = [best.get(start)];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terr = terrainAt(mission, nx, ny);
      if (terr.move >= 99) continue;
      const occ = unitAt(units, nx, ny);
      if (occ && occ.side !== unit.side) continue;
      const cost = cur.cost + terr.move;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
      best.set(k, node);
      queue.push(node);
    }
  }
  // Tiles occupied by anyone else are pass-through only, never a stop.
  for (const [k, node] of [...best]) {
    const occ = unitAt(units, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

// Weapon range from a tile, with the hill bonus for bows and spells.
export function rangeFrom(mission, unit, x, y) {
  const [lo, hi] = CLASSES[unit.cls].range;
  const hill = mission.rows[y][x] === 'H' && hi > 1 ? 1 : 0;
  return [lo, hi + hill];
}

export function canHitFrom(mission, attacker, ax, ay, target) {
  const [lo, hi] = rangeFrom(mission, attacker, ax, ay);
  const d = Math.abs(ax - target.x) + Math.abs(ay - target.y);
  return d >= lo && d <= hi;
}

// Is the attacker flanking? An ally of the attacker already stands on
// the far side of the target, or beside it while the attacker closes.
export function isFlanking(units, attacker, ax, ay, target) {
  if (Math.abs(ax - target.x) + Math.abs(ay - target.y) !== 1) return false;
  return units.some((u) => u.hp > 0 && u !== attacker && u.side === attacker.side &&
    Math.abs(u.x - target.x) + Math.abs(u.y - target.y) === 1);
}

// The forecast the player reads before committing, and the exact maths
// the strike then uses: hit chance, damage, crit, and the counter.
export function forecast(mission, units, attacker, ax, ay, target, opts = {}) {
  const a = statsOf(attacker), t = statsOf(target);
  const aTerr = terrainAt(mission, ax, ay);
  const tTerr = terrainAt(mission, target.x, target.y);
  const magic = attacker.cls === 'mage' || attacker.cls === 'hexer';
  const flank = isFlanking(units, attacker, ax, ay, target);
  let atk = a.atk + (opts.atkBonus || 0);
  if (flank) atk += attacker.cls === 'rogue' ? 4 : 2;
  const soaked = (magic ? Math.floor(t.def / 2) : t.def) + tTerr.def +
    (target.status.braced > 0 ? 6 : 0);
  const damage = Math.max(1, atk - soaked);
  let hit = a.hit + (opts.hitBonus || 0) - tTerr.avoid;
  if (mission.rows[ay][ax] === 'H') hit += 10;
  if (flank) hit += 10;
  hit = Math.max(5, Math.min(100, hit));
  const crit = Math.min(60, a.crit + (flank ? 10 : 0));
  // Counter: the target strikes back if the attacker stands in its range
  // and it is not braced against counters by the attacker's own stance.
  let counter = null;
  if (!opts.noCounter && target.hp - damage > 0 &&
      canHitFrom(mission, target, target.x, target.y, { x: ax, y: ay })) {
    const cTerr = terrainAt(mission, ax, ay);
    const cMagic = target.cls === 'mage' || target.cls === 'hexer';
    const cSoak = (cMagic ? Math.floor(a.def / 2) : a.def) + cTerr.def +
      (attacker.status.braced > 0 ? 6 : 0);
    counter = {
      damage: Math.max(1, t.atk - cSoak),
      hit: Math.max(5, Math.min(100, t.hit - cTerr.avoid)),
    };
  }
  return { damage, hit, crit, flank, counter, magic, cover: tTerr.avoid, terrainName: tTerr.name };
}

// Resolve one strike. Returns a report the renderer turns into numbers,
// particles and a log line, including why a shot missed.
export function resolveStrike(mission, units, attacker, ax, ay, target, rng, opts = {}) {
  const f = forecast(mission, units, attacker, ax, ay, target, opts);
  const roll = Math.floor(rng() * 100);
  if (roll >= f.hit) {
    const why = f.cover >= 15 ? 'the cover spoiled the aim'
      : f.cover > 0 ? 'the terrain turned the blow' : 'it went wide';
    return { ...f, hitLanded: false, critLanded: false, dealt: 0, why, killed: false };
  }
  const critLanded = rng() * 100 < f.crit;
  const dealt = critLanded ? Math.floor(f.damage * 1.7) : f.damage;
  target.hp = Math.max(0, target.hp - dealt);
  return { ...f, hitLanded: true, critLanded, dealt, why: '', killed: target.hp <= 0 };
}

// Start-of-turn upkeep: terrain healing, burn and poison ticks,
// cooldowns and status durations counting down.
export function startOfTurn(mission, unit) {
  const events = [];
  const terr = terrainAt(mission, unit.x, unit.y);
  if (terr.heal > 0 && unit.hp > 0 && unit.hp < unit.maxHp) {
    const healed = Math.min(terr.heal, unit.maxHp - unit.hp);
    unit.hp += healed;
    events.push({ kind: 'heal', amount: healed, why: terr.name });
  }
  for (const id of ['burn', 'poison']) {
    if (unit.status[id] > 0 && unit.hp > 0) {
      const tick = id === 'burn' ? 3 : 4;
      unit.hp = Math.max(0, unit.hp - tick);
      events.push({ kind: id, amount: tick, killed: unit.hp <= 0 });
    }
  }
  for (const id of Object.keys(unit.status)) {
    if (unit.status[id] > 0) unit.status[id] -= 1;
  }
  if (unit.abilityCd > 0) unit.abilityCd -= 1;
  return events;
}

// Initiative: fastest first, ties broken by the seeded roll so the
// order is fair but never perfectly predictable.
export function initiativeOrder(units, rng) {
  return units.filter((u) => u.hp > 0)
    .map((u) => ({ u, roll: CLASSES[u.cls].speed * 10 + rng() * 9 }))
    .sort((a, b) => b.roll - a.roll)
    .map((e) => e.u);
}

export function checkEnd(mission, units) {
  const heroes = units.filter((u) => u.side === 'hero' && u.hp > 0);
  const foes = units.filter((u) => u.side === 'foe' && u.hp > 0);
  if (heroes.length === 0) return 'defeat';
  if (mission.win === 'boss') {
    return foes.some((u) => u.cls === 'warlord') ? null : 'victory';
  }
  return foes.length === 0 ? 'victory' : null;
}

// The enemy brain. For every reachable tile and every action from it,
// score the outcome: expected damage, a kill bonus, focus on the
// wounded, a taste for cover and high ground, and a penalty for
// standing where the whole party can hit back. Healers mend, mages
// look for clusters, and the wounded fall back toward safety.
export function aiChooseAction(mission, units, unit, rng) {
  const foes = units.filter((u) => u.hp > 0 && u.side !== unit.side);
  const allies = units.filter((u) => u.hp > 0 && u.side === unit.side);
  const reach = reachableTiles(mission, units, unit);
  const ability = CLASSES[unit.cls].ability;
  const canAbility = unit.abilityCd <= 0;
  let best = null;

  const consider = (score, action) => {
    score += rng() * 0.6; // a little unpredictability between equals
    if (!best || score > best.score) best = { score, ...action };
  };

  for (const node of reach.values()) {
    const terr = terrainAt(mission, node.x, node.y);
    let ground = terr.def * 1.6 + terr.avoid * 0.05 + terr.heal * 0.8;
    if (mission.rows[node.y][node.x] === 'H') ground += 2;
    // Danger: how many heroes could reach and hit this tile next turn.
    let danger = 0;
    for (const f of foes) {
      const d = Math.abs(f.x - node.x) + Math.abs(f.y - node.y);
      if (d <= statsOf(f).move + CLASSES[f.cls].range[1]) danger += 1.4;
    }
    if (unit.hp <= unit.maxHp * 0.35) ground -= danger * 1.6;
    else ground -= danger * 0.22;
    // Drift toward the nearest foe so nobody idles at the back.
    const nearest = Math.min(...foes.map((f) => Math.abs(f.x - node.x) + Math.abs(f.y - node.y)));
    ground -= nearest * 0.85;

    consider(ground, { type: 'wait', x: node.x, y: node.y, path: node.path });

    if (canAbility && ability.id === 'shieldwall') {
      consider(ground + 3, { type: 'ability', x: node.x, y: node.y, path: node.path });
    }
    if (canAbility && ability.id === 'mend') {
      for (const ally of allies) {
        const d = Math.abs(ally.x - node.x) + Math.abs(ally.y - node.y);
        if (d <= 2 && ally.hp < ally.maxHp - 3) {
          consider(ground + (ally.maxHp - ally.hp) * 1.5,
            { type: 'ability', x: node.x, y: node.y, path: node.path, target: ally });
        }
      }
    }
    if (canAbility && ability.id === 'fireball') {
      for (let ty = 0; ty < GRID_H; ty++) for (let tx = 0; tx < GRID_W; tx++) {
        const d = Math.abs(tx - node.x) + Math.abs(ty - node.y);
        if (d < 1 || d > 3) continue;
        let score = ground, caught = 0;
        for (const f of foes) {
          if (Math.abs(f.x - tx) <= 1 && Math.abs(f.y - ty) <= 1) {
            score += Math.min(f.hp, 9) * 1.5 + (f.hp <= 9 ? 14 : 0); caught++;
          }
        }
        for (const ally of allies) {
          if (ally !== unit && Math.abs(ally.x - tx) <= 1 && Math.abs(ally.y - ty) <= 1) score -= 16;
        }
        if (caught > 0) consider(score, { type: 'ability', x: node.x, y: node.y, path: node.path, tx, ty });
      }
    }
    for (const foe of foes) {
      if (!canHitFrom(mission, unit, node.x, node.y, foe)) continue;
      const f = forecast(mission, units, unit, node.x, node.y, foe);
      let score = ground + (f.damage * f.hit) / 100 * 2.2;
      if (f.damage >= foe.hp) score += 26;                 // take the kill
      score += (1 - foe.hp / foe.maxHp) * 7;               // focus the wounded
      if (foe.cls === 'cleric' || foe.cls === 'mage') score += 3; // hunt the soft targets
      if (f.counter) score -= (f.counter.damage * f.counter.hit) / 100 * 1.1;
      consider(score, { type: 'attack', x: node.x, y: node.y, path: node.path, target: foe });
      if (canAbility && (ability.id === 'venom' || ability.id === 'volley' || ability.id === 'smash')) {
        const bonus = ability.id === 'smash' ? 4 : 0;
        const af = forecast(mission, units, unit, node.x, node.y, foe,
          { atkBonus: bonus, hitBonus: ability.id === 'smash' ? -10 : 0 });
        let as = ground + (af.damage * af.hit) / 100 * 2.2 + 4;
        if (af.damage >= foe.hp) as += 26;
        consider(as, { type: 'ability', x: node.x, y: node.y, path: node.path, target: foe });
      }
    }
  }
  return best;
}
