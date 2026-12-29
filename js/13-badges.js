/* Badges and the unlock animation.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* ---------- Badges ---------- */
/* tiers: 1 bronze, 2 silver, 3 gold, 4 legendary. s = secret (shown as ??? until unlocked) */
const B = (id, ic, n, d, t, p, sec) => ({ id, ic, n, d, t, p, sec: !!sec });
const BADGES = [
  [
    "Collecting",
    [
      B("first", "🃏", "First pull", "Add your first card", 1, c => [c.cards, 1]),
      B("c10", "🎴", "Starter kit", "Own 10 cards", 1, c => [c.cards, 10]),
      B("c50", "📚", "Getting serious", "Own 50 cards", 1, c => [c.cards, 50]),
      B("c100", "💯", "Centurion", "Own 100 cards", 2, c => [c.cards, 100]),
      B("c250", "🗃️", "Hoarder", "Own 250 cards", 2, c => [c.cards, 250]),
      B("c500", "🏰", "Vault keeper", "Own 500 cards", 3, c => [c.cards, 500]),
      B("c1000", "🐉", "Dragon's hoard", "Own 1,000 cards", 4, c => [c.cards, 1000]),
      B("u100", "🧩", "Variety pack", "Own 100 different cards", 2, c => [c.unique, 100]),
      B("u300", "🗂️", "Card catalogue", "Own 300 different cards", 3, c => [c.unique, 300]),
      B("playset", "4️⃣", "Playset", "Own 4 copies of the same card", 1, c => [c.maxQty, 4]),
      B("stock", "📦", "Stockpile", "Own 10 copies of the same card", 2, c => [c.maxQty, 10]),
      B("foil", "✨", "Shiny!", "Add a foil card", 1, c => [c.foils, 1]),
      B("foil10", "🪩", "Disco ball", "Own 10 foil cards", 2, c => [c.foils, 10]),
      B("foil25", "🌟", "Blinded by the light", "Own 25 foil cards", 3, c => [c.foils, 25]),
      B("mythic", "🔶", "Mythic", "Own a mythic rare", 1, c => [c.mythics, 1]),
      B("mythic10", "🔥", "Mythic collector", "Own 10 mythic rares", 3, c => [c.mythics, 10]),
      B("rarities", "🎚️", "Full spread", "Own a common, uncommon, rare and mythic", 1, c => [c.rarities, 4]),
      B("legend10", "👑", "Legendary", "Own 10 legendary cards", 2, c => [c.legends, 10]),
      B("pw", "🌀", "Walker", "Own a planeswalker", 1, c => [c.walkers, 1]),
      B("dfc", "🔄", "Two-faced", "Own a double-faced card", 1, c => [c.dfc, 1]),
      B("lands10", "🏞️", "Landlord", "Own 10 non-basic lands", 2, c => [c.nonbasic, 10]),
      B("old", "📜", "Old school", "Own a card printed before 2000", 3, c => [c.oldest < 2000 ? 1 : 0, 1]),
      B("fresh", "🆕", "Fresh off the press", "Own a card from a set released in the last 30 days", 1, c => [
        c.fresh,
        1,
      ]),
      B("dmg", "🩹", "Well loved", "Own a card in Damaged condition", 1, c => [c.dmg, 1]),
      B("tag", "🏷️", "Organised", "Tag a card", 1, c => [c.tags, 1]),
      B("tags5", "🗄️", "Librarian", "Use 5 different tags", 2, c => [c.tagKinds, 5]),
    ],
  ],
  [
    "Colours & tribes",
    [
      B("rainbow", "🌈", "Taste the rainbow", "Own a card of every colour", 1, c => [c.colours, 5]),
      B("gold10", "🟡", "Gold rush", "Own 10 multicoloured cards", 2, c => [c.multi, 10]),
      B("wubrg", "🖐️", "Five-colour madness", "Own a card that's all five colours", 3, c => [c.five, 1]),
      B("artifacts", "⚙️", "Iron works", "Own 10 colourless cards", 2, c => [c.colourless, 10]),
      B("angels", "😇", "Choir of angels", "Own 10 Angels", 2, c => [c.tribe.angel, 10]),
      B("dragons", "🐲", "Dragon tamer", "Own 10 Dragons", 2, c => [c.tribe.dragon, 10]),
      B("zombies", "🧟", "Undead army", "Own 10 Zombies", 2, c => [c.tribe.zombie, 10]),
      B("elves", "🧝", "Elf-bound", "Own 10 Elves", 2, c => [c.tribe.elf, 10]),
      B("goblins", "👺", "Goblin gang", "Own 10 Goblins", 2, c => [c.tribe.goblin, 10]),
      B("vampires", "🧛", "Bloodline", "Own 10 Vampires", 2, c => [c.tribe.vampire, 10]),
      B("merfolk", "🧜", "School of fish", "Own 10 Merfolk", 2, c => [c.tribe.merfolk, 10]),
      B("cats", "🐈", "Crazy cat person", "Own 10 Cats", 2, c => [c.tribe.cat, 10]),
    ],
  ],
  [
    "Value",
    [
      B("v50", "💷", "Fifty quid", "Collection worth £50", 1, c => [c.value, 50]),
      B("v100", "💰", "Ton up", "Collection worth £100", 2, c => [c.value, 100]),
      B("v250", "💎", "High roller", "Collection worth £250", 2, c => [c.value, 250]),
      B("v500", "🏦", "Treasure trove", "Collection worth £500", 3, c => [c.value, 500]),
      B("v1000", "🪙", "Dragon's gold", "Collection worth £1,000", 4, c => [c.value, 1000]),
      B("big", "🤑", "Big money", "Own a card worth £10 or more", 1, c => [c.top, 10]),
      B("chase", "🎯", "Chase card", "Own a card worth £25 or more", 2, c => [c.top, 25]),
      B("grail", "🏺", "The grail", "Own a card worth £100 or more", 4, c => [c.top, 100]),
      B("green", "📈", "In the green", "Your collection is up £10 since you added it", 2, c => [c.gain, 10]),
      B("spike", "🚀", "Spike!", "A card's value jumps 50% or more since you added it", 2, c => [c.spike, 1]),
    ],
  ],
  [
    "Wishlist",
    [
      B("wish", "⭐", "Wishful thinking", "Add a card to your wishlist", 1, c => [c.wishes, 1]),
      B("wish10", "🛒", "Shopping list", "Have 10 cards on your wishlist", 1, c => [c.wishes, 10]),
      B("bargain", "🏷️", "Bargain hunter", "A wishlist card drops to your target price", 2, c => [c.wishHit, 1]),
      B("dream", "🌠", "Dream come true", "Move a card from your wishlist into your collection", 2, c => [
        c.fromWish,
        1,
      ]),
    ],
  ],
  [
    "Sets",
    [
      B("set25", "🧭", "Explorer", "Get any set to 25%", 1, c => [c.bestSet, 25]),
      B("set50", "🗺️", "Halfway there", "Get any set to 50%", 2, c => [c.bestSet, 50]),
      B("set75", "⛰️", "Almost there", "Get any set to 75%", 3, c => [c.bestSet, 75]),
      B("set100", "🏆", "Completionist", "Complete a set", 4, c => [c.bestSet, 100]),
      B("sets3", "🎖️", "Set collector", "Complete 3 sets", 4, c => [c.setsDone, 3]),
      B("sets10", "🌍", "Multiverse traveller", "Own cards from 10 different sets", 1, c => [c.setsOwned, 10]),
      B("sets25", "🪐", "Plane hopper", "Own cards from 25 different sets", 2, c => [c.setsOwned, 25]),
      B("tourist", "🔭", "Tourist", "Browse 5 different sets in the set browser", 1, c => [c.flags.sets, 5]),
    ],
  ],
  [
    "Playing",
    [
      B("game", "🎲", "Let's play", "Log your first game", 1, c => [c.games, 1]),
      B("g10", "🃏", "Regular", "Play 10 games", 1, c => [c.games, 10]),
      B("g25", "📅", "Dedicated", "Play 25 games", 2, c => [c.games, 25]),
      B("g50", "🎖️", "Veteran", "Play 50 games", 3, c => [c.games, 50]),
      B("g100", "🏛️", "Legend of the table", "Play 100 games", 4, c => [c.games, 100]),
      B("win", "🥇", "First blood", "Win a game", 1, c => [c.wins, 1]),
      B("win10", "🏅", "Champion", "Win 10 games", 2, c => [c.wins, 10]),
      B("win25", "🏆", "Conqueror", "Win 25 games", 3, c => [c.wins, 25]),
      B("win50", "👑", "Planeswalker supreme", "Win 50 games", 4, c => [c.wins, 50]),
      B("streak3", "🔥", "On fire", "Win 3 games in a row", 2, c => [c.bestStreak, 3]),
      B("streak5", "⚡", "Unstoppable", "Win 5 games in a row", 3, c => [c.bestStreak, 5]),
      B("streak10", "☄️", "Godlike", "Win 10 games in a row", 4, c => [c.bestStreak, 10]),
      B("comeback", "🦅", "Never give up", "Win straight after losing 3 in a row", 2, c => [c.comeback, 1]),
      B("draw", "🤝", "Honours even", "Log a drawn game", 1, c => [c.draws, 1]),
      B("multi", "🎪", "Multiplayer mayhem", "Win a game with 4 or more players", 2, c => [c.bigWin, 1]),
      B("cmdr", "🧙", "Commander", "Play a Commander game", 1, c => [c.commander, 1]),
      B("rival", "⚔️", "Nemesis", "Play 10 games against the same opponent", 2, c => [c.rival, 10]),
      B("weekend", "🛋️", "Weekend warrior", "Log a game played on a weekend", 1, c => [c.weekend, 1]),
      B("gnight", "🌙", "Game night", "Play 4 games in one day", 1, c => [c.bestDay, 4]),
      B("marathon", "🏃", "Marathon", "Play 8 games in one day", 3, c => [c.bestDay, 8]),
      B("deadheat", "🪢", "Dead heat", "End a game night of 4+ games all square", 2, c => [c.evenNight, 1]),
      B("revenge", "😤", "Sweet revenge", "Beat someone straight after they beat you", 1, c => [c.revenge, 1]),
      B("scribe", "✍️", "Scorekeeper", "Log 10 games yourself", 2, c => [c.logged, 10]),
      B("pod", "🔗", "Full table", "Finish a life counter game with a friend linked to their seat", 1, c => [
        c.flags.podlog,
        1,
      ]),
      B("cmdkill", "⚔️", "Commander's wrath", "Knock someone out with 21 commander damage", 2, c => [
        c.flags.cmdkill,
        1,
      ]),
      B("mvp", "🏅", "Night MVP", "Win the most games on a game night", 1, c => [c.mvps, 1]),
      B("mvp5", "🌟", "Player of the season", "Be night MVP 5 times", 3, c => [c.mvps, 5]),
      B("champ", "🏆", "Champion of the month", "Top a month's table with 5 or more games", 3, c => [c.champ, 1]),
      B("matchup", "🎯", "Got your number", "Go 3–0 or better in one deck matchup", 2, c => [c.mu30, 1]),
      B("wrapped", "🎁", "That's a wrap", "Open your Spellbinder Wrapped", 1, c => [c.flags.wrapped, 1]),
      B("spin", "🎡", "Spin the wheel", "Let Spellbinder pick who goes first", 1, c => [c.flags.spin, 1], 1),
      B("table", "❤️", "Table ready", "Finish a game with the life counter", 1, c => [c.flags.life, 1]),
    ],
  ],
  [
    "Decks",
    [
      B("deck", "🛠️", "Deckbuilder", "Save your first deck", 1, c => [c.decks, 1]),
      B("deck3", "🧰", "Toolbox", "Save 3 decks", 2, c => [c.decks, 3]),
      B("deck10", "🏗️", "Architect", "Save 10 decks", 3, c => [c.decks, 10]),
      B("mono", "⚪", "Purist", "Save a mono-colour deck", 1, c => [c.monoDeck, 1]),
      B("tri", "🔺", "Rainbow road", "Save a deck with 3 or more colours", 2, c => [c.triDeck, 1]),
      B("quick", "⏱️", "Quick draw", "Save a 40-card deck", 1, c => [c.quickDeck, 1]),
      B("upgrade", "⬆️", "Glow up", "Make a swap from Upgrade paths", 1, c => [c.flags.upgrade, 1]),
      B("combat", "⚔️", "Combat trick", "Work out a fight with the combat simulator", 1, c => [c.flags.combat, 1]),
      B("goldfish", "🐟", "Goldfish", "Draw a sample hand from one of your decks", 1, c => [c.flags.fish, 1]),
      B("crunch", "🎲", "Number cruncher", "Test 1,000 opening hands of a deck", 1, c => [c.flags.sim, 1]),
      B("mull5", "🙈", "Down to five", "Mulligan twice in Goldfish", 1, c => [c.flags.mull5, 1], 1),
      B("deckwin", "🧪", "It works!", "Win with a deck you built in Spellbinder", 2, c => [c.deckWin, 1]),
      B("deckwin5", "🎯", "Deck master", "Win 5 games with the same deck", 3, c => [c.deckBest, 5]),
      B("decks3win", "🎭", "Versatile", "Win with 3 different decks", 3, c => [c.decksWon, 3]),
    ],
  ],
  [
    "Packs",
    [
      B("pack", "📦", "Crack a pack", "Log a pack you opened", 1, c => [c.packs, 1]),
      B("pack10", "🎁", "Pack addict", "Log 10 packs", 2, c => [c.packs, 10]),
      B("pack25", "🐀", "Pack rat", "Log 25 packs", 3, c => [c.packs, 25]),
      B("profit", "📈", "Paid for itself", "Open a pack worth more than you paid", 1, c => [c.profit, 1]),
      B("hot", "🌶️", "Hot streak", "Open 3 profitable packs in a row", 3, c => [c.profitRun, 3]),
      B("jackpot", "🎰", "Jackpot", "Pull a card worth £10+ from a pack", 3, c => [c.packTop, 10]),
      B("collector", "💠", "Fancy", "Log a collector booster", 1, c => [c.collector, 1]),
      B("foilpull", "✨", "Foil pull", "Pull a foil from a pack", 1, c => [c.foilPull, 1]),
      B("box", "📊", "Box breaker", "Pull £100 of cards from packs in total", 3, c => [c.pulled, 100]),
      B("house", "🏠", "The house always wins", "Be up overall after 5 or more packs", 3, c => [
        c.packs >= 5 && c.packNet > 0 ? 1 : 0,
        1,
      ]),
    ],
  ],
  [
    "Friends",
    [
      B("friend", "🤝", "Better together", "Send your first friend request", 1, c => [c.shares, 1]),
      B("mates", "🫂", "Best mates", "Make your first friend", 1, c => [c.mutual, 1]),
      B("butterfly", "🦋", "Social butterfly", "Have 3 friends", 2, c => [c.mutual, 3]),
      B("witness", "📝", "On the record", "Appear in a game a friend logged", 1, c => [c.inFriendLog, 1]),
      B("together10", "🎲", "Same time next week?", "Play 10 games with friends", 2, c => [c.withFriends, 10]),
      B("crew", "👥", "The whole crew", "Play a game with 3 or more friends", 3, c => [c.crew, 1]),
      B("linked", "🔗", "Paper trail", "Link an old game to a friend's account", 1, c => [c.flags.linked, 1]),
      B("snoop", "👀", "Nosy neighbour", "Compare collections 5 times", 1, c => [c.flags.compare, 5]),
      B("wishmaker", "🧞", "Wish granter", "Own a card that's on a friend's wishlist", 2, c => [c.flags.wishmaker, 1]),
    ],
  ],
  [
    "Learning & exploring",
    [
      B("rules", "📖", "Rules lawyer", "Look up 10 different keywords", 1, c => [c.kws, 10]),
      B("rules25", "⚖️", "Walking rulebook", "Look up 25 different keywords", 2, c => [c.kws, 25]),
      B("judge", "🧑‍⚖️", "Judge", "Read the official rulings on 5 cards", 2, c => [c.flags.rulings, 5]),
      B("art", "🖼️", "Art lover", "Download a card image", 1, c => [c.flags.download, 1]),
      B("binder", "📒", "Binder flipper", "Flip through your collection in Binder view", 1, c => [c.flags.binder, 1]),
      B("csv", "📥", "Bulk loader", "Import cards from a CSV", 1, c => [c.flags.csv, 1]),
      B("rapid", "🎙", "Rapid fire", "Add a batch of cards by voice or from a list", 1, c => [c.flags.bulk, 1]),
      B("movingin", "🧳", "Moving in", "Import a deck from Archidekt, Moxfield or Arena", 1, c => [c.flags.deckimp, 1]),
      B("night", "🦉", "Night owl", "Use Spellbinder between midnight and 5am", 1, c => [c.flags.night, 1], 1),
      B("early", "🐓", "Early bird", "Use Spellbinder between 5am and 7am", 1, c => [c.flags.early, 1], 1),
      B("neg", "💀", "Overkill", "Knock someone below 0 life on the life counter", 1, c => [c.flags.neg, 1], 1),
      B("bigdeal", "🃏", "Big spender", "Log a pack that cost £20 or more", 2, c => [c.flags.big, 1], 1),
    ],
  ],
  [
    "Meta",
    [
      B("b10", "🏵️", "Achievement hunter", "Unlock 10 badges", 1, c => [c.badges, 10]),
      B("b25", "🎗️", "Trophy cabinet", "Unlock 25 badges", 2, c => [c.badges, 25]),
      B("b50", "🏆", "Hall of fame", "Unlock 50 badges", 3, c => [c.badges, 50]),
      B("b75", "🌌", "Spellbinder legend", "Unlock 75 badges", 4, c => [c.badges, 75]),
    ],
  ],
];
const BLIST = BADGES.flatMap(([cat, l]) => l.map(b => ({ ...b, cat })));
const TIERS = ["", "Bronze", "Silver", "Gold", "Legendary"];
let BG = null,
  badgesReady = false,
  bdgQ = [],
  bdgT;
