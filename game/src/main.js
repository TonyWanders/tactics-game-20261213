// Ashen Banner - the shell: campaign state, the initiative turn loop,
// player input (mouse and keyboard), battle animations, and wiring the
// engine, renderer and synthesized audio together. Rules live in
// engine.js, drawing in render.js; this file only conducts.

import { CLASSES, HEROES, ENEMY_NAMES, DIFFICULTY, TILE, BOARD_X, BOARD_Y, GRID_W, GRID_H } from './config.js';
import { MISSIONS } from './maps.js';
import {
  makeRng, reachableTiles, canHitFrom, forecast, resolveStrike,
  startOfTurn, initiativeOrder, checkEnd, aiChooseAction, unitAt, statsOf,
} from './engine.js';
import { drawTitle, drawBrief, drawHelp, drawBattle, drawEnd, tileCX, tileCY } from './render.js';
import { initAudio, toggleMute, sfx } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = Number(params.get('seed') || 20261213);

const G = {
  screen: 'title', missions: MISSIONS, mission: MISSIONS[0], missionIndex: 0,
  difficulty: 'normal', unlocked: 0, stars: {}, heroProgress: {},
  units: [], queue: [], queueDone: new Set(), active: null, round: 1,
  mode: 'move', reachable: null, attackTargets: new Set(), targets: new Set(),
  inspect: null, forecastView: null, hint: '', hoverTile: null, cursor: null,
  mouse: { x: -99, y: -99 }, buttons: [], log: [], floaters: [], particles: [],
  projectiles: [], animating: false, banner: null, movedFrom: null,
  kills: 0, damageDealt: 0, earnedStars: 0, levelUps: [], campaignDone: false,
  muted: false, rng: makeRng(SEED), battleToken: 0, resolveTurn: null,
  helpReturn: 'title',
};
for (const h of HEROES) G.heroProgress[h.cls] = { level: 1, xp: 0 };

try {
  const saved = JSON.parse(localStorage.getItem('ashen-banner') || 'null');
  if (saved) {
    G.unlocked = saved.unlocked || 0;
    G.stars = saved.stars || {};
    G.difficulty = saved.difficulty || 'normal';
    Object.assign(G.heroProgress, saved.heroProgress || {});
  }
} catch (e) { /* private mode: play without saving */ }

function save() {
  try {
    localStorage.setItem('ashen-banner', JSON.stringify({
      unlocked: G.unlocked, stars: G.stars, difficulty: G.difficulty,
      heroProgress: G.heroProgress,
    }));
  } catch (e) { /* ignore */ }
}

const now = () => performance.now();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function log(line) { G.log.push(line); if (G.log.length > 30) G.log.shift(); }
function floater(x, y, text, color, size = 21) {
  G.floaters.push({ x, y, text, color, size, t0: now() });
}
function burst(x, y, color, n = 16, speed = 2.6) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.4 + Math.random()) * speed;
    G.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2,
      r: 2 + Math.random() * 3.4, color, t0: now(), life: 520 + Math.random() * 420,
    });
  }
}
function banner(text, sub = '', ms = 1500) {
  G.banner = { text, sub, t0: now(), until: now() + ms };
}

// ---------- battle setup ----------

let nextId = 1;
function makeUnit(cls, name, side, x, y, level, atkBonus = 0) {
  const c = CLASSES[cls];
  const maxHp = c.hp + (level - 1) * 3;
  return {
    id: nextId++, cls, name, side, x, y, level, atkBonus,
    hp: maxHp, maxHp, abilityCd: 0, xp: 0, flashUntil: 0, dying: 0,
    status: { burn: 0, poison: 0, pinned: 0, braced: 0 },
    px: tileCX(x), py: tileCY(y),
  };
}

