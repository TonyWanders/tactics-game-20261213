// Ashen Banner - staged screenshot scenes behind ?shot=.
// Each scene sets up a real battle state through the same code paths
// the game itself uses (startMission, reachableTiles, the forecast),
// so a screenshot always shows the game's own rendering of a moment
// a player could reach: the title, a mid-battle move with forecast,
// a fireball about to land, and the victory screen.

export function stageShot(G, name) {
  const api = G.api;
  const place = (u, x, y, hp) => {
    u.x = x; u.y = y;
    u.px = api.tileCX(x); u.py = api.tileCY(y);
    if (hp !== undefined) u.hp = hp;
  };
  const byCls = (cls, side) => G.units.filter((u) => u.cls === cls && u.side === side);

  if (name === 'title') {
    G.unlocked = 2;
    G.stars = { ford: 3, thornwood: 2 };
    G.screen = 'title';
    return;
  }

  if (name === 'cover') {
    api.startMission(0);
    const [branna, tovin, isolde, sera, nix] = G.units.filter((u) => u.side === 'hero');
    const brutes = byCls('brute', 'foe'), slingers = byCls('slinger', 'foe');
    const wraith = byCls('wraith', 'foe')[0];
    place(branna, 9, 4, 24); branna.status.braced = 1;
    place(tovin, 7, 4, 20);
    place(isolde, 6, 5, 15);
    place(sera, 5, 6, 21);
    place(nix, 10, 5, 17);
    place(brutes[0], 10, 4, 18);
    place(brutes[1], 11, 6, 30);
    place(slingers[0], 12, 3, 18);
    place(wraith, 10, 8, 14); wraith.status.poison = 1;
    G.round = 3;
    G.queue = [tovin, wraith, nix, slingers[0], sera, brutes[0], isolde, branna, brutes[1]];
    G.queueDone = new Set();
    G.active = tovin;
    G.mode = 'move';
    G.reachable = api.reachableTiles(tovin);
    api.computeTargets(tovin);
    G.hoverTile = { x: 10, y: 4 };
    G.hint = 'Tovin to move. Blue tiles are reachable; red rings are in weapon range.';
    G.log = [
      'Nix slips behind Grath: flanking strike for 11.',
      'Ser Branna braces on the bridge. The ford will hold.',
    ];
    api.refreshForecast();
    G.inspect = tovin;
    G.banner = null;
    G.screen = 'battle';
    return;
  }

  if (name === 'fireball') {
    api.startMission(2);
    const [branna, tovin, isolde, sera, nix] = G.units.filter((u) => u.side === 'hero');
    const brutes = byCls('brute', 'foe'), hexers = byCls('hexer', 'foe');
    const slinger = byCls('slinger', 'foe')[0], wraiths = byCls('wraith', 'foe');
    place(branna, 6, 4, 21);
    place(tovin, 4, 3, 18);
    place(isolde, 7, 5, 18);
    place(sera, 5, 6, 19);
    place(nix, 7, 7, 14);
    place(brutes[0], 9, 5, 24);
    place(brutes[1], 10, 4, 26);
    place(slinger, 10, 6, 18);
    place(hexers[0], 11, 2, 17);
    place(hexers[1], 11, 8, 9);
    place(wraiths[0], 8, 3, 13);
    place(wraiths[1], 8, 7, 20);
    G.round = 4;
    G.queue = [isolde, wraiths[1], nix, hexers[0], sera, brutes[0], tovin, slinger, branna, wraiths[0], brutes[1], hexers[1]];
    G.queueDone = new Set();
    G.active = isolde;
    G.mode = 'aoe';
    G.reachable = null;
    G.targets = new Set();
    G.attackTargets = new Set();
    G.hoverTile = { x: 10, y: 5 };
    G.hint = 'Choose the centre of the fireball. Orange tiles burn.';
    G.log = [
      'The garrison bunches up in the chapel yard.',
      'Isolde: "Embers remember. So do I."',
    ];
    api.refreshForecast();
    G.inspect = isolde;
    G.banner = null;
    G.screen = 'battle';
    return;
  }

  if (name === 'victory') {
    api.startMission(0);
    const heroes = G.units.filter((u) => u.side === 'hero');
    const [branna, tovin, isolde, sera, nix] = heroes;
    place(branna, 10, 4, 22); place(tovin, 8, 3, 20); place(isolde, 7, 5, 13);
    place(sera, 8, 6, 21); place(nix, 11, 5, 16);
    for (const foe of G.units.filter((u) => u.side === 'foe')) {
      foe.hp = 0; foe.dying = performance.now() - 10000;
    }
    G.round = 6; G.kills = 4; G.damageDealt = 88;
    G.earnedStars = 3;
    G.levelUps = ['Ser Branna reaches level 2!', 'Nix reaches level 2!'];
    G.queue = [...heroes];
    G.queueDone = new Set(heroes);
    G.active = null;
    G.inspect = branna;
    G.mode = 'move'; G.reachable = null;
    G.targets = new Set(); G.attackTargets = new Set();
    G.forecastView = null;
    G.hint = 'The ford is yours.';
    G.log = ['The last raider breaks and runs. The Ember Ford is free.'];
    G.banner = null;
    G.screen = 'victory';
  }
}
