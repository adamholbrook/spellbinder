# 🃏 Spellbinder

**A Magic: The Gathering collection tracker, deck builder and games-night companion for a small group of friends.**

**Live:** [adamholbrook.github.io/spellbinder](https://adamholbrook.github.io/spellbinder/)

Spellbinder started as a weekend side project: a nicer way for me and a friend to see what our Magic cards are worth. It grew into a full app covering collecting, deck building, trading, game tracking and achievements. It is one static HTML file plus a free Supabase backend, with no framework and no build step.

I built it with [Claude](https://claude.ai), Anthropic's AI model, as a pair programmer. I set the direction, made the product calls and did the testing and bug-hunting. Claude wrote the code. It's a working example of using AI to go from a vague idea to something people actually use.

---

## What it does

### 📈 Your collection as a portfolio
- **Live market prices** from Scryfall (Cardmarket or TCGplayer), converted to GBP and adjusted for card condition (Near Mint down to Damaged).
- **Gain/loss** for each card and for the whole collection since you added it, plus a value-over-time chart with 1W, 1M, 3M and All ranges and a hover tooltip.
- **Where the value is:** a breakdown donut by colour or set, plus a **Biggest movers** panel.
- **Grid, Binder and Set views.** Binder view shows 3×3 pages laid out as a two-page spread. Set view shows completion per set, with set symbols and progress bars.
- **Foil cards tilt and shimmer** under your cursor or finger. Click any card to see a full-resolution version and download it.
- **"Your collection says…":** a plain-English read of what you own ("mostly green-red, light on removal, a G/R deck would use 70% of your cards").
- **"Since you were last here":** a summary of value changes, price spikes, wishlist bargains, cards your friends added, and new badges.

### ➕ Adding cards, fast
- **Search by name**, then pick the exact printing. Each printing is labelled (Promo pack · Planeswalker stamp, Extended art, Prerelease · Foil only…) so you can tell near-identical cards apart.
- **Set browser:** every card in any set, upcoming sets included, marked owned or missing. Sort by number, name, value or rarity.
- **Pre-made decks:** add a whole boxed precon (e.g. a Warhammer 40K Commander deck) in one go, and remove it cleanly again. Removal takes off exactly what the deck added and never goes below zero. A weekly GitHub Action keeps a library of **2,290 official decklists** from MTGJSON up to date.
- **CSV import** from a downloadable template, or straight from Manabox, Moxfield or Deckbox exports.
- **Pack log:** record what you paid and pulled from a booster, add the pulls in one go, and track whether your packs pay for themselves.
- Wishlist with **target-price alerts**, free-form **tags**, and **duplicate detection** that merges repeat adds instead of creating copies.

### 🃏 Learning and playing
- **"What it does":** each card's rules text with real mana symbols, plain-English explanations of keywords like *deathtouch* and *trample*, and the official rulings. Made for a friend who's new to the game.
- **Deck builder:** choose colours and an optional theme ("angels", "flying") and it builds a casual 60- or 40-card deck **from your own collection**. It includes dual and tri-lands you own, a mana curve, makeup stats and plain-English tips, and a "Cards worth getting" list of popular cheap cards you're missing, with one-tap wishlisting.
- **Life counter:** 2–4 players, with poison counters and a flipped layout for playing across a table. It feeds straight into the game log.
- **Game log:** win/loss record, streaks, head-to-head against each friend, and win rate per deck. Games a friend logs that include you show up for you too.

### 🤝 Friends
- **Read-only sharing:** see each other's collections and wishlists without being able to change anything. This is enforced in the database, not just hidden in the interface.
- **Compare:** each side's totals, then *"on his wishlist and you have it"* (instant trade ideas), what each of you has that the other doesn't, his biggest movers, and set completion side by side. You can jump from any of his cards into the full set browser with both of your counts shown.

### 🏆 Achievements
- **116 badges** across eleven categories in **bronze, silver, gold and legendary** tiers, including secret badges that stay hidden until you find them.
- A full-screen **unlock animation**: a spinning medal, a shine sweep and confetti.
- A Badges screen with tier tallies, progress bars and a "closest to unlocking" list.

---

## How it's built

| | |
|---|---|
| **Front end** | A single `index.html` (~215 KB) of hand-written HTML, CSS and vanilla JavaScript. No framework, no bundler, no build step. |
| **Hosting** | GitHub Pages. |
| **Accounts and sync** | Supabase (Postgres + Auth) on the free tier, using the public publishable key only. Works offline-first: changes queue locally and sync when you're back online. |
| **Card data** | [Scryfall API](https://scryfall.com/docs/api), rate-limited client-side to stay within its published limits, with caching for prices, sets and rules text. |
| **Exchange rates** | [Frankfurter](https://www.frankfurter.app/) (EUR/USD → GBP). |
| **Precon decklists** | [MTGJSON](https://mtgjson.com/), pulled weekly by a GitHub Action into small per-deck JSON files served from the repo. |
| **Keep-alive** | A GitHub Action pings Supabase twice a week so the free project never pauses. |

### Security and data integrity
- **Row Level Security on every table.** You can only write your own rows. Friends get read-only access, and only if you've shared with them. Nobody can create a share on your behalf.
- **Friend data is treated as untrusted.** It's re-validated on load, every value is escaped before rendering, and images only load from Scryfall's own domains.
- **Destructive actions are designed carefully.** Removing a pre-made deck subtracts exactly what it added and floors at zero, so cards you removed by hand never go negative. Removals need a second tap to confirm.

### How it was tested
I work in quality engineering, so testing was part of every change, not an afterthought:
- **Browser tests with Playwright**, run against mocked Scryfall, Frankfurter and Supabase. They cover search, adding, duplicate merging, the gain maths, imports, friends and compare, the deck builder, the life counter, packs, badges and pre-made decks, on both desktop and phone viewports.
- **Database security tests** run against an in-memory Postgres (PGlite) with the real `setup.sql`, `friends.sql` and `games.sql`. They prove that a friend can read but never edit or delete, that a share can't be forged, and that anonymous users see nothing.
- **Regression runs** before every push. Bugs I caught in use (foil state carrying over between cards, duplicate entries, scroll flicker, a negative-quantity edge case) each became a test.

---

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