function startMission(index) {
  G.missionIndex = index;
  G.mission = MISSIONS[index];
  G.rng = makeRng(SEED + index * 7919);
  const diff = DIFFICULTY[G.difficulty];
  G.units = [];
  G.mission.heroes.forEach(([x, y], i) => {
    const h = HEROES[i];
    G.units.push(makeUnit(h.cls, h.name, 'hero', x, y, G.heroProgress[h.cls].level));
  });
  const nameUse = {};
  for (const e of G.mission.enemies) {
    const names = ENEMY_NAMES[e.cls];
    const n = nameUse[e.cls] || 0; nameUse[e.cls] = n + 1;
    const level = e.cls === 'warlord' ? 3 : index >= 2 ? 2 : 1;
    const u = makeUnit(e.cls, names[n % names.length], 'foe', e.x, e.y, level, diff.enemyAtk);
    u.maxHp = Math.round(u.maxHp * diff.enemyHp);
    u.hp = u.maxHp;
    G.units.push(u);
  }
  G.round = 1; G.kills = 0; G.damageDealt = 0; G.levelUps = [];
  G.log = []; G.floaters = []; G.particles = []; G.projectiles = [];
  G.campaignDone = false;
  G.screen = 'battle';
  log(G.mission.title + '. ' + G.mission.objective);
  log(HEROES[0].name + ': "' + HEROES[0].line + '"');
  banner(G.mission.title.replace(/^Mission \d: /, ''), G.mission.objective, 2100);
  G.battleToken++;
  if (!SHOT) runBattle(G.battleToken); // screenshot scenes stage their own state
}

async function runBattle(token) {
  const alive = () => token === G.battleToken && G.screen === 'battle';
  while (alive()) {
    if (G.mission.reinforcements && G.round === G.mission.reinforcements.round) {
      spawnReinforcements();
      banner('Reinforcements!', 'More of the Horde pour through the gates.', 1700);
      sfx.denied();
      await wait(SHOT ? 0 : 1200);
    }
    G.queue = initiativeOrder(G.units, G.rng);
    G.queueDone = new Set();
    for (const unit of G.queue) {
      if (!alive()) return;
      if (unit.hp <= 0) { G.queueDone.add(unit); continue; }
      G.active = unit;
      G.inspect = unit;
      G.movedFrom = null;
      G.forecastView = null;
      await upkeep(unit);
      if (!alive()) return;
      if (unit.hp > 0) {
        if (unit.side === 'hero') await playerTurn(unit);
        else await enemyTurn(unit, token);
      }
      G.queueDone.add(unit);
      const end = checkEnd(G.mission, G.units);
      if (end) { finishMission(end); return; }
    }
    G.round++;
    if (G.round > 30) { finishMission('defeat'); return; }
  }
}

function spawnReinforcements() {
  const diff = DIFFICULTY[G.difficulty];
  for (const e of G.mission.reinforcements.units) {
    if (unitAt(G.units, e.x, e.y)) continue;
    const u = makeUnit(e.cls, ENEMY_NAMES[e.cls][0] + ' the Late', 'foe', e.x, e.y, 2, diff.enemyAtk);
    u.maxHp = Math.round(u.maxHp * diff.enemyHp); u.hp = u.maxHp;
    G.units.push(u);
    burst(tileCX(e.x), tileCY(e.y), '#f2795c', 22, 3);
  }
  log('Reinforcements arrive at the gates!');
}

async function upkeep(unit) {
  const events = startOfTurn(G.mission, unit);
  for (const ev of events) {
    const x = tileCX(unit.x), y = tileCY(unit.y) - 34;
    if (ev.kind === 'heal') { floater(x, y, '+' + ev.amount, '#7ed957'); log(`${unit.name} rests in the ${ev.why.toLowerCase()}: +${ev.amount} HP.`); }
    if (ev.kind === 'burn') { floater(x, y, '-' + ev.amount + ' burn', '#ff8a3c'); burst(x, y + 20, '#ff8a3c', 12); }
    if (ev.kind === 'poison') { floater(x, y, '-' + ev.amount + ' venom', '#7ed957'); }
    if (ev.killed) await killUnit(unit, null);
  }
  if (events.length) await wait(SHOT ? 0 : 520);
}

function computeTargets(unit) {
  G.attackTargets = new Set(G.units.filter((u) =>
    u.hp > 0 && u.side !== unit.side && canHitFrom(G.mission, unit, unit.x, unit.y, u)));
  G.targets = G.mode === 'ability' || G.mode === 'ally' ? G.abilityTargets || new Set()
    : G.attackTargets;
}

