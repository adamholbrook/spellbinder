// Test data builders. Each returns data in the same shape the real service sends, with sensible defaults,
// so a test only spells out the fields it actually cares about.
let seq = 0;
const uuid = n => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const IMG = "https://cards.scryfall.io/normal/front/a/1/test.jpg";

/** A card as Scryfall's API returns it. */
function sfCard(o = {}) {
  const n = ++seq;
  return {
    id: o.id || uuid(n), name: o.name || `Test Card ${n}`, set: o.set || "tst", set_name: o.set_name || "Test Set",
    collector_number: String(o.num ?? n), rarity: o.rarity || "common", type_line: o.type || "Creature — Human",
    colors: o.colors || ["W"], cmc: o.cmc ?? 2, keywords: o.keywords || [], oracle_text: o.oracle || "", mana_cost: o.cost || "",
    finishes: o.finishes || ["nonfoil", "foil"], released_at: o.released || "2024-01-01",
    produced_mana: o.produced || undefined, promo_types: o.promo_types, frame_effects: o.frame_effects,
    prices: o.prices || { eur: String(o.eur ?? 1), eur_foil: String((o.eur ?? 1) * 3) },
    color_identity: [...(o.ci ?? (o.colors || ["W"]))], legalities: { commander: o.legal || "legal" }, ...(o.gc ? { game_changer: true } : {}),
    ...(o.pt ? { power: o.pt.split("/")[0], toughness: o.pt.split("/")[1] } : {}),
    image_uris: { normal: o.img || IMG },
  };
}

/** The trimmed card the app stores (mirrors slim() in index.html). */
function slim(c) {
  return { id: c.id, name: c.name, set: c.set_name, code: c.set, num: c.collector_number, rarity: c.rarity, type: c.type_line,
    colors: c.colors, img: c.image_uris.normal, back: "", finishes: c.finishes, released: c.released_at, prices: c.prices,
    cmc: c.cmc, mc: c.mana_cost || "", kw: c.keywords, roles: [], pm: c.produced_mana || [], kind: "Regular", at: Date.now(), syn: [], ci: c.color_identity.join(""), ...(/Legendary.*Creature/.test(c.type_line) ? { led: 1 } : {}), rv: 9 /* ROLE_V: current, so loading doesn't refetch */ };
}

/** A collection entry. `base` is the price when it was added (defaults to today's price, i.e. no gain). */
function item(c, o = {}) {
  return { id: o.id || `item-${++seq}`, added: o.added || seq, card: slim(c), finish: o.finish || "nonfoil",
    cond: o.cond || "Near Mint", qty: o.qty || 1, tags: o.tags || [], base: o.base || { ...c.prices }, ...(o.wish ? { wish: true, target: o.target ?? null } : {}) };
}

module.exports = { sfCard, slim, item, uuid, IMG };
