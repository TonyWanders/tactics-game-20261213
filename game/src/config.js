// Ashen Banner: Tactics of the Ember Vale - tuning, classes and terrain.
// Every number the battle engine and the renderer share lives here, so a
// balance change is one edit and the forecast panel never disagrees with
// the damage that actually lands.

export const GRID_W = 14;
export const GRID_H = 11;
export const TILE = 58;
export const BOARD_X = 18;
export const BOARD_Y = 74;
export const VIEW_W = 1280;
export const VIEW_H = 800;

// Terrain keyed by the single letters used in the mission maps.
// move: movement points to enter (99 = impassable). def: flat damage
// soaked. avoid: hit chance subtracted from an attacker. heal: HP
// restored at the start of the unit's turn while standing there.
export const TERRAIN = {
  '.': { name: 'Ember grass', move: 1, def: 0, avoid: 0, heal: 0, blurb: 'Open ground. No cover.' },
  '=': { name: 'Old road', move: 1, def: 0, avoid: 0, heal: 0, blurb: 'Fast going, no cover.' },
  'F': { name: 'Thornwood', move: 2, def: 1, avoid: 20, heal: 0, blurb: 'Cover: +1 DEF, attackers -20% hit.' },
  'H': { name: 'High hill', move: 2, def: 1, avoid: 10, heal: 0, blurb: 'High ground: +1 DEF, +10% hit, +1 range for bows and spells.' },
  'R': { name: 'Ruined fort', move: 1, def: 3, avoid: 15, heal: 3, blurb: 'Strong cover: +3 DEF, -15% hit, heals 3 HP a turn.' },
  'V': { name: 'Village', move: 1, def: 2, avoid: 10, heal: 4, blurb: 'Shelter: +2 DEF, heals 4 HP a turn.' },
  '~': { name: 'River', move: 99, def: 0, avoid: 0, heal: 0, blurb: 'Too deep to cross. Use a bridge.' },
  'B': { name: 'Stone bridge', move: 1, def: 0, avoid: 0, heal: 0, blurb: 'The only dry way over the river.' },
  'M': { name: 'Cinder peak', move: 99, def: 0, avoid: 0, heal: 0, blurb: 'Impassable rock.' },
  'W': { name: 'Keep wall', move: 99, def: 0, avoid: 0, heal: 0, blurb: 'Impassable wall.' },
  'S': { name: 'Ash flats', move: 2, def: 0, avoid: 5, heal: 0, blurb: 'Choking ash: slow going, slight cover.' },
};