function playerTurn(unit) {
  return new Promise((resolve) => {
    G.resolveTurn = resolve;
    G.mode = 'move';
    G.reachable = reachableTiles(G.mission, G.units, unit);
    G.hint = `${unit.name} to move. Blue tiles are reachable; red rings are in weapon range. ` +
      `Click a tile to move, an enemy to strike, or press E to wait.`;
    computeTargets(unit);
    sfx.turn();
  });
}

function endPlayerTurn() {
  G.mode = 'move'; G.reachable = null; G.targets = new Set();
  G.attackTargets = new Set(); G.forecastView = null; G.movedFrom = null;
  const resolve = G.resolveTurn;
  G.resolveTurn = null;
  if (resolve) resolve();
}

async function enemyTurn(unit, token) {
  G.mode = 'enemy';
  G.reachable = null; G.targets = new Set(); G.attackTargets = new Set();
  G.hint = `${unit.name} (${CLASSES[unit.cls].title}) is moving...`;
  await wait(SHOT ? 0 : 480);
  if (token !== G.battleToken) return;
  const action = aiChooseAction(G.mission, G.units, unit, G.rng);
  if (!action) return;
  if (action.x !== unit.x || action.y !== unit.y) {
    await animatePath(unit, action.path);
  }
  if (action.type === 'attack' && action.target.hp > 0) {
    await strike(unit, action.target, {});
  } else if (action.type === 'ability') {
    await useAbility(unit, action);
  } else {
    log(`${unit.name} holds position.`);
  }
  await wait(SHOT ? 0 : 260);
}

// ---------- actions ----------

async function animatePath(unit, path) {
  G.animating = true;
  sfx.move();
  for (const step of path.slice(1)) {
    const x0 = unit.px, y0 = unit.py, x1 = tileCX(step.x), y1 = tileCY(step.y);
    const t0 = now(), dur = SHOT ? 0 : 150;
    await new Promise((resolve) => {
      const tick = () => {
        const k = dur === 0 ? 1 : Math.min(1, (now() - t0) / dur);
        unit.px = x0 + (x1 - x0) * k;
        unit.py = y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * 5;
        if (k < 1) requestAnimationFrame(tick); else resolve();
      };
      tick();
    });
    unit.x = step.x; unit.y = step.y;
  }
  unit.px = tileCX(unit.x); unit.py = tileCY(unit.y);
  G.animating = false;
}

async function projectile(from, to, color, r = 5, arc = 46) {
  const p = {
    x0: tileCX(from.x), y0: tileCY(from.y) - 26,
    x1: tileCX(to.x !== undefined ? to.x : to.tx), y1: tileCY(to.y !== undefined ? to.y : to.ty) - 18,
    color, r, arc, t0: now(), dur: SHOT ? 1 : 340,
  };
  G.projectiles.push(p);
  await wait(p.dur);
  G.projectiles = G.projectiles.filter((q) => q !== p);
}

async function killUnit(unit, killer) {
  unit.hp = 0;
  unit.dying = now();
  sfx.death();
  burst(tileCX(unit.x), tileCY(unit.y), unit.side === 'foe' ? '#f2795c' : '#6db3f2', 26, 3.4);
  log(`${unit.name} falls${killer ? ' to ' + killer.name : ''}.`);
  if (unit.side === 'foe') {
    G.kills++;
    if (killer && killer.side === 'hero') killer.xp += 40;
  }
  await wait(SHOT ? 0 : 480);
}

