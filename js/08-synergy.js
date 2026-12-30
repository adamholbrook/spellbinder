/* How cards work together: which themes a card feeds, which it rewards, and reading a theme out of plain words.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* Every theme has two halves: cards that do the thing ("makers", like a creature with lifelink) and cards that reward you
   for it ("payoffs", like Ajani's Pridemate). A deck needs both, in roughly the numbers below. Each card's halves are read
   from its rules text once, when it's fetched, and kept with it as `syn`: "life+" makes, "life*" pays off, "!" can lose you the game. The rules text
   itself isn't kept. Bump ROLE_V (01-core.js) after changing any pattern, so saved cards are read again. */
const TRIBES =
  "Advisor Aetherborn Alien Ally Android Angel Antelope Ape Archer Archon Artificer Assassin Assembly-Worker Atog Aurochs Avatar Azra Badger Barbarian Bard Basilisk Bat Bear Beast Beholder Berserker Bird Bison Boar Bringer Brushwagg Camel Cat Centaur Chimera Citizen Cleric Clown Construct Crab Crocodile Cyberman Cyborg Cyclops Dalek Dauthi Demigod Demon Detective Devil Dinosaur Djinn Doctor Dog Dragon Drake Dreadnought Drix Drone Druid Dryad Dwarf Efreet Egg Elder Eldrazi Elemental Elephant Elf Elk Employee Eye Faerie Fish Fox Fractal Frog Fungus Gamer Gargoyle Giant Gith Glimmer Gnoll Gnome Goat Goblin God Golem Gorgon Gremlin Griffin Guest Hag Halfling Harpy Hellion Hero Hippo Hippogriff Homarid Homunculus Horror Horse Human Hydra Hyena Illusion Imp Incarnation Inhuman Insect Jackal Jellyfish Juggernaut Kavu Kirin Kithkin Knight Kobold Kor Kraken Leech Leviathan Lhurgoyf Lizard Manticore Mercenary Merfolk Minion Minotaur Mole Mongoose Monk Monkey Moogle Moonfolk Mount Mouse Mutant Myr Mystic Nautilus Necron Nephilim Nightmare Nightstalker Ninja Noble Nomad Nymph Octopus Ogre Ooze Orc Otter Ouphe Ox Peasant Pegasus Pest Phoenix Phyrexian Pilot Pirate Plant Praetor Rabbit Raccoon Ranger Rat Rebel Rhino Robot Rogue Salamander Samurai Satyr Scarecrow Scientist Scorpion Scout Seal Serpent Shade Shaman Shapeshifter Shark Sheep Siren Skeleton Sliver Sloth Slug Snake Soldier Sorcerer Specter Sphinx Spider Spike Spirit Spy Squid Squirrel Starfish Survivor Symbiote Thopter Thrull Tiefling Toy Treefolk Troll Turtle Tyranid Unicorn Vampire Vedalken Villain Wall Warlock Warrior Weird Werewolf Whale Wizard Wolf Wolverine Worm Wraith Wurm Yeti Zombie".split(
    " "
  );
const TPLURAL = {
  Elf: "Elves",
  Dwarf: "Dwarves",
  Wolf: "Wolves",
  Werewolf: "Werewolves",
  Mouse: "Mice",
  Ox: "Oxen",
  Fox: "Foxes",
  Fungus: "Fungi",
  Pegasus: "Pegasi",
  Octopus: "Octopuses",
  Ally: "Allies",
  Faerie: "Faeries",
  Harpy: "Harpies",
  Sphinx: "Sphinxes",
  Leech: "Leeches",
  Cyclops: "Cyclopes",
  ...Object.fromEntries(
    "Fish Sheep Samurai Merfolk Moonfolk Treefolk Eldrazi Kithkin Kor Myr Ninja Jellyfish Starfish Dauthi Gith Vedalken Phyrexian"
      .split(" ")
      .map(t => [t, t === "Ninja" ? "Ninjas" : t === "Phyrexian" ? "Phyrexians" : t])
  ),
};
const tribes = t => TPLURAL[t] || t + "s";
/* any of a type's names, however it's written, to the type: "elves", "Elf", "faerie", "fairies" */
const TRIBEOF = new Map(TRIBES.flatMap(t => [t, tribes(t), t + "s"].map(w => [w.toLowerCase(), t])));
[
  ["fairy", "Faerie"],
  ["fairies", "Faerie"],
  ["dwarfs", "Dwarf"],
  ["cyclopes", "Cyclops"],
  ["dinos", "Dinosaur"],
  ["dino", "Dinosaur"],
  ["kitties", "Cat"],
  ["merfolks", "Merfolk"],
  ["octopi", "Octopus"],
].forEach(([w, t]) => TRIBEOF.set(w, t));
const TRIBERE = new RegExp(`\\b(non-?)?(${[...new Set(TRIBES.flatMap(t => [tribes(t), t]))].join("|")})\\b`, "g");

