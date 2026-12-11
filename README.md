# Spellbinder
MTG card portfolio. Static site on GitHub Pages, accounts and sync on Supabase.

## 1. Supabase (accounts and database)
1. Sign up at supabase.com and create a free project. Pick a London or other European region.
2. SQL Editor > New query: paste all of `setup.sql` and Run. Then do the same with `friends.sql`, then `games.sql`.
3. Authentication settings for the Email provider: turn **Confirm email** off. The built-in mailer only delivers to your own team, so friends would never get the confirmation.
4. Open the project's Connect dialog, copy the Project URL and the publishable key into `config.js`.

## 2. GitHub Pages (hosting)
1. Create a public repo called `spellbinder`.
2. Add file > Upload files: `index.html`, `config.js`, `setup.sql`, `README.md`. Commit.
3. Settings > Pages > Deploy from a branch > `main`, `/ (root)` > Save.
4. After a minute or two it's live at `https://YOUR-USERNAME.github.io/spellbinder/`.
5. In Supabase, Authentication > URL Configuration: set Site URL to that address.

## 3. First run
Create your account, and your friends create theirs. Then consider turning off **Allow new users to sign up** so strangers can't.

## Good to know
- Free Supabase projects pause after a week without activity. The `Keep Supabase awake` GitHub Action pings it twice a week to prevent that (needs `friends.sql`, which adds the ping function). If it ever does pause, restore it from the dashboard.
- There is no "forgot password" yet, and no automatic backups on the free plan. Use Download backup.
- To check privacy: sign in as a second account and confirm it sees none of the first account's cards.

## Friends
Open **Friends** (top bar, when signed in). Each of you saves a name, then shares with the other by name. Sharing is read-only and one-way: they can see your cards and wishlist, never change them. **Compare** shows what's on each other's wishlist that the other owns, and what you each have that the other doesn't.

## Play
**Play** (top bar) has a life counter for 2–4 players and a game log with your record, head-to-head and deck win rates. Signed in, games sync to your account (needs `games.sql`), and games a friend logs with you in them show up in your log too.

## Decks
**Decks** (top bar) builds a casual deck from your own collection only: pick colours and an optional theme (angels, flying, elves…). It shows the mana curve, makeup and tips, lets you tweak it, and suggests popular cheap cards you don't own yet ("Cards worth getting") with one tap to wishlist. Saved decks live in the same `games` table as the game log, and their names appear in the game log's deck box.

## Packs, badges and "since you were last here"
**Log a pack** (in Add a card) records what you paid and pulled, adds the cards to your collection, and keeps score of whether your packs pay for themselves (your friends' scores show too). **🏆 Badges** in the top bar unlock as you collect, play and build, with an animation when you earn one. When you come back after a few hours, a card at the top sums up what changed: collection value, big price moves, wishlist cards under target, cards your friends added and new badges. Packs and badges are saved in the same `games` table as decks.