async function strike(attacker, target, opts) {
  G.animating = true;
  const ranged = Math.abs(attacker.x - target.x) + Math.abs(attacker.y - target.y) > 1;
  const magic = attacker.cls === 'mage' || attacker.cls === 'hexer';
  if (ranged) {
    sfx[magic ? 'magic' : 'bow']();
    await projectile(attacker, target, magic ? '#ff9a3c' : '#e8e2d2', magic ? 7 : 4, magic ? 30 : 52);
  } else {
    sfx.sword();
    const dx = Math.sign(target.x - attacker.x) * 16, dy = Math.sign(target.y - attacker.y) * 10;
    attacker.px += dx; attacker.py += dy;
    await wait(SHOT ? 0 : 150);
    attacker.px = tileCX(attacker.x); attacker.py = tileCY(attacker.y);
  }
  const r = resolveStrike(G.mission, G.units, attacker, attacker.x, attacker.y, target, G.rng, opts);
  const tx = tileCX(target.x), ty = tileCY(target.y) - 40;
  if (!r.hitLanded) {
    sfx.miss();
    floater(tx, ty, 'MISS', '#c8d2e4', 20);
    log(`${attacker.name} attacks ${target.name}: miss, ${r.why}.`);
  } else {
    target.flashUntil = now() + 180;
    burst(tx, ty + 22, r.critLanded ? '#ffd166' : '#e05252', r.critLanded ? 26 : 15);
    floater(tx, ty, (r.critLanded ? 'CRIT ' : '') + '-' + r.dealt,
      r.critLanded ? '#ffd166' : '#ffffff', r.critLanded ? 27 : 22);
    if (r.critLanded) sfx.crit(); else sfx.hurt();
    log(`${attacker.name} hits ${target.name} for ${r.dealt}${r.critLanded ? ' (critical)' : ''}` +
      `${r.flank ? ', flanking' : ''}. ${target.name}: ${target.hp} HP left.`);
    if (attacker.side === 'hero') { G.damageDealt += r.dealt; attacker.xp += 12; }
    if (opts.applyStatus && target.hp > 0) {
      target.status[opts.applyStatus] = 2;
      floater(tx, ty - 24, opts.statusLabel, '#b8e986', 15);
    }
    if (target.hp <= 0) await killUnit(target, attacker);
  }
  // Counterattack, if the defender survived and can reach back.
  if (target.hp > 0 && attacker.hp > 0 && r.counter &&
      canHitFrom(G.mission, target, target.x, target.y, attacker)) {
    await wait(SHOT ? 0 : 240);
    log(`${target.name} counters!`);
    const cr = resolveStrike(G.mission, G.units, target, target.x, target.y, attacker, G.rng,
      { noCounter: true });
    const ax = tileCX(attacker.x), ay = tileCY(attacker.y) - 40;
    if (!cr.hitLanded) {
      floater(ax, ay, 'MISS', '#c8d2e4', 18);
      log(`The counter misses: ${cr.why}.`);
    } else {
      attacker.flashUntil = now() + 180;
      burst(ax, ay + 22, '#e05252', 13);
      floater(ax, ay, '-' + cr.dealt, '#ffb27a', 20);
      sfx.hurt();
      log(`${target.name} counters ${attacker.name} for ${cr.dealt}.`);
      if (attacker.hp <= 0) await killUnit(attacker, target);
    }
  }
  G.animating = false;
  return r;
}