const bKey = () => "spellbinder.badges." + (user ? user.id : "guest");
function flags() {
  try {
    return JSON.parse(lsGet("spellbinder.flags") || "{}") || {};
  } catch (e) {
    return {};
  }
}
function flag(k, val) {
  const f = flags();
  if (val !== undefined) {
    if (Array.isArray(f[k]) || typeof val === "string") {
      const a = new Set(Array.isArray(f[k]) ? f[k] : []);
      a.add(val);
      f[k] = [...a].slice(0, 200);
    }
  } else f[k] = (+f[k] || 0) + 1;
  lsSet("spellbinder.flags", JSON.stringify(f));
  queueBadges();
}
function badgeCtx() {
  const o = own(),
    cnt = o.reduce((a, i) => a + i.qty, 0),
    cols = new Set(o.flatMap(i => i.card.colors)),
    cs = o.map(i => ({ i, c: calc(i) }));
  const by = new Map();
  for (const i of o) {
    const k = fname(i.card.name);
    by.set(k, (by.get(k) || 0) + i.qty);
  }
  const typ = re => o.filter(i => re.test(i.card.type || "")).reduce((a, i) => a + i.qty, 0),
    tribe = {};
  for (const t of ["angel", "dragon", "zombie", "elf", "goblin", "vampire", "merfolk", "cat"])
    tribe[t] = typ(new RegExp("—.*\\b" + (t === "elf" ? "elf|elves" : t) + "\\b", "i"));
  let best = 0,
    done = 0;
  if (SETS) {
    const bs = new Map();
    for (const i of o) {
      if (!bs.has(i.card.code)) bs.set(i.card.code, new Set());
      bs.get(i.card.code).add(i.card.num);
    }
    for (const [k, nums] of bs) {
      const x = SETS.find(z => z.code === k);
      if (!x || !x.size || x.size < 20) continue;
      const got = [...nums].filter(n => {
          const v = parseInt(n);
          return String(v) === n && v >= 1 && v <= x.size;
        }).length,
        pc = (got / x.size) * 100;
      best = Math.max(best, pc);
      if (pc >= 100) done++;
    }
  }
  const games = allGames(),
    me = meKey(),
    mine = games.filter(g => g.players.some(p => pkey(p) === me)).sort(byPlayed);
  let wins = 0,
    run = 0,
    bestRun = 0,
    lossRun = 0,
    comeback = 0,
    draws = 0,
    bigWin = 0,
    commander = 0,
    weekend = 0,
    deckWin = 0;
  const dn = new Set(D.list.map(d => d.name.toLowerCase())),
    opp = new Map(),
    dw = new Map();
  for (const g of mine) {
    const p = g.players.find(p => pkey(p) === me),
      anyWin = g.players.some(x => x.won);
    if (/commander/i.test(g.format)) commander++;
    if (g.date) {
      const d = new Date(g.date + "T12:00:00").getDay();
      if (d === 0 || d === 6) weekend++;
    }
    for (const x of g.players) if (pkey(x) !== me) opp.set(pkey(x), (opp.get(pkey(x)) || 0) + 1);
    if (!anyWin) {
      draws++;
      run = 0;
      continue;
    }
    if (p.won) {
      wins++;
      run++;
      bestRun = Math.max(bestRun, run);
      if (lossRun >= 3) comeback = 1;
      lossRun = 0;
      if (g.players.length >= 4) bigWin = 1;
      if (p.deck) {
        const k = p.deck.toLowerCase();
        dw.set(k, (dw.get(k) || 0) + 1);
        if (dn.has(k)) deckWin++;
      }
    } else {
      run = 0;
      lossRun++;
    }
  }
  /* game nights, revenge and shared games */
  const byDay = new Map(),
    lastVs = new Map();
  let revenge = 0,
    crew = 0;
  const frSet = new Set(friendIds());
  for (const g of mine) {
    const p = g.players.find(p => pkey(p) === me),
      r = g.players.some(x => x.won) ? (p.won ? "W" : "L") : "D";
    const d = byDay.get(g.date) || { n: 0, w: 0, l: 0 };
    d.n++;
    if (r === "W") d.w++;
    if (r === "L") d.l++;
    byDay.set(g.date, d);
    for (const o of g.players)
      if (pkey(o) !== me) {
        const k = pkey(o);
        if (r === "W" && lastVs.get(k) === "L") revenge = 1;
        lastVs.set(k, r);
      }
    if (g.players.filter(x => x.uid && frSet.has(x.uid)).length >= 3) crew = 1;
  }
  const days = [...byDay.values()],
    bestDay = Math.max(0, ...days.map(d => d.n)),
    evenNight = days.some(d => d.n >= 4 && d.w === d.l) ? 1 : 0;
  let mvps = 0,
    champ = 0;
  {
    const nights = new Map();
    for (const g of games) {
      if (!nights.has(g.date)) nights.set(g.date, []);
      nights.get(g.date).push(g);
    }
    for (const gs of nights.values()) {
      const mv = nightMvp(gs);
      if (mv && mv.who.some(x => x.key === me)) mvps++;
    }
    const cur = monthKey(today());
    for (const mk of new Set(games.map(g => monthKey(g.date)).filter(k => k && k < cur))) {
      const t = seasonTable(games.filter(g => monthKey(g.date) === mk));
      if (t[0] && t[0].key === me && t[0].n >= 5 && t[0].w > ((t[1] || {}).w || 0)) champ = 1;
    }
  }
  const mu30 = gameStats(games).matchups.some(m => m.w >= 3 && m.l === 0) ? 1 : 0;
  const inFriendLog = G.friends.filter(g => g.players.some(p => pkey(p) === me)).length,
    logged = G.mine.length,
    withFriends = mine.filter(g => g.players.some(x => x.uid && frSet.has(x.uid))).length;
  let kws = 0;
  try {
    kws = (JSON.parse(lsGet("spellbinder.kwseen") || "[]") || []).length;
  } catch (e) {}
  const F = flags(),
    fl = {
      linked: +F.linked || 0,
      combat: +F.combat || 0,
      upgrade: +F.upgrade || 0,
      fish: +F.fish || 0,
      sim: +F.sim || 0,
      mull5: +F.mull5 || 0,
      bulk: +F.bulk || 0,
      deckimp: +F.deckimp || 0,
      podlog: +F.podlog || 0,
      cmdkill: +F.cmdkill || 0,
      wrapped: +F.wrapped || 0,
      spin: +F.spin || 0,
      sets: (F.sets || []).length,
      life: +F.life || 0,
      compare: +F.compare || 0,
      wishmaker: +F.wishmaker || 0,
      rulings: (F.rulings || []).length,
      download: +F.download || 0,
      binder: +F.binder || 0,
      csv: +F.csv || 0,
      night: +F.night || 0,
      early: +F.early || 0,
      neg: +F.neg || 0,
      big: +F.big || 0,
    };
  const pk = PK.list,
    profits = packEntries(pk) // a box is one buy, however many packs are in it
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(p => p.paid > 0 && packVal(p, true) > p.paid);
  let pr = 0,
    prBest = 0;
  for (const x of profits) {
    pr = x ? pr + 1 : 0;
    prBest = Math.max(prBest, pr);
  }
  const pulled = pk.reduce((a, p) => a + packVal(p, true), 0),
    paid = pk.reduce((a, p) => a + p.paid, 0);
  const tot = cs.reduce((a, x) => a + (x.c.gain || 0), 0);
  return {
    cards: cnt,
    unique: by.size,
    maxQty: Math.max(0, ...by.values()),
    value: cs.reduce((a, x) => a + (x.c.value || 0), 0),
    top: Math.max(0, ...o.map(i => unit(i.card, i.finish)?.v || 0)),
    foils: o.filter(i => i.finish !== "nonfoil").reduce((a, i) => a + i.qty, 0),
    mythics: o.filter(i => i.card.rarity === "mythic").reduce((a, i) => a + i.qty, 0),
    rarities: new Set(o.map(i => i.card.rarity).filter(r => ["common", "uncommon", "rare", "mythic"].includes(r))).size,
    legends: typ(/\bLegendary\b/),
    walkers: typ(/\bPlaneswalker\b/),
    dfc: o.filter(i => i.card.back).length,
    nonbasic: o
      .filter(i => /\bLand\b/.test(i.card.type) && !/\bBasic\b/.test(i.card.type))
      .reduce((a, i) => a + i.qty, 0),
    oldest: Math.min(9999, ...o.map(i => parseInt((i.card.released || "9999").slice(0, 4)) || 9999)),
    fresh: o.filter(
      i =>
        i.card.released &&
        Date.now() - new Date(i.card.released) < 30 * 864e5 &&
        new Date(i.card.released) <= Date.now()
    ).length,
    dmg: o.filter(i => i.cond === "Damaged").length,
    tags: o.filter(i => (i.tags || []).length).length,
    tagKinds: new Set(o.flatMap(i => i.tags || [])).size,
    colours: ["W", "U", "B", "R", "G"].filter(c => cols.has(c)).length,
    multi: o.filter(i => i.card.colors.length > 1).reduce((a, i) => a + i.qty, 0),
    five: o.filter(i => i.card.colors.length === 5).length,
    colourless: o.filter(i => !i.card.colors.length && !/\bLand\b/.test(i.card.type)).reduce((a, i) => a + i.qty, 0),
    tribe,
    gain: tot,
    spike: cs.filter(x => x.c.base > 0 && x.c.gain >= 1 && x.c.gain / x.c.base >= 0.5).length,
    wishes: wishes().length,
    wishHit: wishes().filter(i => hit(i, calc(i))).length,
    fromWish: o.filter(i => i.wasWish).length,
    bestSet: Math.floor(best),
    setsDone: done,
    setsOwned: new Set(o.map(i => i.card.code)).size,
    games: mine.length,
    wins,
    bestStreak: bestRun,
    comeback,
    draws,
    bigWin,
    commander,
    weekend,
    rival: Math.max(0, ...opp.values()),
    deckWin,
    deckBest: Math.max(0, ...dw.values()),
    decksWon: [...dw.keys()].length,
    decks: D.list.length,
    monoDeck: D.list.filter(d => d.cols.length === 1).length,
    triDeck: D.list.filter(d => d.cols.length >= 3).length,
    quickDeck: D.list.filter(d => d.size === 40).length,
    packs: packCount(pk),
    profit: profits.filter(Boolean).length,
    profitRun: prBest,
    packTop: Math.max(0, ...pk.flatMap(p => p.cards.map(c => c.v))),
    collector: pk.filter(p => p.type === "Collector booster").length,
    foilPull: pk.filter(p => p.cards.some(c => c.finish !== "nonfoil")).length,
    pulled,
    packNet: pulled - paid,
    shares: FR.out.length,
    mutual: FR.out.filter(x => FR.in.includes(x)).length,
    bestDay,
    evenNight,
    revenge,
    crew,
    inFriendLog,
    logged,
    withFriends,
    mvps,
    champ,
    mu30,
    flags: fl,
    kws,
    badges: BG ? Object.keys(BG).length : 0,
  };
}
async function loadBadgeStore() {
  let m = null;
  try {
    m = JSON.parse(lsGet(bKey()) || "null");
  } catch (e) {}
  if (db && user) {
    try {
      const { data } = await db
        .from("games")
        .select("data")
        .eq("user_id", user.id)
        .eq("id", "meta:badges")
        .maybeSingle();
      const r = data && data.data && data.data.earned;
      if (r && typeof r === "object") {
        m = m || {};
        for (const k in r) if (BLIST.some(b => b.id === k)) m[k] = Math.min(m[k] || Infinity, +r[k] || Date.now());
      }
    } catch (e) {}
  }
  BG = m;
}
function saveBadgeStore() {
  lsSet(bKey(), JSON.stringify(BG));
  if (!(db && user)) return;
  const uid = user.id;
  /* union with the saved list first, so one device never wipes badges another device earned */
  db.from("games")
    .select("data")
    .eq("user_id", uid)
    .eq("id", "meta:badges")
    .maybeSingle()
    .then(({ data }) => {
      const r = data?.data?.earned,
        m = { ...BG };
      if (r && typeof r === "object")
        for (const k in r) if (BLIST.some(b => b.id === k)) m[k] = Math.min(m[k] || Infinity, +r[k] || Date.now());
      if (user?.id !== uid) return;
      for (const k in m)
        if (!BG[k]) {
          BG[k] = m[k];
        }
      lsSet(bKey(), JSON.stringify(BG));
      drawBadgeBtn();
      return db.from("games").upsert({ user_id: uid, id: "meta:badges", data: { kind: "badges", earned: m } });
    })
    .then(
      () => {},
      () => {}
    );
}
let bq;
function queueBadges() {
  if (!badgesReady) return;
  clearTimeout(bq);
  bq = setTimeout(checkBadges, 700);
}
function checkBadges() {
  if (!badgesReady) return;
  const fresh = [],
    first = BG === null;
  BG = BG || {};
  const h = new Date().getHours();
  if (h < 5) flagOnce("night");
  else if (h < 7) flagOnce("early");
  for (let pass = 0; pass < 2; pass++) {
    const c = badgeCtx();
    for (const b of BLIST) {
      const [cur, t] = b.p(c);
      if (cur >= t && !BG[b.id]) {
        BG[b.id] = Date.now();
        fresh.push(b);
      }
    }
  }
  drawBadgeBtn();
  if (!fresh.length) {
    if (first) saveBadgeStore();
    return;
  }
  saveBadgeStore();
  if (first && fresh.length > 2)
    showBadgePop({
      ic: "🏅",
      n: `${fresh.length} badges unlocked`,
      d: "For everything you've done so far. Tap Badges to see them.",
    });
  else fresh.forEach(showBadgePop);
  if ($("badgeDlg").open) drawBadges();
}
function flagOnce(k) {
  const f = flags();
  if (!f[k]) {
    f[k] = 1;
    lsSet("spellbinder.flags", JSON.stringify(f));
  }
}
function drawBadgeBtn() {
  const n = BG ? Object.keys(BG).length : 0;
  $("badgeN").textContent = n ? `${n}` : "Badges";
  $("badgeBtn").classList.toggle("nobdg", !n);
  $("badgeBtn").title = `Badges: ${n} of ${BLIST.length}`;
}
function showBadgePop(b) {
  if (lsGet("spellbinder.nopop")) return;
  /* switch used by the automated tests */ bdgQ.push(b);
  if (bdgQ.length === 1) nextBadgePop();
}
function nextBadgePop() {
  const el = $("bdgPop"),
    b = bdgQ[0];
  if (!b) {
    try {
      el.hidePopover();
    } catch (e) {}
    return;
  }
  try {
    el.hidePopover();
  } catch (e) {}
  const host = [...document.querySelectorAll("dialog[open]")].pop() || document.body;
  if (el.parentNode !== host) host.appendChild(el);
  const cols = ["#ffe29a", "#8f7bff", "#4fd69c", "#ff7a85", "#5ab0ff", "#ffb86b"];
  el.innerHTML = `<div class="bpw t${b.t || 3}"><span class="ring"></span><div class="medal">${esc(b.ic)}</div><div class="k">${b.t ? TIERS[b.t] + " badge unlocked" : "Badge unlocked"}</div><div class="t">${esc(b.n)}</div><div class="d">${esc(b.d)}</div>${Array.from(
    { length: 22 },
    (_, i) => {
      const a = (i / 22) * 6.283 + Math.random() * 0.3,
        dd = 120 + Math.random() * 120;
      return `<i style="--c:${cols[i % 6]};--x:${Math.round(Math.cos(a) * dd)}px;--y:${Math.round(Math.sin(a) * dd)}px;--r:${Math.round(Math.random() * 720 - 360)}deg"></i>`;
    }
  ).join("")}</div>`;
  try {
    el.hidePopover();
  } catch (e) {}
  try {
    el.showPopover();
  } catch (e) {}
  clearTimeout(bdgT);
  bdgT = setTimeout(doneBadgePop, 3400);
}
function doneBadgePop() {
  clearTimeout(bdgT);
  bdgQ.shift();
  if (bdgQ.length) nextBadgePop();
  else
    try {
      $("bdgPop").hidePopover();
    } catch (e) {}
}
$("bdgPop").onclick = doneBadgePop;
let bdgF = "all",
  bdgNew = 0; /* opened from "You unlocked 4 new badges": show the ones earned since then first */
