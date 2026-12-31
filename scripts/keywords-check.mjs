/* Are there keywords in Magic that the Keywords page doesn't explain yet? Compares Scryfall's official lists with
   js/02-keywords.js. Prints what's missing as a note for a GitHub issue, or nothing if it's all there.
   Run by .github/workflows/keywords.yml once a week; by hand: node scripts/keywords-check.mjs */
import { readFileSync } from "node:fs";
import vm from "node:vm";

/* only exist in Arena's digital-only cards, or are jokes: nothing to look up at the table */
const SKIP = new Set(
  "conjure,seek,intensity,intensify,heist,specialize,spellbook,perpetual,boon,double team,draft,incorporate,unlock,actualize,covercast,draft from a spellbook".split(",")
);
const src = readFileSync(new URL("../js/02-keywords.js", import.meta.url), "utf8");
const kwFor = vm.runInNewContext(src.slice(0, src.indexOf("/* ---------- The Keywords tab")) + "\n;kwFor");
const lists = { "keyword-abilities": "ability", "keyword-actions": "action", "ability-words": "ability word" };
const missing = [];
for (const [list, kind] of Object.entries(lists)) {
  const r = await fetch("https://api.scryfall.com/catalog/" + list, {
    headers: { "User-Agent": "Spellbinder/1.0 (github.com/adamholbrook/spellbinder)", Accept: "application/json" },
  });
  if (!r.ok) throw new Error(`Scryfall said ${r.status} for ${list}`);
  const { data } = await r.json();
  if (!Array.isArray(data) || data.length < 20) throw new Error(`That doesn't look like the ${list} list`);
  for (const n of data) if (!kwFor(n) && !SKIP.has(n.toLowerCase())) missing.push([n, kind]);
  await new Promise(ok => setTimeout(ok, 150));
}
if (missing.length)
  console.log(
    `Magic has ${missing.length === 1 ? "a keyword" : missing.length + " keywords"} that the Keywords page doesn't explain yet:\n\n` +
      missing
        .map(([n, kind]) => `- **${n}** (${kind}): [cards with it](https://scryfall.com/search?q=${encodeURIComponent(kind === "ability word" || kind === "action" ? `oracle:"${n}"` : `keyword:"${n}"`)})`)
        .join("\n") +
      "\n\nEach one needs a line in `js/02-keywords.js`. This note updates itself every week, and closes once they're all there."
  );
/* and has Wizards changed the Game Changers, the cards that set a Commander deck's level? */
const cmd = readFileSync(new URL("../js/08-commander.js", import.meta.url), "utf8"),
  ours = vm.runInNewContext(cmd.slice(cmd.indexOf("const FASTMANA"), cmd.indexOf("const isGC")) + "\n;[...GAMECH]"),
  r = await fetch("https://api.scryfall.com/cards/search?unique=cards&q=" + encodeURIComponent("is:gamechanger game:paper"), {
    headers: { "User-Agent": "Spellbinder/1.0 (github.com/adamholbrook/spellbinder)", Accept: "application/json" },
  });
if (!r.ok) throw new Error(`Scryfall said ${r.status} for the Game Changers`);
const now = (await r.json()).data.map(c => c.name.split(" // ")[0].toLowerCase());
if (now.length < 30) throw new Error("That doesn't look like the Game Changers list");
const added = now.filter(n => !ours.includes(n)),
  gone = ours.filter(n => !now.includes(n));
if (added.length || gone.length)
  console.log(
    `\nThe Commander Game Changers list has changed.${added.length ? `\n\nAdd: ${added.join(", ")}` : ""}${gone.length ? `\n\nTake off: ${gone.join(", ")}` : ""}\n\nThe list is \`GAMECH\` in \`js/08-commander.js\`; fast mana goes in \`FASTMANA\`.`
  );