async function useAbility(unit, action) {
  const ability = CLASSES[unit.cls].ability;
  unit.abilityCd = ability.cd;
  G.animating = true;
  if (ability.id === 'shieldwall') {
    unit.status.braced = 1;
    sfx.select();
    burst(tileCX(unit.x), tileCY(unit.y), '#9fc5e8', 18, 2);
    floater(tileCX(unit.x), tileCY(unit.y) - 44, 'BRACED +6 DEF', '#9fc5e8', 17);
    log(`${unit.name} raises Shield Wall: +6 DEF until their next turn.`);
    await wait(SHOT ? 0 : 420);
  } else if (ability.id === 'mend') {
    const target = action.target;
    sfx.heal();
    await projectile(unit, target, '#ffe9a8', 6, 40);
    const healed = Math.min(12, target.maxHp - target.hp);
    target.hp += healed;
    burst(tileCX(target.x), tileCY(target.y), '#7ed957', 20, 2.2);
    floater(tileCX(target.x), tileCY(target.y) - 44, '+' + healed, '#7ed957', 23);
    log(`${unit.name} mends ${target.name} for ${healed} HP.`);
    if (unit.side === 'hero') unit.xp += 15;
    await wait(SHOT ? 0 : 380);
  } else if (ability.id === 'fireball') {
    sfx.magic();
    await projectile(unit, { tx: action.tx, ty: action.ty }, '#ff7a2e', 9, 70);
    sfx.fireball();
    const cx = tileCX(action.tx), cy = tileCY(action.ty);
    burst(cx, cy, '#ff8a3c', 44, 4.6);
    burst(cx, cy, '#ffd166', 26, 3);
    log(`${unit.name} hurls a fireball!`);
    const caught = G.units.filter((u) => u.hp > 0 &&
      Math.abs(u.x - action.tx) <= 1 && Math.abs(u.y - action.ty) <= 1);
    for (const victim of caught) {
      const dmg = Math.max(4, statsOf(unit).atk - Math.floor(statsOf(victim).def / 2));
      victim.hp = Math.max(0, victim.hp - dmg);
      victim.flashUntil = now() + 200;
      floater(tileCX(victim.x), tileCY(victim.y) - 44, '-' + dmg, '#ffb27a', 21);
      if (unit.side === 'hero' && victim.side === 'foe') { G.damageDealt += dmg; unit.xp += 10; }
      if (victim.hp <= 0) await killUnit(victim, unit);
      else { victim.status.burn = 2; log(`${victim.name} is burning.`); }
    }
    await wait(SHOT ? 0 : 460);
  } else if (ability.id === 'venom') {
    await strike(unit, action.target, { applyStatus: 'poison', statusLabel: 'POISONED' });
  } else if (ability.id === 'volley') {
    await strike(unit, action.target, { applyStatus: 'pinned', statusLabel: 'PINNED -2 MOV' });
  } else if (ability.id === 'smash') {
    await strike(unit, action.target, { atkBonus: 4, hitBonus: -10 });
  }
  G.animating = false;
}

function finishMission(end) {
  G.screen = end;
  G.active = null;
  G.targets = new Set(); G.attackTargets = new Set();
  if (end === 'victory') {
    sfx.victory();
    const standing = G.units.filter((u) => u.side === 'hero' && u.hp > 0).length;
    const par = [8, 10, 11, 12][G.missionIndex];
    G.earnedStars = 1 + (standing >= 4 ? 1 : 0) + (G.round <= par ? 1 : 0);
    G.stars[G.mission.id] = Math.max(G.stars[G.mission.id] || 0, G.earnedStars);
    G.unlocked = Math.max(G.unlocked, Math.min(3, G.missionIndex + 1));
    G.campaignDone = G.missionIndex === 3;
    G.levelUps = [];
    for (const u of G.units.filter((x) => x.side === 'hero')) {
      const prog = G.heroProgress[u.cls];
      prog.xp += u.xp + 50;
      while (prog.xp >= prog.level * 100) {
        prog.xp -= prog.level * 100;
        prog.level++;
        G.levelUps.push(`${u.name} reaches level ${prog.level}!`);
        sfx.levelup();
      }
    }
    save();
  } else {
    sfx.defeat();
  }
}

// ---------- player input ----------