/* say: how someone might ask for it. mk / py: what the two halves do, to finish "12 cards that …".
   want: how many of each a 60-card deck is after. sf: the Scryfall search for cards you don't own. */
const THEMES = {
  life: {
    n: "Life gain",
    say: /\b(life ?-?gain(ing)?|gain(ing|s)? life|life ?-?link(ers?)?|healing|heal)\b/,
    make: /\blifelink\b|(?<!\b(whenever|when|if|time) )\byou gain (\d+|X|that much|twice|life|half)|\bgains? \d+ life/i,
    pay: /(whenever|if|when) you (would )?gain(ed)? (\d+ or more |or lose )?life|for each (1 )?life you gained|life you('ve)? gained this turn|if you have (at least )?\d+ (or more )?life|your life total (is|becomes)|life total is greater/i,
    mk: "gain you life",
    py: "reward you for gaining life",
    tag: ["Gains you life", "Better when you gain life"],
    want: [14, 6],
    sf: '(kw:lifelink or o:"you gain life" or o:"whenever you gain life")',
  },
  tokens: {
    n: "Tokens",
    say: /\b(tokens?|go(ing)? wide|swarms?|armies|army of)\b/,
    make: /\bcreates? (?!.*(treasure|food|clue|blood|map|gold|powerstone|junk) token)[^.]*creature tokens?|\b(fabricate|amass|mobilize|afterlife|living weapon|populate|incubate|offspring|eternalize|embalm)\b/i,
    pay: /creatures you control (get|gain|have)\b|for each (other )?creature you control|number of creatures you control|whenever (another|one or more( other)?|a) (nontoken |token )?creatures? (you control )?enters?\b|\bconvoke\b|tokens you control|creature tokens? would be created|token would be created|you control (three|four|five|six|seven|ten) or more creatures/i,
    mk: "make creature tokens",
    py: "get better with a big team",
    tag: ["Makes creature tokens", "Better with a big team"],
    want: [14, 6],
    sf: '(o:"create" o:"creature token" or o:"creatures you control get")',
  },
  sac: {
    n: "Sacrifice",
    say: /\b(sac(rifice|rificing)?s?|aristocrats?|death triggers?)\b/,
    make: /\bsacrifice (a|an|another|one or more|X|two)( other| nontoken)? (creature|permanent|artifact or creature|creature or artifact)|when this[^.]*\bdies\b|\b(casualty|exploit|devour|bargain|persist|undying|blitz)\b/i,
    pay: /whenever (another|a|one or more( other)?|this creature or another)[^.]*\bcreatures?\b[^.]*\bdies?\b|whenever you sacrifice|whenever a player sacrifices|creature died (this turn|under your control)|\bmorbid\b/i,
    not: /(opponent|player)s? sacrifices?/i,
    mk: "sacrifice creatures, or like dying",
    py: "reward you when things die",
    tag: ["Fuel for sacrificing", "Pays off when things die"],
    want: [14, 6],
    sf: '(o:"sacrifice another creature" or o:"whenever another creature you control dies" or o:"sacrifice a creature:")',
  },
  yard: {
    n: "Graveyard",
    say: /\b(grave ?yards?|bring(ing)? (\w+ )?back( to life)?|(back )?from the (dead|grave)|reanimat(e|or|ion)|self[- ]mill|flashback|recursion|undergrowth)\b/,
    make: /\b(surveil|you (may )?mill|then mill|each player mills|dredge|connive|collect evidence)\b|^mill |\bmill (two|three|four|five|\d)|discard (a|two|your|X)? ?(cards?|hand)|put the rest into your graveyard|\binto your graveyard/im,
    pay: /\b(flashback|escape|unearth|embalm|eternalize|disturb|aftermath|jump-start|delve|threshold|delirium|descend|undergrowth|scavenge|encore|harmonize|renew|spell mastery|lhurgoyf)\b|cards? (in|from) your graveyard|from your graveyard|leaves? your graveyard/i,
    mk: "fill your graveyard",
    py: "use what's in it",
    tag: ["Fills your graveyard", "Uses your graveyard"],
    want: [10, 10],
    sf: '(o:"from your graveyard" or o:"cards in your graveyard" or o:"mill")',
  },
  counters: {
    n: "+1/+1 counters",
    say: /(\+1 ?\/ ?\+1|\bplus one\b|\bcounters\b)( counters?)?/,
    make: /\bputs? [^.]*\+1\/\+1 counters?|enters? with [^.]*\+1\/\+1 counters?|\b(adapt|bolster|support|mentor|training|evolve|modular|fabricate|riot|unleash|outlast|reinforce|backup|monstrosity|renown|undying|scavenge|earthbend|bloodthirst|graft)\b/i,
    pay: /\bproliferate\b|(with|has|have) (a |one or more )?\+1\/\+1 counters? on|(for each|number of) [^.]*\+1\/\+1 counter|whenever (you put )?(one or more|a) \+1\/\+1 counters?|counters would be put|move [^.]*\+1\/\+1 counters?|double the number of [^.]*counters/i,
    mk: "put +1/+1 counters on things",
    py: "do more with those counters",
    tag: ["Adds +1/+1 counters", "Better with +1/+1 counters"],
    want: [14, 6],
    sf: '(o:"+1/+1 counter")',
  },
  spells: {
    n: "Instants & sorceries",
    say: /\b(spell ?-?slingers?|spells|instants?( and| &)? ?(sorcer(y|ies))?|sorceries|prowess|magecraft)\b/,
    makeC: c => /\b(Instant|Sorcery)\b/.test(c.type),
    pay: /\b(prowess|magecraft|storm|flurry)\b|whenever you (cast or copy|cast) (an? (noncreature|instant|sorcery)|your (first|second)|another spell)|instant (and|or) sorcery (cards?|spells?)|whenever you cast[^.]*instant/i,
    mk: "are instants or sorceries",
    py: "reward you for casting them",
    tag: ["", "Rewards casting spells"],
    want: [18, 9],
    sf: '(kw:prowess or o:"instant or sorcery" or o:"noncreature spell")',
  },
  artifacts: {
    n: "Artifacts",
    say: /\b(artifacts?|treasures?|clues?|foods?|affinity)\b/,
    makeC: c => /\bArtifact\b/.test(c.type),
    make: /\bcreates? [^.]*(treasure|food|clue|blood|map|gold|powerstone|junk|thopter|servo)\b[^.]*tokens?|\binvestigate\b/i,
    pay: /affinity for artifacts|\b(metalcraft|improvise)\b|(for each|number of) (other )?(nontoken )?(artifacts?|treasures?|clues?|foods?)|artifacts? (creatures? )?you control (get|have|gain|enter)|whenever (an|another|one or more)( other)?( nontoken)? artifacts?|whenever you cast an artifact|if you control (an|two or more|three or more) (other )?artifacts?|sacrifice (an artifact|a (food|clue|treasure)|another artifact)|whenever you sacrifice (a|an) (artifact|food|clue|treasure)/i,
    mk: "are artifacts, or make them",
    py: "care about artifacts",
    tag: ["", "Better with artifacts"],
    want: [16, 8],
    sf: '(t:artifact or o:"artifact you control" or o:"artifacts you control")',
  },
  enchant: {
    n: "Enchantments",
    say: /\b(enchantments?|enchantress|constellation|eerie|rooms?)\b/,
    makeC: c => /\bEnchantment\b/.test(c.type),
    pay: /\b(constellation|eerie)\b|whenever (an|another) enchantment|whenever you cast an (aura or )?enchantment|(for each|number of) (other )?enchantments?|enchantments? (creatures? )?you control (get|have|enter)|if you control (an|another) enchantment/i,
    mk: "are enchantments",
    py: "care about enchantments",
    tag: ["", "Better with enchantments"],
    want: [16, 7],
    sf: '(t:enchantment or o:"enchantment you control")',
  },
  gear: {
    n: "Auras & Equipment",
    say: /\b(equipments?|equip|auras?|voltron|suit(ed)? up|modified|weapons?)\b/,
    makeC: c => /\b(Equipment)\b/.test(c.type) || (/\bAura\b/.test(c.type) && /^Aura: buffs/.test(c.job || "")),
    pay: /\b(auras?|equipment)s? (you control|spells?|cards?)\b|(an?|another|one or more) (aura|equipment) enters|whenever you cast an aura|(for each|number of) [^.]*(auras?|equipment)|(is|was|becomes?|are) (enchanted|equipped|modified)|(equipped|enchanted|modified) creatures? you control|equip (costs?|abilities)/i,
    mk: "are worn by your creatures",
    py: "reward you for suiting up",
    tag: ["", "Better when suited up"],
    want: [10, 7],
    sf: '(t:equipment or o:"equipped" or o:"auras")',
  },
  fly: {
    n: "Fliers",
    say: /\b(fly(ing|ers?)?|fliers?|evasion|evasive)\b/,
    makeC: c => /\bCreature\b/.test(c.type) && hasKw(c, "flying"),
    make: /creates? [^.]*tokens? with flying/i,
    pay: /creatures? you control with flying|creatures? with flying you control|whenever [^.]*creatures? (you control )?with flying|whenever you cast [^.]*with flying/i,
    mk: "fly",
    py: "make your fliers better",
    tag: ["", "Helps your fliers"],
    want: [18, 3],
    sf: '(kw:flying t:creature or o:"creatures you control with flying")',
  },
  land: {
    n: "Landfall",
    say: /\b(land ?fall|lands matter)\b/,
    make: /search your library for [^.]*\bland|additional land|put (a|up to \w+|any number of)? ?land cards? from|return [^.]*land[^.]* to (your hand|the battlefield)|\blandcycling\b/i,
    pay: /\blandfall\b|whenever (a|one or more) lands? (you control )?enters?|(for each|number of) lands? you control|play lands from/i,
    mk: "get extra lands out",
    py: "trigger when you play a land",
    tag: ["Gets extra lands out", "Better with every land"],
    want: [8, 10],
    sf: '(o:landfall or o:"whenever a land you control enters" or o:"additional land")',
  },
  ramp: {
    n: "Ramp into big creatures",
    say: /\b(ramp|(big|huge|massive) (\w+ )?(creatures?|stuff|things|guys|monsters?|boys?|beaters?)|stompy|fatties|giant monsters?|expensive (stuff|creatures?|cards?))\b/,
    makeC: c => (c.roles || []).includes("ramp"),
    payC: c => /\bCreature\b/.test(c.type) && (c.cmc || 0) >= 5,
    pay: /creatures? (you control )?with power (4|5) or greater|power 4 or greater|\bferocious\b/i,
    mk: "get you extra mana",
    py: "are worth ramping into",
    tag: ["", "Big finisher"],
    want: [11, 10],
    sf: "((otag:ramp) or (t:creature mv>=5))",
  },
  burn: {
    n: "Burn",
    say: /\b(burn|direct damage|pingers?)\b/,
    make: /deals? (\d+|X|that much) damage to (any target|each opponent|target (player|opponent)|that player|target creature or player)/i,
    pay: /noncombat damage|whenever a source you control deals|damage (that would be dealt )?plus|if a source you control would deal/i,
    mk: "can hit your opponent directly",
    py: "make that damage hurt more",
    tag: ["Can hit them directly", "Makes your burn hurt more"],
    want: [18, 3],
    sf: '(o:"damage to any target" or o:"damage to each opponent")',
  },
  discard: {
    n: "Discard",
    say: /\b(discard(ing)?|hand (attack|disruption))\b/,
    make: /(each (opponent|player)|target (opponent|player)|that player|they) discards?/i,
    pay: /whenever an? (opponent|player) discards|(opponent|player) (has|have) (no|one or fewer|two or fewer) cards in hand|cards in (their|that player's) hand|\bhellbent\b/i,
    mk: "empty their hand",
    py: "punish an empty hand",
    tag: ["Empties their hand", "Punishes an empty hand"],
    want: [12, 5],
    sf: '(o:"opponent discards" or o:"target player discards")',
  },
  mill: {
    n: "Mill",
    say: /\b(mill(ing)?|decking)\b/,
    make: /(target (player|opponent)|each (opponent|player)|that player) (mills|puts the top)/i,
    pay: /whenever an? (opponent|player) mills|cards in (their|an opponent's|target opponent's|that player's) graveyards?|opponent's graveyard|opponent has \w+ or more cards in/i,
    mk: "empty their library",
    py: "reward you for it",
    tag: ["Empties their library", "Rewards milling them"],
    want: [14, 5],
    sf: '(o:"target player mills" or o:"each opponent mills" or o:"target opponent mills")',
  },
  draw: {
    n: "Card draw",
    say: /\b(card draw|draw(ing)? (lots of )?cards?|draw)\b/,
    makeC: c => (c.roles || []).includes("draw"),
    pay: /whenever you draw|if you('ve)? (drawn|drew)|(for each|number of) cards? (in your hand|you('ve)? drawn)|no maximum hand size/i,
    mk: "draw you cards",
    py: "reward you for drawing",
    tag: ["", "Rewards drawing cards"],
    want: [14, 6],
    sf: '(o:"draw a card" or o:"whenever you draw")',
  },
  blink: {
    n: "Enters tricks",
    say: /\b(blink(ing)?|flicker(ing)?|etbs?|enters? (the battlefield|tricks))\b/,
    make: /exiles? [^.]*(you control|you own)[^.]*(,? then|\.)? ?return|return (a|another|target|up to \w+)( other)?( target)? (nonland )?(creature|permanent)s? you control to (its|their) owner's hand|creature entering [^.]*triggers? an additional time/i,
    pay: /when this [^.]*\benters\b/i,
    mk: "make creatures enter again",
    py: "do something when they enter",
    tag: ["Reuses your creatures", "Does something when it enters"],
    want: [7, 15],
    sf: '(otag:flicker or (t:creature o:"when" o:"enters"))',
  },
};
/* Keywords people ask for that aren't a theme of their own: the cards that have them, nothing more */
const ASKKW = [
  ..."deathtouch trample haste vigilance menace reach defender hexproof indestructible flash infect ward toxic".split(
    " "
  ),
  ..."cycling kicker madness exalted protection changeling cascade morph disguise mutate ninjutsu".split(" "),
  "first strike",
  "double strike",
];
const hasKw = (c, k) => (c.kw || []).some(x => x.toLowerCase() === k);

/* Read a card's rules text into its halves. Takes a card as Scryfall sends it. */
function synOf(c) {
  const face = [c, ...(c.card_faces || [])],
    names = [...new Set(face.map(f => f.name).filter(Boolean))].flatMap(n => [n, n.split(",")[0]]),
    out = new Set();
  let txt = [c.oracle_text, ...(c.card_faces || []).map(f => f.oracle_text)].filter(Boolean).join("\n");
  txt = txt.replace(/\([^)]*\)/g, ""); // reminder text explains a keyword; it isn't what the card does
  for (const n of names.sort((a, b) => b.length - a.length)) txt = txt.split(n).join("this card");
  const cl = txt.split(/(?<=[.\n•])\s*/).filter(s => s.trim());
  for (const [k, t] of Object.entries(THEMES)) {
    const ok = t.not ? cl.filter(s => !t.not.test(s)) : cl;
    if (t.make && ok.some(s => t.make.test(s))) out.add(k + "+");
    if (t.pay && ok.some(s => t.pay.test(s))) out.add(k + "*");
  }
  for (const s of cl) {
    const hate =
        /protection from|\b(destroy|exile|counter)s? (all|target|each)|can't be blocked by|damage to (target|each)/i.test(
          s
        ) && !/you control/i.test(s),
      make = s.search(
        /\bcreates?\b|\bamass\b|\bbecomes?\b|in addition to its other types|\b(it's|is|that's) an? (\d|legendary|\w+ creature)/i
      );
    if (hate) continue;
    for (const m of s.matchAll(TRIBERE)) {
      if (m[1]) continue;
      const t = TRIBEOF.get(m[2].toLowerCase());
      const made = make >= 0 && m.index > make && !/for each|equal to the number/i.test(s.slice(make, m.index));
      if (made && !/\bcreates?\b|\bamass\b/i.test(s)) continue; // it turns into one for a while
      out.add("@" + t + (made ? "+" : "*"));
    }
    /* a lord for whichever type you name; "draw a card for each permanent of that type" is just a card, not a lord */
    if (/of the chosen type( you control)? (get|have|gain|enter|cost)|of the chosen type, copy/i.test(s)) out.add("@*");
  }
  if (/\byou lose the game\b/i.test(txt)) out.add("!"); // Demonic Pact and friends: not for a deck you were handed
  /* a land that goes and gets another can stand in for any basic it could fetch: "fetch" for any, "fetch:WU" for some */
  if (/\bLand\b/.test(c.type_line || "")) {
    const m = txt.match(
      /\{T\}, (?:pay 1 life, )?sacrifice this[^:]*: search your library for (?:a|an) ([^.]*?) card, put it onto the battlefield/i
    );
    if (m && /basic land/i.test(m[1])) out.add("fetch");
    else if (m)
      out.add(
        "fetch:" +
          Object.entries({ W: "Plains", U: "Island", B: "Swamp", R: "Mountain", G: "Forest" })
            .filter(([, n]) => m[1].includes(n))
            .map(([k]) => k)
            .join("")
      );
  }
  return [...out].slice(0, 24);
}
/* what a card does for one part of a plan: { m: does it, p: rewards it } */
function half(c, k) {
  const syn = c.syn || [];
  if (k[0] === "@") {
    const t = k.slice(1);
    return {
      m:
        (/\b(Creature|Kindred|Tribal)\b/.test(c.type) &&
          (new RegExp(`\\b${t}\\b`).test(c.type.split(" — ").slice(1).join(" ")) || hasKw(c, "changeling"))) ||
        syn.includes(k + "+"),
      p: syn.includes(k + "*") || syn.includes("@*"),
    };
  }
  if (k[0] === "#") return { m: hasKw(c, k.slice(1)), p: false };
  if (k[0] === "~") {
    const w = k.slice(1);
    return { m: (c.type + " " + c.name + " " + (c.kw || []).join(" ")).toLowerCase().includes(w), p: false };
  }
  const t = THEMES[k];
  return { m: syn.includes(k + "+") || !!t.makeC?.(c), p: syn.includes(k + "*") || !!t.payC?.(c) };
}
/* What someone's asking for, from a theme box or a sentence: ["@Vampire", "life"]. `spare` collects words that mean nothing
   to it; with `loose`, those become a plain search of names and types instead, as a theme box has always allowed. */
