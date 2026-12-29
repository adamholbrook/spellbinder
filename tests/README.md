# Spellbinder's tests

There are 137 automated checks in two layers. Together they run in about a minute, locally or on every push through GitHub Actions.

```bash
cd tests
npm ci
npx playwright install chromium   # first time only
npm test                          # database tests, then browser tests
npm run report                    # open the last browser test report
```

This page explains what's tested and why it's tested that way. It's written to be useful to someone learning test automation, not just to describe this project.

---

## The two layers

### 1. Database security tests (`db/`, 7 tests, about 1 second)
These answer **"who is allowed to see and change what?"**, which is the most important rule in an app that shares data between people.

They load the real `setup.sql`, `friends.sql` and `games.sql` into **PGlite**, an in-memory Postgres, then act as different users to show that:
- you only see your own cards until someone shares with you
- a share is one-way and read-only: a friend can look but never edit or delete
- nobody can create a share on someone else's behalf
- a friend request opens up both ways only once it's accepted, only the person who logged a game can change it, and unfriending closes it again
- signed-out visitors can do nothing except call the keep-alive ping

**Why test here and not through the browser?** The rules live in the database, so that's where they're tested. A bug in the interface can't hide a hole in the database, and these tests run in about a second with no Supabase account. That's shift-left in practice: the cheapest, fastest check sits closest to the thing it protects.

### 2. Browser tests (`e2e/`, 120 tests, about a minute)
These use **Playwright** to drive the real `index.html` in Chromium the way a person would: clicking, typing, uploading files and reading what's on screen. Each spec file covers one area:

| File | What it proves |
|---|---|
| `collection.spec.js` | Searching, choosing a printing, adding, merging duplicates, condition pricing, gain/loss |
| `card-popup.spec.js` | Foil effect, rules text and keywords, rulings, opening and closing, the enlarged view |
| `a11y.spec.js` | Accessibility: axe-core scans 16 screens and popups at desktop and phone size against WCAG 2.2 AA and best practices; any violation fails with the rule and element named |
| `learn.spec.js` | The combat helper's rules engine against 14 known fights (first strike, deathtouch + trample, menace, double strike…), Goldfish dealing, London mulligans, verdicts and the 1,000-hand test, and upgrade paths staying within budget |
| `import-voice.spec.js` | Importing an Archidekt deck into Decks with its sideboard, adding cards from a typed list, and adding cards by voice (with a stand-in microphone) |
| `import.spec.js` | The CSV template, Manabox, Moxfield and Archidekt exports, Archidekt deck text with category tags, helpful errors |
| `filters.spec.js` | Tag filtering and the value breakdown layout (both regressions) |
| `wishlist.spec.js` | Target prices, staying out of collection value, moving cards into the collection |
| `sets.spec.js` | Set completion, upcoming sets, the set browser and its sorting |
| `friends.spec.js` | Friend requests and accepting, unfriending, Compare, and that a friend's data can never run as code |
| `game-night.spec.js` | Pod mode logging a game by itself with friends and decks, commander damage, who goes first, matchups, the monthly table, night MVP, Wrapped and their badges |
| `boxes.spec.js` | Logging a whole box as its packs plus a promo, half-logged boxes surviving a reload, staying under the database's size limit, and seeing what friends opened |
| `keywords.spec.js` | The Keywords tab: every keyword in the official rulebook explained, search, filters, and the ones on your own cards |
| `shared-games.spec.js` | Picking friends as players, friends' games shown read-only, a game you both logged counted once, strangers' games never shown, and linking old games without changing anything else |
| `collection-says.spec.js` | The collection summary adapts to size: "can I build a deck yet?" for new players, best decks, tribes and Commander options for big collections |
| `builder.spec.js` | The builder's brain: what each card does read from its real wording, requests in plain words, decks with both halves of a theme, "What can I build?", taking your cards to your own AI and bringing its answer back, and changing or swapping cards with a tap |
| `decks.spec.js` | The builder only uses cards you own unless asked, dual lands, suggestions, filling gaps with cards you don't own, the Curve view, and unowned cards surviving a reload |
| `app.spec.js` | The installed app: opening offline (signed in with an expired sign-in too), saving changes offline and sending them later, plain offline messages, the service worker's install and updates, phones with a notch, and the install prompts |
| `coach.spec.js` | Deck tips in order of importance, their odds checked against a published figure and a simulation, deck history (merging, going back, results per version), and Goldfish's Test me |
| `play.spec.js` | Life counter → game log → stats |
| `packs.spec.js` | Logging a pack, profit maths |
| `precons.spec.js` | Adding a pre-made deck, removing it without ever going below zero, and very large boxes that need several database rows |
| `badges.spec.js` | Unlock animation, no replays, progress, the "since you were last here" summary |
| `rendering.spec.js` | Price updates keep card images in place (the scroll-flicker fix) |
| `mobile.spec.js` | Phone layout: nothing scrolls sideways, typing never triggers iOS zoom, taps are instant, and a finger can tilt the enlarged card without it sticking or closing |