function tileFromMouse(mx, my) {
  const x = Math.floor((mx - BOARD_X) / TILE);
  const y = Math.floor((my - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < GRID_W && y < GRID_H ? { x, y } : null;
}

function refreshForecast() {
  G.forecastView = null;
  const unit = G.active;
  if (!unit || unit.side !== 'hero' || G.screen !== 'battle') return;
  const hov = G.hoverTile;
  if (!hov) return;
  const target = unitAt(G.units, hov.x, hov.y);
  if (G.mode === 'aoe') {
    const d = Math.abs(hov.x - unit.x) + Math.abs(hov.y - unit.y);
    if (d >= 1 && d <= 3) {
      const caught = G.units.filter((u) => u.hp > 0 &&
        Math.abs(u.x - hov.x) <= 1 && Math.abs(u.y - hov.y) <= 1);
      const foes = caught.filter((u) => u.side === 'foe').length;
      const friends = caught.filter((u) => u.side === 'hero').length;
      G.forecastView = {
        title: 'Fireball', attacker: unit,
        target: { name: foes + ' foe' + (foes === 1 ? '' : 's') + ' in blast', hp: 99 },
        f: { damage: Math.max(4, statsOf(unit).atk - 1), hit: 100, crit: 0, counter: null,
          flank: false, cover: 0, magic: true, terrainName: '' },
        note: friends ? 'Warning: ' + friends + ' hero in the blast!' : 'Survivors catch fire',
      };
    }
    return;
  }
  if (!target) return;
  G.inspect = target;
  const ability = CLASSES[unit.cls].ability;
  if (G.mode === 'ally' && target.side === 'hero') {
    G.forecastView = {
      title: 'Mend', attacker: unit, target,
      f: { damage: -Math.min(12, target.maxHp - target.hp), hit: 100, crit: 0, counter: null,
        flank: false, cover: 0, magic: false, terrainName: '' },
      note: 'Restores HP, no counter',
    };
    return;
  }
  if (target.side !== 'foe') return;
  if (canHitFrom(G.mission, unit, unit.x, unit.y, target)) {
    const opts = G.mode === 'ability'
      ? (ability.id === 'smash' ? { atkBonus: 4, hitBonus: -10 } : {}) : {};
    G.forecastView = {
      title: G.mode === 'ability' ? ability.name : 'Attack forecast',
      attacker: unit, target,
      f: forecast(G.mission, G.units, unit, unit.x, unit.y, target, opts),
      note: G.mode === 'ability' && ability.id === 'venom' ? 'Poisons on hit'
        : G.mode === 'ability' && ability.id === 'volley' ? 'Pins on hit: -2 MOV' : '',
    };
  } else if (G.mode === 'move' && G.reachable) {
    // Can the hero move into range? Say so, with the best forecast.
    let best = null;
    for (const node of G.reachable.values()) {
      if (canHitFrom(G.mission, unit, node.x, node.y, target)) {
        const f = forecast(G.mission, G.units, unit, node.x, node.y, target);
        if (!best || f.damage > best.f.damage) best = { node, f };
      }
    }
    if (best) {
      G.forecastView = {
        title: 'After moving into range', attacker: unit, target, f: best.f,
        note: 'Move to a blue tile in range first',
      };
    }
  }
}

async function playerAction(kind, target, tile) {
  const unit = G.active;
  if (!unit || G.animating) return;
  G.targets = new Set(); G.forecastView = null;
  if (kind === 'attack') await strike(unit, target, {});
  else if (kind === 'ability') await useAbility(unit, { target, tx: tile && tile.x, ty: tile && tile.y });
  else log(`${unit.name} waits, watching the field.`);
  endPlayerTurn();
}

function enterAbilityMode() {
  const unit = G.active;
  if (!unit || unit.side !== 'hero' || unit.abilityCd > 0 || G.animating) return;
  const ability = CLASSES[unit.cls].ability;
  sfx.select();
  if (ability.kind === 'self') { playerAction('ability', unit, null); return; }
  if (ability.kind === 'aoe') {
    G.mode = 'aoe';
    G.targets = new Set();
    G.hint = 'Choose the centre of the fireball, up to 3 tiles away. Orange tiles burn. Heroes caught inside burn too.';
    return;
  }
  if (ability.kind === 'ally') {
    G.mode = 'ally';
    G.abilityTargets = new Set(G.units.filter((u) => u.hp > 0 && u.side === 'hero' &&
      Math.abs(u.x - unit.x) + Math.abs(u.y - unit.y) <= 2));
    G.hint = 'Choose an ally within 2 tiles to mend for 12 HP.';
  } else {
    G.mode = 'ability';
    G.abilityTargets = new Set(G.units.filter((u) => u.hp > 0 && u.side === 'foe' &&
      canHitFrom(G.mission, unit, unit.x, unit.y, u)));
    G.hint = ability.name + ': choose a red-ringed enemy. ' + ability.blurb;
    if (G.abilityTargets.size === 0) { sfx.denied(); G.hint = 'No enemy in range for ' + ability.name + '. Move closer first.'; }
  }
  computeTargets(unit);
  refreshForecast();
}

async function boardClick(tile) {
  const unit = G.active;
  if (!unit || unit.side !== 'hero' || G.animating || G.screen !== 'battle') return;
  const clicked = unitAt(G.units, tile.x, tile.y);
  if (clicked) G.inspect = clicked;

  if (G.mode === 'aoe') {
    const d = Math.abs(tile.x - unit.x) + Math.abs(tile.y - unit.y);
    if (d >= 1 && d <= 3) { playerAction('ability', null, tile); }
    else sfx.denied();
    return;
  }
  if (G.mode === 'ally') {
    if (clicked && G.abilityTargets.has(clicked)) playerAction('ability', clicked, null);
    else sfx.denied();
    return;
  }
  if (G.mode === 'ability') {
    if (clicked && G.abilityTargets.has(clicked)) playerAction('ability', clicked, null);
    else sfx.denied();
    return;
  }
  if (G.mode === 'attack') {
    if (clicked && G.attackTargets.has(clicked)) playerAction('attack', clicked, null);
    else sfx.denied();
    return;
  }
  // move mode
  if (clicked && clicked.side === 'foe' && G.attackTargets.has(clicked)) {
    playerAction('attack', clicked, null);
    return;
  }
  if (G.reachable && G.reachable.has(tile.x + ',' + tile.y) &&
      !(tile.x === unit.x && tile.y === unit.y)) {
    const node = G.reachable.get(tile.x + ',' + tile.y);
    G.movedFrom = { x: unit.x, y: unit.y };
    G.mode = 'action';
    G.reachable = null;
    await animatePath(unit, node.path);
    computeTargets(unit);
    G.hint = G.attackTargets.size
      ? `${unit.name} moved. Click a red-ringed enemy to strike, use ${CLASSES[unit.cls].ability.name}, or Wait.`
      : `${unit.name} moved. No enemy in weapon range: use an ability or Wait.`;
    refreshForecast();
    return;
  }
  if (clicked && clicked.side === 'hero') sfx.select();
}

function cancelOrUndo() {
  const unit = G.active;
  if (!unit || unit.side !== 'hero' || G.animating) return;
  if (G.mode === 'ability' || G.mode === 'aoe' || G.mode === 'ally' || G.mode === 'attack') {
    G.mode = G.movedFrom ? 'action' : 'move';
    if (G.mode === 'move') G.reachable = reachableTiles(G.mission, G.units, unit);
    computeTargets(unit);
    refreshForecast();
    return;
  }
  if (G.movedFrom) {
    unit.x = G.movedFrom.x; unit.y = G.movedFrom.y;
    unit.px = tileCX(unit.x); unit.py = tileCY(unit.y);
    G.movedFrom = null;
    G.mode = 'move';
    G.reachable = reachableTiles(G.mission, G.units, unit);
    computeTargets(unit);
    log(`${unit.name} steps back. Choose again.`);
    sfx.select();
  }
}

function handleAction(action) {
  initAudio();
  if (action.startsWith('mission:')) {
    G.missionIndex = Number(action.split(':')[1]);
    G.mission = MISSIONS[G.missionIndex];
    G.screen = 'brief';
    sfx.select();
  } else if (action.startsWith('difficulty:')) {
    G.difficulty = action.split(':')[1];
    save(); sfx.select();
  } else if (action === 'begin' || action === 'replay') {
    startMission(G.missionIndex);
  } else if (action === 'next') {
    G.missionIndex = Math.min(3, G.missionIndex + 1);
    G.mission = MISSIONS[G.missionIndex];
    G.screen = 'brief';
  } else if (action === 'title') {
    G.battleToken++;
    G.screen = 'title';
    G.active = null;
  } else if (action === 'help') {
    G.helpReturn = G.screen;
    G.screen = 'help';
  } else if (action === 'closehelp') {
    G.screen = G.helpReturn === 'help' ? 'title' : G.helpReturn;
  } else if (action === 'attack') {
    const unit = G.active;
    if (unit && G.attackTargets.size) {
      G.mode = 'attack';
      computeTargets(unit);
      G.hint = 'Choose a red-ringed enemy. Hover to read the forecast first.';
      sfx.select();
    }
  } else if (action === 'ability') {
    enterAbilityMode();
  } else if (action === 'wait') {
    if (G.active && G.active.side === 'hero') playerAction('wait', null, null);
  } else if (action === 'undo') {
    cancelOrUndo();
  }
}

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  G.mouse.x = (e.clientX - rect.left) * (1280 / rect.width);
  G.mouse.y = (e.clientY - rect.top) * (800 / rect.height);
  const tile = tileFromMouse(G.mouse.x, G.mouse.y);
  const changed = JSON.stringify(tile) !== JSON.stringify(G.hoverTile);
  G.hoverTile = tile;
  if (changed && G.screen === 'battle') refreshForecast();
});