const PLANS = new Map();
function planOf(text, loose = true, spare = []) {
  const key = String(text || "")
    .toLowerCase()
    .trim();
  if (loose && PLANS.has(key)) return PLANS.get(key);
  let s = " " + key.replace(/[^a-z0-9+/' -]/g, " ") + " ";
  const out = [];
  for (const [k, t] of Object.entries(THEMES)) {
    const re = new RegExp(t.say.source, "g");
    if (re.test(s)) {
      out.push(k);
      s = s.replace(re, " ");
    }
  }
  for (const k of ASKKW)
    if (new RegExp(`\\b${k}\\b`).test(s)) {
      out.push("#" + k);
      s = s.replace(new RegExp(`\\b${k}\\b`, "g"), " ");
    }
  const left = [];
  for (const w of s.split(/[^a-z0-9'-]+/).filter(Boolean)) {
    const t = TRIBEOF.get(w) || TRIBEOF.get(w.replace(/'s$|'$/, ""));
    if (t) out.includes("@" + t) || out.push("@" + t);
    else left.push(w);
  }
  spare.push(...left);
  if (loose && !out.length && left.length) out.push("~" + left.join(" ").replace(/s$/, ""));
  if (loose) PLANS.set(key, out);
  return out;
}
const planName = k =>
  k[0] === "@"
    ? tribes(k.slice(1))
    : k[0] === "#"
      ? k[1].toUpperCase() + k.slice(2)
      : k[0] === "~"
        ? k.slice(1)
        : THEMES[k].n;
/* the Scryfall search for cards that suit a plan */
const planQuery = plan =>
  plan
    .map(k => {
      const w = k.slice(1).toLowerCase();
      return k[0] === "@"
        ? `(t:"${w}" or o:"${w}")`
        : k[0] === "#"
          ? `kw:"${w}"`
          : k[0] === "~"
            ? `(t:"${w}" or o:"${w}")`
            : THEMES[k].sf;
    })
    .join(" or ");
/* does a card belong in a deck with this theme? */
const themeHit = (c, t) => !!t && planOf(t).some(k => ((k = half(c, k)), k.m || k.p));