// Unit classes. range is [min, max] in Manhattan tiles. ability is the
// class signature move, usable instead of a normal attack.
export const CLASSES = {
  knight: {
    title: 'Knight', hp: 34, atk: 10, def: 5, move: 4, speed: 5, range: [1, 1], hit: 90, crit: 5,
    weapon: 'Oathblade', color: '#3f7fbf', trim: '#d9e6f5',
    ability: { id: 'shieldwall', name: 'Shield Wall', cd: 3, kind: 'self', blurb: 'Brace: +6 DEF and immune to counters until your next turn.' },
    blurb: 'Armoured anchor. Holds bridges and chokepoints.',
  },
  archer: {
    title: 'Archer', hp: 22, atk: 9, def: 2, move: 5, speed: 8, range: [2, 3], hit: 88, crit: 15,
    weapon: 'Yew longbow', color: '#3d9e63', trim: '#e7f3df',
    ability: { id: 'volley', name: 'Pinning Volley', cd: 3, kind: 'foe', blurb: 'A shot that also pins: the target loses 2 MOV next turn.' },
    blurb: 'Strikes from 2 to 3 tiles. Deadly from a hill.',
  },
  mage: {
    title: 'Mage', hp: 20, atk: 12, def: 1, move: 4, speed: 6, range: [1, 2], hit: 86, crit: 10,
    weapon: 'Ember staff', color: '#8b4fc4', trim: '#f0e4fb',
    ability: { id: 'fireball', name: 'Fireball', cd: 3, kind: 'aoe', blurb: 'Blast a 3x3 area at range 3. Sets survivors burning.' },
    blurb: 'Fragile, but ignores half of enemy DEF.',
  },
  cleric: {
    title: 'Cleric', hp: 23, atk: 7, def: 3, move: 4, speed: 7, range: [1, 2], hit: 88, crit: 5,
    weapon: 'Dawn mace', color: '#d8a93c', trim: '#fdf3d7',
    ability: { id: 'mend', name: 'Mend', cd: 0, kind: 'ally', blurb: 'Restore 12 HP to an ally within 2 tiles. No cooldown.' },
    blurb: 'Keeps the banner standing. Heals instead of hitting.',
  },
  rogue: {
    title: 'Rogue', hp: 24, atk: 9, def: 3, move: 6, speed: 10, range: [1, 1], hit: 94, crit: 25,
    weapon: 'Twin fangs', color: '#4a5568', trim: '#cfe8e2',
    ability: { id: 'venom', name: 'Venom Strike', cd: 2, kind: 'foe', blurb: 'Strike and poison: 4 damage a turn for 2 turns.' },
    blurb: 'Fastest on the field. +4 damage when flanking.',
  },
  brute: {
    title: 'Ash Brute', hp: 28, atk: 10, def: 3, move: 4, speed: 4, range: [1, 1], hit: 82, crit: 10,
    weapon: 'Cinder axe', color: '#b34a3a', trim: '#f6ddd2',
    ability: { id: 'smash', name: 'Smash', cd: 3, kind: 'foe', blurb: 'A heavier swing: +4 damage, -10% hit.' },
    blurb: 'The Horde front line. Slow, hits like a falling gate.',
  },
  slinger: {
    title: 'Slinger', hp: 18, atk: 8, def: 1, move: 5, speed: 8, range: [2, 3], hit: 84, crit: 10,
    weapon: 'Lead sling', color: '#c46a2d', trim: '#fbe8d3',
    ability: { id: 'volley', name: 'Pinning Volley', cd: 3, kind: 'foe', blurb: 'A shot that also pins: the target loses 2 MOV next turn.' },
    blurb: 'Hurls lead from the back rank.',
  },
  hexer: {
    title: 'Hexer', hp: 17, atk: 10, def: 1, move: 4, speed: 6, range: [1, 2], hit: 85, crit: 8,
    weapon: 'Bone wand', color: '#7a3b5e', trim: '#f3dce9',
    ability: { id: 'fireball', name: 'Fireball', cd: 3, kind: 'aoe', blurb: 'Blast a 3x3 area at range 3. Sets survivors burning.' },
    blurb: 'Ash magic. Ignores half of your DEF.',
  },
  wraith: {
    title: 'Wraith', hp: 20, atk: 9, def: 2, move: 6, speed: 11, range: [1, 1], hit: 92, crit: 20,
    weapon: 'Grave chill', color: '#5e7a8c', trim: '#dcebf2',
    ability: { id: 'venom', name: 'Venom Strike', cd: 2, kind: 'foe', blurb: 'Strike and poison: 4 damage a turn for 2 turns.' },
    blurb: 'Drifts over ash. Strikes first, often.',
  },
  warlord: {
    title: 'Warlord', hp: 44, atk: 12, def: 5, move: 4, speed: 6, range: [1, 1], hit: 88, crit: 15,
    weapon: 'Bannerbreaker', color: '#8c2f39', trim: '#f7d9b0',
    ability: { id: 'smash', name: 'Smash', cd: 2, kind: 'foe', blurb: 'A heavier swing: +4 damage, -10% hit.' },
    blurb: 'Vex Morath, who burned the Vale. End him.',
  },
};

// The five heroes of the Ashen Banner. Names, faces and tempers are ours.
export const HEROES = [
  { cls: 'knight', name: 'Ser Branna', line: 'The bridge holds while I do.' },
  { cls: 'archer', name: 'Tovin', line: 'Wind is fair. Say the word.' },
  { cls: 'mage', name: 'Isolde', line: 'Embers remember. So do I.' },
  { cls: 'cleric', name: 'Mother Sera', line: 'No one falls while I breathe.' },
  { cls: 'rogue', name: 'Nix', line: 'They never watch their backs.' },
];

export const ENEMY_NAMES = {
  brute: ['Grath', 'Mog', 'Urzak', 'Bhall', 'Kreg', 'Ost'],
  slinger: ['Pell', 'Snik', 'Vardo', 'Ibb', 'Tamm'],
  hexer: ['Morwen', 'Sable', 'Yara', 'Odile'],
  wraith: ['The Pale One', 'Hush', 'Vesper', 'Mourn'],
  warlord: ['Vex Morath'],
};

export const DIFFICULTY = {
  story: { label: 'Story', enemyHp: 0.8, enemyAtk: -2, blurb: 'A gentler Vale. Learn the ropes.' },
  normal: { label: 'Normal', enemyHp: 1, enemyAtk: 0, blurb: 'The campaign as intended.' },
  hard: { label: 'Hard', enemyHp: 1.25, enemyAtk: 2, blurb: 'The Horde shows no mercy.' },
};

export const STATUS = {
  burn: { label: 'Burning', color: '#ff8a3c', tick: 3 },
  poison: { label: 'Poisoned', color: '#7ed957', tick: 4 },
  pinned: { label: 'Pinned', color: '#ffd166', tick: 0 },
  braced: { label: 'Braced', color: '#9fc5e8', tick: 0 },
};