canvas.addEventListener('click', (e) => {
  initAudio();
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (1280 / rect.width);
  const my = (e.clientY - rect.top) * (800 / rect.height);
  for (let i = G.buttons.length - 1; i >= 0; i--) {
    const b = G.buttons[i];
    if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
      handleAction(b.action);
      return;
    }
  }
  const tile = tileFromMouse(mx, my);
  if (tile && G.screen === 'battle') boardClick(tile);
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  if (G.screen === 'battle') cancelOrUndo();
});

window.addEventListener('keydown', (e) => {
  initAudio();
  const k = e.key.toLowerCase();
  if (k === 'm') { G.muted = toggleMute(); return; }
  if (k === 'h') { handleAction(G.screen === 'help' ? 'closehelp' : 'help'); return; }
  if (G.screen === 'title' && (k === 'enter' || k === ' ')) { handleAction('mission:' + G.unlocked); return; }
  if (G.screen === 'brief' && k === 'enter') { handleAction('begin'); return; }
  if (G.screen !== 'battle') return;
  if (k === 'escape') { cancelOrUndo(); return; }
  if (k === 'a') { handleAction('attack'); return; }
  if (k === 'q') { handleAction('ability'); return; }
  if (k === 'e' || k === ' ') { e.preventDefault(); handleAction('wait'); return; }
  if (k === 'tab') {
    e.preventDefault();
    if (G.active) { G.cursor = { x: G.active.x, y: G.active.y }; G.hoverTile = G.cursor; refreshForecast(); }
    return;
  }
  const dirs = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0],
    w: [0, -1], s: [0, 1], d: [1, 0] };
  if (dirs[k]) {
    e.preventDefault();
    const cur = G.cursor || (G.active ? { x: G.active.x, y: G.active.y } : { x: 0, y: 0 });
    G.cursor = {
      x: Math.max(0, Math.min(GRID_W - 1, cur.x + dirs[k][0])),
      y: Math.max(0, Math.min(GRID_H - 1, cur.y + dirs[k][1])),
    };
    G.hoverTile = G.cursor;
    refreshForecast();
    return;
  }
  if (k === 'enter' && G.cursor) boardClick(G.cursor);
});

// ---------- frame loop ----------

function frame(t) {
  G.buttons = [];
  G.floaters = G.floaters.filter((f) => t - f.t0 < 1150);
  G.particles = G.particles.filter((p) => t - p.t0 < p.life);
  if (G.screen === 'title') drawTitle(G, ctx, t);
  else if (G.screen === 'brief') drawBrief(G, ctx, t);
  else if (G.screen === 'help') drawHelp(G, ctx, t);
  else if (G.screen === 'battle') drawBattle(G, ctx, t);
  else drawEnd(G, ctx, t);
  requestAnimationFrame(frame);
}

// Hooks the screenshot scenes use to stage real game states.
G.api = {
  startMission, computeTargets, refreshForecast, log, banner,
  reachableTiles: (u) => reachableTiles(G.mission, G.units, u),
  tileCX, tileCY,
};

window.AshenBanner = G; // handy for debugging and automated play tests
if (SHOT) stageShot(G, SHOT);
requestAnimationFrame(frame);