---

### 3. Quality gates beyond "does it work"

**The offline copy's file list** (`npm run stamp:check`). `sw.js` lists every app file with a fingerprint of its contents, and phones only update when that list changes. Run `npm run stamp` after changing the app; the check fails the build if it was forgotten.

**Formatting** (first step of the test job). Prettier checks `styles.css` and every file in `js/`. Run `npm run format` to fix it. Keeping layout consistent means diffs show real changes, not whitespace.

**Accessibility** (`e2e/a11y.spec.js`, part of the browser tests). axe-core scans 16 screens and popups at desktop and phone size against WCAG 2.2 AA plus best practices. The first run found four real problems: an unlabelled select, no top-level heading, form fields labelled only by placeholders, and low-contrast text on the Wrapped cards. All are fixed, and any new violation fails the build with the rule and element named. Scans run with reduced motion so they check finished screens, not mid-animation ones (the contrast issue only showed up that way).

**Lighthouse** (a separate CI job, budgets in `lighthouserc.json`). Scores the real page three times on every push. Accessibility below 95, best practices below 90 or SEO below 90 fail the build; performance below 80 warns. Scores appear in the run summary, and the full report is kept as an artifact.

**Visual regression** (`visual/`, its own workflow). Screenshots of ten key screens are compared with approved baselines. Visual suites have a reputation for flakiness, so this one is built to avoid the usual causes:
- It only runs inside Playwright's official Docker image, so fonts and rendering are identical on every run. It's not part of `npm test`, because your laptop renders text slightly differently.
- All outside data is faked, the clock is frozen at a fixed date, shuffles use a fixed random seed, and animations are off.
- Comparisons are strict (a small per-pixel colour tolerance and at most 100 differing pixels). The first version allowed 1% of pixels to differ, and a canary pull request that nudged the accent colour from `#8f7bff` to `#7b8fff` sailed through. With the strict settings the same canary fails on 9 of 11 screens, and unchanged screens still pass run after run, because the Docker image renders identically every time.
- **When you change the design on purpose:** Actions → Visual → Run workflow, tick "update", and it commits fresh baselines. New screens get a baseline automatically the first time they run.
- When it fails, the `visual-diffs` artifact shows expected, actual and the difference side by side.

## Principles worth stealing

**1. Fake the outside world, not the app.** `helpers/world.js` answers every request the page makes: Scryfall, exchange rates, images and Supabase. The app itself runs exactly as shipped. Tests are therefore fast, never flaky because a real API was slow, never rate-limited, and free to run a thousand times. The fakes copy the shape of the real responses closely enough that the app can't tell the difference.

**2. Build test data, don't copy it.** `helpers/cards.js` has small builders (`sfCard()`, `item()`) with sensible defaults. A test only spells out what matters to it. For example, `sfCard({ eur: 5.5 })` says "the price is the point of this test" and nothing else gets in the way.

**3. Name tests after behaviour, in plain English.** "removing a deck never takes a card below zero, and keeps copies you already had" is a requirement anyone can read. If it fails, the name tells you what broke for the person using the app.

**4. Every bug becomes a test.** The foil effect showing on the wrong card, duplicate entries, scroll flicker and the negative-quantity edge case were each reported from real use. Each one is now covered, so it can't quietly come back.

**5. Test the tests.** A green test only matters if it would go red when the thing it guards breaks. Before trusting a test, put the bug back on purpose and watch it fail. Doing that here caught a weak test: the first version of the pre-made deck removal test still passed with the "never below zero" floor deleted, because its scenario never had fewer copies left than the deck added. It now gives away two of the three Mountains first, and goes red if the floor is removed.

**6. Assert what the person sees.** Most checks read the screen ("£4.68", "Removed 2 cards", "Ben ×1"). A few check internal state where that's the clearest statement of the rule, such as the exact quantities left after removing a deck.

---

## Built with AI, kept honest by tests

Spellbinder was built pair-programming with Claude. AI writes code quickly, which makes a fast, trustworthy test suite more important, not less. Each change was run against these tests before it shipped. Several "obviously fine" changes were caught by them, including a rendering optimisation that briefly showed an edited card twice. The workflow that worked:

1. Describe the behaviour you want in plain English.
2. Have the AI build it **and** the test that proves it.
3. Read the test first: is that really the requirement?
4. Break the code on purpose and confirm the test notices.
5. Only then trust the green tick.