function drawBadges() {
  const v = $("bdgView"),
    y = $("badgeDlg").scrollTop;
  drawBadges_();
  $("badgeDlg").scrollTop = y;
}
function drawBadges_() {
  const c = badgeCtx(),
    n = BG ? Object.keys(BG).length : 0,
    tot = BLIST.length,
    pct = b => {
      const [cur, t] = b.p(c);
      return Math.min(1, cur / t);
    };
  $("bdgCount").textContent = `${n} of ${tot} unlocked`;
  const newB = bdgNew ? BLIST.filter(b => BG && new Date(BG[b.id] || 0).getTime() > bdgNew) : [];
  const next = BLIST.filter(b => !(BG && BG[b.id]) && !b.sec && b.p(c)[1] > 1)
    .sort((a, b) => pct(b) - pct(a))
    .slice(0, 3);
  const tile = b => {
    const at = BG && BG[b.id],
      [cur, t] = b.p(c),
      money = /value|top|gain|pulled/.test(b.p.toString());
    if (!at && b.sec)
      return `<div class="bdg lock sec"><div class="medal">❔</div><b>Secret badge</b><div class="meta">Keep playing to discover it</div></div>`;
    return `<div class="bdg t${b.t}${at ? "" : " lock"}"><div class="medal">${esc(b.ic)}</div><b>${esc(b.n)}</b><div class="meta">${esc(b.d)}</div><div class="tier">${TIERS[b.t]}</div>${at ? `<div class="meta">Unlocked ${new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</div>` : t > 1 ? `<div class="bp"><i style="width:${pct(b) * 100}%"></i></div><div class="meta">${money ? `${gbp(Math.max(0, Math.min(cur, t)))} / ${gbp(t)}` : `${Math.max(0, Math.min(cur, t))} / ${t}`}</div>` : ""}</div>`;
  };
  const keep = b => bdgF === "all" || (bdgF === "got" ? !!(BG && BG[b.id]) : !(BG && BG[b.id]));
  const html =
    `<div class="bdghead"><div class="bp big"><i style="width:${(n / tot) * 100}%"></i></div><div class="seg" id="bdgSeg">${[
      ["all", "All"],
      ["got", "Unlocked"],
      ["lock", "Locked"],
    ]
      .map(([k, l]) => `<button type="button" data-bf="${k}" aria-pressed="${bdgF === k}">${l}</button>`)
      .join("")}</div>
      <div class="tiers">${[1, 2, 3, 4].map(t => `<span class="tchip t${t}">${TIERS[t]} ${BLIST.filter(b => b.t === t && BG && BG[b.id]).length}/${BLIST.filter(b => b.t === t).length}</span>`).join("")}</div></div>
    ${newB.length ? `<h3>New since you were last here</h3>${newB.map(tile).join("")}` : ""}
    ${next.length && bdgF !== "got" ? `<h3>Closest to unlocking</h3>${next.map(tile).join("")}` : ""}` +
    BADGES.map(([cat, l]) => {
      const f = l.filter(keep);
      return f.length
        ? `<h3>${esc(cat)} <span class="meta">${l.filter(b => BG && BG[b.id]).length}/${l.length}</span></h3>` +
            f.map(tile).join("")
        : "";
    }).join("");
  if ($("bdgView")._h !== html) {
    $("bdgView").innerHTML = html;
    $("bdgView")._h = html;
  }
  $("bdgSeg").onclick = e => {
    const b = e.target.closest("[data-bf]");
    if (b) {
      bdgF = b.dataset.bf;
      drawBadges();
    }
  };
}
$("badgeBtn").onclick = async () => {
  $("badgeDlg").showModal();
  if (!BG && !badgesReady) {
    $("bdgView").innerHTML = '<p class="meta">Loading…</p>';
    $("bdgView")._h = "";
  }
  drawBadges();
};
$("badgeDlg").addEventListener("close", () => (bdgNew = 0));
