# 🃏 Spellbinder

**A Magic: The Gathering collection tracker, deck builder and games-night companion for a small group of friends.**

[![Tests](https://github.com/adamholbrook/spellbinder/actions/workflows/tests.yml/badge.svg)](https://github.com/adamholbrook/spellbinder/actions/workflows/tests.yml)

**Live:** [adamholbrook.github.io/spellbinder](https://adamholbrook.github.io/spellbinder/) · **Case study:** [how it was built and tested](https://adamholbrook.github.io/spellbinder/case-study.html) · **Tests:** [137 automated checks](tests/README.md) on every push

![Collection value over time, where the value is by colour, and biggest movers with what each card is worth now](docs/portfolio.jpg)

Spellbinder started as a weekend side project: a nicer way for me and a friend to see what our Magic cards are worth. It grew into a full app covering collecting, deck building, trading, game tracking and achievements. It is one static HTML file plus a free Supabase backend, with no framework and no build step.

I built it with [Claude](https://claude.ai), Anthropic's AI model, as a pair programmer. I set the direction, made the product calls and did the testing and bug-hunting. Claude wrote the code. It's a working example of using AI to go from a vague idea to something people actually use.

<p>
  <img src="docs/collection.jpg" alt="Card grid with prices, gains and losses, foil and tag labels" width="49%">
  <img src="docs/card.jpg" alt="Card popup with the full card, finish, condition, price and plain-English rules text" width="49%">
</p>

---

## What it does

### 📈 Your collection as a portfolio
- **Live market prices** from Scryfall (Cardmarket or TCGplayer), converted to GBP and adjusted for card condition (Near Mint down to Damaged).
- **Gain/loss** for each card and for the whole collection since you added it, plus a value-over-time chart with 1W, 1M, 3M and All ranges and a hover tooltip.
- **Where the value is:** a breakdown donut by colour or set, plus a **Biggest movers** panel showing the change and what each card is worth now.
- **Grid, Binder and Set views.** Binder view shows 3×3 pages laid out as a two-page spread. Set view shows completion per set, with set symbols and progress bars.
- **Foil cards tilt and shimmer** under your cursor or finger. Click any card to see a full-resolution version and download it.
- **Built for phones as well as desktop:** no zooming when you type, instant taps, drag a finger to tilt the enlarged card, and every popup closes with a tap outside or a pinned Close button.
- **"Your collection says…":** a plain-English read that adapts to collection size. A new player hears how close they are to a first deck and what would help most next. A big collection gets its best decks to build, tribes with enough cards, possible Commander decks and spare copies to trade, each with a one-tap "Build it".
- **"Since you were last here":** a summary of value changes, price spikes, wishlist bargains, cards your friends added (tap to see them, newest first, with prices and which you own), and new badges.

### ➕ Adding cards, fast
- **Add lots of cards by voice:** tap the mic and read names off your cards ("three Lightning Bolt… Sol Ring foil"). Each one is matched with Scryfall's fuzzy search into a list you check before adding. Browsers without speech recognition get a box you can dictate into with your keyboard's mic, or paste a list.
- **Search by name or collector number.** Type "Swamp 269" to jump straight to Swamps numbered 269, "269" alone for every card with that number, or add a set code ("DMU 269") to pin down one exact card, Collectr-style. A plain name lets you pick the exact printing. Each printing is labelled (Promo pack · Planeswalker stamp, Extended art, Prerelease · Foil only…) so you can tell near-identical cards apart.
- **Set browser:** every card in any set, upcoming sets included, marked owned or missing. Sort by number, name, value or rarity.
- **Pre-made decks:** add a whole boxed precon (e.g. a Warhammer 40K Commander deck) in one go, and remove it cleanly again. Removal takes off exactly what the deck added and never goes below zero. A weekly GitHub Action keeps a library of **3,100+ official decklists** (including boxed sets like the Foundations Starter Collection) from MTGJSON up to date.
- **CSV import** from a downloadable template, or straight from Manabox, Moxfield, Archidekt or Deckbox exports. Decklists pasted from Moxfield, Archidekt, Arena or MTGO work too (Archidekt's category tags are understood, so the commander is spotted). Decks can also be **imported straight into Decks** with their sideboard. **Built a deck yourself?** Type it in once ("4 Lightning Bolt", one card per line) and tick "these are my cards": it becomes a saved deck *and* goes into your collection, adding only the copies you don't already have.
- **Packs and boxes:** log a booster, or a whole box (prerelease pack, bundle, booster box) pack by pack with its promo. The pulls go into your collection in one go, you see whether it paid for itself, and a half-logged box is kept if you close the app. Packs already logged one by one can be grouped into the box they came in. Friends can open each other's packs to see every card and what it's worth.
- **Quick add:** switch search results to **+ Collection** and tap once per copy, with − to take one back. Names, printings and the card popup all show how many you already own.
- **Fast wishlist:** tap the ☆ on any search result or a friend's card, or paste or speak a whole list. Set how many you want, with **target-price alerts**, free-form **tags**, and **duplicate detection** that merges repeat adds instead of creating copies.

### 🃏 Learning and playing
- **"What it does":** each card's rules text with real mana symbols, plain-English explanations of keywords like *deathtouch* and *trample*, and the official rulings. Made for a friend who's new to the game.
- **A builder that knows how cards work together:** it reads each card's rules text into the themes it feeds and the ones it rewards (17 themes and every common creature type), so a life gain deck gets cards that gain life *and* cards that pay you for it. **What can I build?** searches your whole collection for its best decks, tap-to-change buttons bring in more removal or cheaper cards, and **Ask your AI** takes your cards to Gemini, ChatGPT or Claude and turns the answer back into a deck. No AI runs in the app itself.
- **Deck builder:** say what you want to play ("a black vampire deck", "fast red goblins") and it builds a casual 60- or 40-card deck **from any mix of your collection, your wishlist and cards you don't own**. Wishlist cards are marked ⭐, used only up to the number you want, and the deck shows what it would cost to finish. The list shows what each card is worth and can be sorted by value. Or **start a blank deck** and fill it yourself: search your collection or any card and add card after card (type, Enter, type the next), with the deck's colours following whatever you add. Saved decks only change when you press **Save changes**, and **Reset** puts back the last save. Your decks show as Arena-style tiles: the deck's key card art (its commander, or its standout card), colour pips and a frame in the deck's colours. Prefer another card? **Deck art** lets you pick any card in the deck, or go back to Automatic. It includes dual and tri-lands you own, a mana curve, makeup stats and plain-English tips, and a "Cards worth getting" list of popular cheap cards you're missing, with one-tap wishlisting. Decks can also hold cards you **don't own yet**: search any card, or fill the gaps with cheap ones, and they show greyed out with "Need 2", a running "missing · about £x" total and a one-tap "Add missing to wishlist". Switch between a sectioned **List** and an MTG Arena-style **Curve** view (columns by mana value on desktop, sideways-scrolling rows on phones).
- **Goldfish:** shuffle any deck and watch an opening seven dealt and flipped onto the table. Mulligan the London way (draw seven, put cards on the bottom), keep and draw turns, get a plain-English verdict on whether the hand is a keep (or switch on **Test me** to decide first and be scored), and test 1,000 hands to see how often the deck gives a good start.
- **Combat simulator:** pick an attacker and up to three blockers (any card, looked up on Scryfall) and it works out exactly what happens, step by step: flying and reach, menace, first and double strike, deathtouch, trample, lifelink, indestructible and defender. Rules-based, so no made-up answers.
- **Tips that say what to fix first:** problems in order of importance, with exact odds ("you'll be missing your third land on turn 3 in 31% of games", "6 of your 24 lands make white; 5 more would fix it") and the deck's real results, including what keeps beating it.
- **Deck history:** every change you save is kept, with what went in and out and how the deck has done since. Go back to any version in one tap.
- **Upgrade paths:** for any deck, specific swaps within a budget (£2 to £20): the weakest card out, a cheap card that fills what the deck lacks in, and why. Cards you already own come first, since they're free.
- **Commander decks:** choose from the legendary creatures you own (or have wishlisted), ranked by how many of your other cards go with them, and it builds 100 cards round the one you pick, as strong as you ask for (relaxed, a step up, strong or no limits): one of each, inside its colour identity, with the lands, mana and card draw a longer game wants. If you're short it says by how many. **"How strong is this?"** puts the deck on Wizards' five-level bracket scale and names the board wipes and Game Changers in it, on your friends' decks too, so a mismatch shows up before you sit down.
- **Life counter with pod mode:** 2–4 players, poison counters, and a flipped layout for playing across a table. Link each seat to a friend's account and their deck, track commander damage in Commander games (21 from one commander knocks you out), let a spinner pick who goes first, and "Game over" logs the game by itself.
- **Keywords:** all of Magic's keywords in plain English, searchable, filtered by kind or by the ones on your own cards. A weekly job compares the list with Scryfall's and opens an issue when a new set brings one that isn't explained yet.
- **Game log:** a scoreboard with your record, recent form and your biggest rivalry, then each game night as a timeline of versus cards (winner in gold, mana pips for each deck). Pick friends as players and the game shows up in their log too, read-only, with duplicates merged if you both log it. Games typed before you were friends can be linked to their account in one tap. A **matchup grid** shows how each of your decks does against each of theirs, a monthly **table** ranks everyone with a **night MVP** for each game night, and **Spellbinder Wrapped** sums up your year: games, streaks, best night, most-played and best decks, rival, nemesis deck, biggest pull and best value jump. **Reorder** puts a night's games back in the order you played them (drag or arrows), and friends see the same order.

<p>
  <img src="docs/deck-curve.jpg" alt="Deck in the Curve view: cards stacked in columns by mana value, MTG Arena style, with mana curve, makeup and tips" width="49%">
  <img src="docs/game-log.jpg" alt="Game log: record and form, rivalry with Chris, deck win rates, and a game night as a timeline of versus cards" width="49%">
</p>

### 🤝 Friends
- **Friend requests:** add someone by name; when they accept, you can see each other's collections, wishlists, decks and games, read-only. Under the hood a friendship is simply a share in each direction, so it's enforced by the database, not just hidden in the interface.
- **Friends' decks:** look through any deck a friend has saved: its cards, curve, value and which cards you own too. Open them from Friends or the Decks page, or tap a deck's name on a logged game, so a deck you borrowed for the night is one tap away. Names with no saved deck behind them say so.
- **Compare:** each side's totals, then *"on his wishlist and you have it"* (instant trade ideas), what each of you has that the other doesn't, his biggest movers, and set completion side by side. You can jump from any of his cards into the full set browser with both of your counts shown.

### 📱 An app on your home screen
- **Install it from the browser:** *Add to Home Screen* on iPhone, or the install prompt on Android. It opens full screen with its own icon. No app store, and it's the same site, so there's nothing separate to keep up to date.
- **Laid out for a thumb:** on a phone, Cards, Decks, Play, Game log and Friends are tabs along the bottom, your cards come first with the value as a slim strip above them, and the charts, movers and tips open in place. A test checks that nothing on the computer's main screen is missing.
- **Works with no signal:** the whole app, your collection, decks, game log and life counter open offline, along with card pictures you've already seen. Changes you make are kept on the device and sent to your account when you're back online. Anything that does need a connection, like looking up a new card, says so plainly.
- **Updates itself:** a new version downloads in the background and is only used once every file has arrived and been checked against its fingerprint. If you're in the middle of something, it asks first.

### 🏆 Achievements
- **141 badges** across eleven categories in **bronze, silver, gold and legendary** tiers, including secret badges that stay hidden until you find them.
- A full-screen **unlock animation**: a spinning medal, a shine sweep and confetti.
- A Badges screen with tier tallies, progress bars and a "closest to unlocking" list.

---

## How it's built

| | |
|---|---|
| **Front end** | Hand-written HTML, CSS and vanilla JavaScript: `index.html` for the markup, `styles.css`, and one plain script per feature in `js/` (collection, decks, play, badges and so on), loaded in order. No framework, no bundler, no build step: what's in the repo is exactly what the browser runs. Formatted with Prettier, checked in CI. |
| **Hosting** | GitHub Pages. |
| **Accounts and sync** | Supabase (Postgres + Auth) on the free tier, using the public publishable key only. Works offline-first: changes queue locally and sync when you're back online. |
| **Card data** | [Scryfall API](https://scryfall.com/docs/api), rate-limited client-side to stay within its published limits, with caching for prices, sets and rules text. |
| **Exchange rates** | [Frankfurter](https://www.frankfurter.app/) (EUR/USD → GBP). |
| **Precon decklists** | [MTGJSON](https://mtgjson.com/), pulled weekly by a GitHub Action into small per-deck JSON files served from the repo. |
| **Keep-alive** | A GitHub Action pings Supabase twice a week so the free project never pauses. |
| **Tests** | Playwright (browser) and PGlite + `node:test` (database), run by GitHub Actions on every push. |

### Security and data integrity
- **Row Level Security on every table.** You can only write your own rows. Friends get read-only access, and only if you've shared with them. Nobody can create a share on your behalf.
- **Friend data is treated as untrusted.** It's re-validated on load, every value is escaped before rendering, and images only load from Scryfall's own domains.
- **Destructive actions are designed carefully.** Removing a pre-made deck subtracts exactly what it added and floors at zero, so cards you removed by hand never go negative. Removals need a second tap to confirm.

### How it's tested
I work in quality engineering, so testing was part of every change rather than an afterthought. The suite lives in [`tests/`](tests/README.md) and runs in GitHub Actions on every push:

- **8 database security tests** run the real SQL in an in-memory Postgres (PGlite). They prove a friend can read but never edit or delete, a friend request only opens up both ways once it's accepted, a share can't be forged, and signed-out visitors see nothing. The rules are tested where they live, in about a second (shift-left).
- **296 browser tests** use Playwright to drive the real app against fake Scryfall, exchange-rate and Supabase services. They cover adding cards, imports, wishlist, sets, friends and Compare, the deck builder, the life counter and game log, packs, pre-made decks, badges and the phone layout. They're fast, repeatable and never hit a real API.
- **Accessibility, Lighthouse and visual checks** on every push: axe-core scans every screen against WCAG 2.2 AA, Lighthouse holds accessibility, best-practice and SEO budgets, and a visual regression suite (run in Playwright's Docker image for stable screenshots) compares ten key screens with approved baselines.
- **Every bug found in real use became a regression test:** the foil effect showing on the wrong card, duplicate entries, scroll flicker, and the "don't go below zero" edge case.
- **The tests are themselves tested.** Old bugs were put back on purpose to confirm the right test goes red. That's how a weak test was found and fixed.

The [testing guide](tests/README.md) explains the approach for anyone learning test automation, including how to work with AI-written code without losing confidence in it.

---

## How it grew

Spellbinder wasn't designed up front. It grew a feature at a time, and the engineering grew with it:

1. **A single page (day 1, 31 KB).** One `index.html` with styles and script inline, saving to the browser. Supabase accounts, sync and friend sharing came the same afternoon.
2. **Features pile in (days 1–3, up to 216 KB).** Sets, decks, packs, the life counter, game log and badges, all in the same file and tested by hand.
3. **Tests and CI (day 3).** Playwright and PGlite suites in the repo, run on every push. Every bug fix since has come with a regression test shown failing first.
4. **Quality gates (day 4, ~320 KB).** Accessibility scans, Lighthouse budgets and visual regression joined the pipeline.
5. **Grown-up structure (day 4).** One 320 KB file had become hard to work in, so the CSS moved to `styles.css` and the JavaScript to per-feature scripts in `js/`, with Prettier formatting enforced in CI. There's still no build step. The refactor was proven safe by the suite: every test, accessibility scan and visual baseline came out unchanged.

The longer version, with the bugs the process caught, is in the [case study](https://adamholbrook.github.io/spellbinder/case-study.html).

## Run your own copy

### 1. Supabase (accounts and database)
1. Create a free project at [supabase.com](https://supabase.com). A European region suits UK users.
2. In SQL Editor > New query, run `setup.sql`, then `friends.sql`, then `games.sql`.
3. In Authentication > Sign In / Providers > Email, turn **Confirm email** off. The built-in mailer only sends to your own team.
4. From the project's **Connect** dialog, copy the Project URL and publishable key into `config.js`.

### 2. GitHub Pages (hosting)
1. Put this repo on GitHub (public).
2. Go to Settings > Pages > Deploy from a branch > `main`, `/ (root)`.
3. It goes live at `https://YOUR-USERNAME.github.io/spellbinder/` within a couple of minutes.
4. In Supabase, go to Authentication > URL Configuration and set the Site URL to that address.
5. Optionally run the **Update pre-made decks** Action once from the Actions tab to fill `precons/` straight away. Otherwise it runs every Tuesday.

### 3. First run
Create your account and have your friends create theirs. You can then turn off **Allow new users to sign up** in Supabase if you want the group closed.

### Good to know
- There's no "forgot password" and no automatic backups on the free plan. Use **Download backup** in the footer.
- To check privacy, sign in as a second account and confirm it can't see the first account's cards until they're shared.

---

## Credits
Card data and images from [Scryfall](https://scryfall.com). Precon decklists from [MTGJSON](https://mtgjson.com). Exchange rates from [Frankfurter](https://www.frankfurter.app).

Spellbinder is unofficial fan content, not approved or endorsed by Wizards of the Coast. Magic: The Gathering and its card images are © Wizards of the Coast LLC.

Made by **Adam Holbrook**, built with **Claude** by Anthropic.
