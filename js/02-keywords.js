/* Every keyword in Magic, in plain English: the ones on the card pop-up, and the Keywords tab in Play.
   Plain scripts loaded in order by index.html (no build step); they share one global scope. */
/* From the official rulebook of 6 November 2026 (Star Trek): all of rules 701 (keyword actions) and 702 (keyword abilities),
   the ability words in 207.2c, and the tokens and terms people ask about, plus a few Scryfall lists from joke and playtest cards. The explanations are our own.
   One line each: kind|name|other names it goes by|what it means. Kinds: e everyday ability, a other ability, x something
   you do, w ability word, t token or term. When a set brings new ones, add a line anywhere under its kind. */
const KEYWORDS = `
e|Deathtouch||Any amount of damage it deals to a creature is enough to destroy that creature.
e|Defender||Can't attack.
e|Double strike||Deals combat damage twice: once in the first-strike step, then again normally.
e|Enchant||Says what this Aura can be attached to.
e|Equip||Pay the cost to attach this Equipment to a creature you control. Only when you could cast a sorcery.
e|First strike||Deals its combat damage before creatures without first strike, so it can kill a blocker before being hit back.
e|Flash||You can cast it at any time you could cast an instant, even on your opponent's turn.
e|Flying||Can only be blocked by creatures with flying or reach.
e|Haste||Can attack (and use tap abilities) the turn it comes into play, instead of waiting a turn.
e|Hexproof|hexproof from|Your opponents can't target it with spells or abilities. You still can. "Hexproof from" something only stops that one thing.
e|Indestructible||Damage and 'destroy' effects don't kill it. It can still be exiled, sacrificed or shrunk to 0 toughness.
e|Lifelink||Damage it deals also gains you that much life.
e|Menace||Can't be blocked except by two or more creatures.
e|Protection||Can't be blocked, targeted, damaged or enchanted by anything with the named quality.
e|Prowess||Gets +1/+1 until end of turn whenever you cast a spell that isn't a creature.
e|Reach||Can block creatures with flying.
e|Trample||If it deals more damage than needed to kill its blockers, the extra goes through to the player.
e|Vigilance||Attacking doesn't tap this creature, so it can still block on your opponent's turn.
e|Ward||Whenever an opponent targets it, they must pay the ward cost or their spell or ability is countered.
a|Absorb||Each time something would damage this creature, that much of the damage is prevented.
a|Affinity||Costs {1} less for each of the named thing you control.
a|Afflict||Whenever it's blocked, the defending player loses that much life.
a|Afterlife||When it dies, you get that many 1/1 white and black Spirit tokens with flying.
a|Aftermath||You can only cast this half of the card from your graveyard. Then it's exiled.
a|Amplify||As it enters, reveal creature cards from your hand that share a type with it. It gets that many +1/+1 counters for each one.
a|Annihilator||Whenever it attacks, the defending player sacrifices that many permanents.
a|Ascend||If you control ten or more permanents, you get the city's blessing for the rest of the game.
a|Assist||Another player can help you pay the generic part of this spell's cost.
a|Augment||Attach this half of a creature to one with "host" to make one bigger creature. Only on cards from the joke set Unstable.
a|Aura swap||Pay the cost to swap this Aura with an Aura card in your hand.
a|Awaken||Pay the awaken cost instead, and it also turns a land you control into a 0/0 creature with haste and that many +1/+1 counters. It's still a land.
a|Backup||When it enters, put that many +1/+1 counters on target creature. If that's another creature, it also gains this creature's abilities this turn.
a|Banding||Creatures with banding (plus one without) can attack as a group and are blocked as a group. You choose how combat damage dealt to the group is shared out.
a|Bargain||You may sacrifice an artifact, enchantment or token as you cast this for a bonus.
a|Battle cry||Whenever it attacks, each other attacking creature gets +1/+0 until end of turn.
a|Beam me up||Cast this instant or sorcery from your graveyard by paying the cost and returning a creature you control to your hand. Then it's exiled.
a|Bestow||Cast it as an Aura on a creature instead. If that creature leaves, this stays behind as a creature.
a|Blitz||Cast it for the blitz cost and it has haste and draws you a card when it dies, but you sacrifice it at the end of the turn.
a|Bloodthirst||If an opponent was dealt damage this turn, it enters with that many +1/+1 counters.
a|Boast||An ability you can use once each turn, and only if this creature attacked that turn.
a|Bushido||Whenever it blocks or is blocked, it gets that much +/+ until end of turn. Bushido 2 means +2/+2.
a|Buyback||Pay the extra cost and the spell goes back to your hand instead of your graveyard.
a|Cascade||When you cast it, reveal cards from the top of your library until you hit a cheaper nonland card. You may cast that card for free.
a|Casualty||As you cast it, you may sacrifice a creature with at least that much power to copy the spell.
a|Champion||When it enters, exile another creature of the named type you control or sacrifice this. The exiled one comes back when this leaves.
a|Changeling||It counts as every creature type, all the time.
a|Cipher||Exile this spell onto one of your creatures. Whenever that creature deals combat damage to a player, you may cast a copy for free.
a|Cleave||Pay the cleave cost instead and ignore the words in [square brackets].
a|Companion||If your deck meets its rule, it can wait outside the game. Once per game you can pay {3} to put it into your hand.
a|Compleated||Pay 2 life for its Phyrexian mana instead of the colour, and it enters with two fewer loyalty counters for each time you did.
a|Conspire||As you cast it, tap two of your untapped creatures that share a colour with it to copy the spell.
a|Convoke||Your creatures can help cast this: tap one to pay for {1} or one mana of its colour.
a|Craft||Pay the cost and exile this along with the materials it asks for. It comes back turned over to its other side. Only when you could cast a sorcery.
a|Crew||Tap creatures with that much total power to turn this Vehicle into a creature until end of turn.
a|Cumulative upkeep||Each of your upkeeps, put an age counter on it, then pay the cost once for every age counter or sacrifice it.
a|Cycling|landcycling,typecycling,basic landcycling|Pay the cycling cost and discard this card to draw a card. Landcycling finds you a land of that kind instead.
a|Dash||Cast it for the dash cost and it has haste, but goes back to your hand at the end of the turn.
a|Daybound and nightbound|daybound,nightbound|These cards flip as day turns to night. It becomes night if a player casts no spells on their own turn, and day again if a player casts two or more on theirs.
a|Decayed||Can't block. If it attacks, you sacrifice it at the end of combat.
a|Delve||Each card you exile from your graveyard while casting it pays for {1}.
a|Demonstrate||When you cast it, you may copy it. If you do, choose an opponent to copy it too.
a|Dethrone||Whenever it attacks the player with the most life (or tied for it), it gets a +1/+1 counter.
a|Devoid||It has no colour, whatever mana it costs.
a|Devour||As it enters, sacrifice any number of creatures. It gets that many +1/+1 counters for each one.
a|Disguise||Cast it face down for {3} as a 2/2 with ward {2}. Turn it face up any time by paying the disguise cost.
a|Disturb||Cast it from your graveyard for the disturb cost, and it comes in as its other side.
a|Dredge||Instead of drawing a card, you may mill that many cards and return this from your graveyard to your hand.
a|Echo||On your next upkeep after it arrives, pay the echo cost or sacrifice it.
a|Embalm||Exile it from your graveyard to make a token copy of it that's a white Zombie. Only when you could cast a sorcery.
a|Emerge||Sacrifice a creature as you cast this to pay its emerge cost, less that creature's mana value.
a|Encore||Exile it from your graveyard to get a hasty token copy for each opponent, each attacking a different one. They're sacrificed at the end of the turn.
a|Enlist||As it attacks, you may tap another creature that isn't attacking to add that creature's power to this one.
a|Entwine||Pay the extra cost to get every option on the card instead of picking one.
a|Epic||You can't cast spells for the rest of the game, but you copy this one at each of your upkeeps.
a|Escalate||Pay the escalate cost for each extra option you choose beyond the first.
a|Escape||You can cast it from your graveyard by paying the escape cost and exiling other cards from your graveyard.
a|Eternalize||Exile it from your graveyard to make a token copy of it that's a 4/4 black Zombie. Only when you could cast a sorcery.
a|Evoke||Cast it for the evoke cost and it's sacrificed when it enters. You still get what it does on entering or leaving.
a|Evolve||Whenever a creature with greater power or toughness enters under your control, put a +1/+1 counter on this one.
a|Exalted||Whenever a creature you control attacks alone, it gets +1/+1 until end of turn. Each exalted you have adds another.
a|Exhaust||An ability you can activate only once.
a|Exploit||When it enters, you may sacrifice a creature. If you do, you get the bonus.
a|Extort||Whenever you cast a spell, you may pay {W/B}. If you do, each opponent loses 1 life and you gain that much.
a|Fabricate||When it enters, either put that many +1/+1 counters on it or make that many 1/1 Servo tokens.
a|Fading||It enters with that many fade counters. Take one off each of your upkeeps, and sacrifice it when you can't.
a|Fear||Can only be blocked by artifact creatures and black creatures.
a|Firebending||Whenever it attacks, you get that much red mana, which lasts until the end of combat.
a|Flanking||Whenever a creature without flanking blocks it, the blocker gets -1/-1 until end of turn.
a|Flashback||You can cast it again from your graveyard by paying the flashback cost, then it's exiled.
a|For Mirrodin!||When this Equipment enters, make a 2/2 red Rebel token and attach this to it.
a|Forecast||During your upkeep, you can pay the cost and show this card from your hand to use its ability. Once each turn.
a|Foretell||On your turn, pay {2} to put it face down in exile. On a later turn, cast it for its foretell cost.
a|Fortify||Like equip, but for lands: pay the cost to attach it to a land you control.
a|Freerunning||Cast it for this cost if a player was dealt combat damage this turn by one of your Assassins or commanders.
a|Frenzy||Whenever it attacks and isn't blocked, it gets that much extra power until end of turn.
a|Fuse||You can cast both halves of this card together from your hand if you pay for both.
a|Gift||You may promise an opponent a gift as you cast this. If you do, they get it and you get a bonus.
a|Graft||It enters with that many +1/+1 counters. Whenever another creature enters, you may move one onto it.
a|Gravestorm||When you cast it, copy it for each permanent that went to a graveyard from the battlefield this turn.
a|Harmonize||Cast it from your graveyard for this cost. You may tap one creature to make it cheaper by that creature's power. Then it's exiled.
a|Haunt||When it dies (or the spell resolves), exile it haunting a creature. You get its effect again when that creature dies.
a|Hidden agenda|double agenda|For draft games with conspiracy cards: start with it face down and secretly name a card, then reveal it whenever you like.
a|Hideaway||When it enters, look at that many cards from the top of your library and exile one face down. The card says how you get to play it.
a|Horsemanship||Can only be blocked by creatures with horsemanship.
a|Impending||Cast it for less, and it waits as a non-creature with that many time counters. Take one off at each of your end steps; when they're gone, it's a creature.
a|Improvise||Your artifacts can help cast this: each one you tap pays for {1}.
a|Increment||Whenever you spend more mana on a spell than this creature's power or its toughness, put a +1/+1 counter on it.
a|Infect||Deals damage to creatures as -1/-1 counters and to players as poison counters. Ten poison counters and a player loses.
a|Infinity (∞)|∞,infinity|This ability only works once the card has been harnessed.
a|Ingest||Whenever it deals combat damage to a player, that player exiles the top card of their library.
a|Intimidate||Can only be blocked by artifact creatures and creatures that share a colour with it.
a|Job select||When this Equipment enters, make a 1/1 Hero token and attach this to it.
a|Jump-start||Cast it from your graveyard by paying its cost and also discarding a card. Then it's exiled.
a|Kicker|multikicker|An optional extra cost you can pay when casting for a bonus effect. Multikicker can be paid any number of times.
a|Landwalk|plainswalk,islandwalk,swampwalk,mountainwalk,forestwalk,desertwalk,nonbasic landwalk,legendary landwalk|Can't be blocked if the defending player has that kind of land. Swampwalk works against anyone with a Swamp.
a|Level up||Pay the cost to add a level counter. It gets better at the levels shown. Only when you could cast a sorcery.
a|Living metal||On your turn, this Vehicle is also a creature, with no crew needed.
a|Living weapon||When this Equipment enters, create a 0/0 Germ token and attach this to it.
a|Madness||If you discard it, you may cast it for its madness cost instead of putting it in your graveyard.
a|Max speed||You only get this ability while your speed is 4, the top speed.
a|Mayhem||If you discarded it this turn, you can cast it from your graveyard for the mayhem cost.
a|Melee||Whenever it attacks, it gets +1/+1 for each opponent you attacked with a creature this combat.
a|Mentor||Whenever it attacks, put a +1/+1 counter on another attacking creature with less power.
a|Miracle||If it's the first card you've drawn this turn, you can show it and cast it straight away for the miracle cost.
a|Mobilize||Whenever it attacks, make that many 1/1 red Warriors that are already attacking. They're sacrificed at the end of the turn.
a|Modular||It enters with that many +1/+1 counters. When it dies, you may move its counters to an artifact creature.
a|More Than Meets the Eye||Cast it for this cost and it comes in as its other side.
a|Morph|megamorph|Cast it face down for {3} as a plain 2/2. Turn it face up any time by paying the morph cost. Megamorph also gives it a +1/+1 counter.
a|Mutate||Cast it onto a non-Human creature you own to merge them. It's whichever card is on top, with the abilities of them all.
a|Myriad||Whenever it attacks, you may get a copy attacking each other opponent too. The copies are exiled after combat.
a|Ninjutsu|commander ninjutsu|Return an unblocked attacker you control to your hand and put this onto the battlefield tapped and attacking.
a|Offering||Sacrifice something of the named type to cast this at any time, with its cost reduced by what you sacrificed.
a|Offspring||Pay the offspring cost as you cast it to also get a 1/1 token copy.
a|Outlast||Pay the cost and tap it to put a +1/+1 counter on it. Only when you could cast a sorcery.
a|Overload||Pay the overload cost and it hits everything it could target instead of just one. Read "target" as "each".
a|Paradigm||After it resolves the first time, it's exiled, and you may cast a free copy at the start of each of your first main phases for the rest of the game.
a|Partner|partner with,choose a background,friends forever,doctor's companion,character select|In Commander, you can have two commanders if both have partner. Some name exactly who they pair with, like "partner with", "friends forever" and "choose a Background".
a|Persist||When it dies with no -1/-1 counters on it, it comes back with one.
a|Phasing||It disappears and comes back on alternate untap steps of yours. While it's gone, the game treats it as if it doesn't exist.
a|Plot||On your turn, pay the plot cost to put it in exile. On a later turn, cast it for free.
a|Poisonous||Whenever it deals combat damage to a player, they get that many poison counters. Ten and they lose.
a|Power-up||An ability you can only activate once. It costs less on the turn this creature entered.
a|Prototype||You can cast it smaller and cheaper, using the cost and size in its box. It keeps its abilities.
a|Provoke||Whenever it attacks, you may untap one of the defending player's creatures and make it block this if it can.
a|Prowl||Cast it for the prowl cost if you've dealt combat damage to a player this turn with a creature that shares its type.
a|Rampage||Whenever it's blocked, it gets that much +/+ for each creature blocking it after the first.
a|Ravenous||It enters with X +1/+1 counters. If X is 5 or more, you also draw a card.
a|Read ahead||You choose which chapter this Saga starts on. The ones before it are skipped.
a|Rebound||If you cast it from your hand, it's exiled as it resolves, and you may cast it again for free on your next upkeep.
a|Reconfigure||Pay the cost to attach it to a creature as Equipment, or to take it off again. While it's attached, it isn't a creature.
a|Recover||When one of your creatures dies, you may pay to return this from your graveyard to your hand. If you don't, it's exiled.
a|Reinforce||Pay the cost and discard this card to put that many +1/+1 counters on a creature.
a|Renown||The first time it deals combat damage to a player, it gets that many +1/+1 counters and becomes renowned.
a|Replicate||Pay the replicate cost any number of times as you cast it. You get a copy for each time you paid.
a|Retrace||You can cast it from your graveyard by also discarding a land card.
a|Riot||It enters with your choice of haste or a +1/+1 counter.
a|Ripple||When you cast it, you may reveal that many cards from the top of your library and cast any with the same name for free.
a|Saddle||Tap other creatures with that much total power to saddle this Mount until end of turn. Only when you could cast a sorcery.
a|Scavenge||Exile it from your graveyard to put +1/+1 counters equal to its power on a creature. Only when you could cast a sorcery.
a|Shadow||Can only block, or be blocked by, creatures with shadow.
a|Shroud||Nobody can target it, not even you.
a|Skulk||Can't be blocked by creatures with greater power.
a|Sneak||During your declare blockers step, cast it for the sneak cost by returning one of your unblocked attackers to your hand. A creature comes in tapped and attacking.
a|Solved|to solve|What a Case does once you've solved it. "To solve" is what you need to do first.
a|Soulbond||Pair it with another creature when either one enters. Both get the bonus while they stay paired.
a|Soulshift||When it dies, you may return a Spirit card with that mana value or less from your graveyard to your hand.
a|Space sculptor||Splits the battlefield into three sectors (alpha, beta and gamma), and everyone's creatures are placed in one.
a|Spectacle||Cast it for the spectacle cost if an opponent lost life this turn.
a|Splice||As you cast a spell of the named kind, show this from your hand and pay its splice cost to add its text to that spell. You keep this card.
a|Split second||While it's on the stack, nobody can cast spells or use most abilities.
a|Spree||Choose one or more of its options, and pay the extra cost next to each one you pick.
a|Squad||Pay the squad cost any number of times as you cast it. You get a token copy for each time you paid.
a|Start your engines!||You get a speed of 1 if you have none. Once on each of your turns, when an opponent loses life, your speed goes up, to a maximum of 4.
a|Station||Tap another creature to put charge counters on this equal to that creature's power. It gets better at the numbers shown. Only when you could cast a sorcery.
a|Storied||Once you control three or more artifacts, legendary permanents or Sagas, you have an enduring story for the rest of the game, which some cards look for.
a|Storm||When you cast it, copy it for each other spell cast before it this turn.
a|Sunburst||It enters with a +1/+1 counter for each colour of mana you spent on it (charge counters if it isn't a creature).
a|Surge||Cast it for the surge cost if you or a teammate has already cast another spell this turn.
a|Suspend||Pay the suspend cost to exile it with time counters. Take one off each of your upkeeps, and when the last one goes you cast it for free. Creatures get haste.
a|Teamwork||An extra cost: tap creatures you control with the listed total power for a bonus.
a|Tiered||Choose one of its options and pay the extra cost next to it.
a|Toxic||Players dealt combat damage by it also get that many poison counters. Ten poison counters and a player loses.
a|Training||Whenever it attacks alongside a creature with greater power, put a +1/+1 counter on it.
a|Transfigure||Pay the cost and sacrifice it to find a creature with the same mana value and put it straight onto the battlefield.
a|Transmute||Pay the cost and discard this card to find another card with the same mana value. Only when you could cast a sorcery.
a|Tribute||As it enters, an opponent chooses: it gets that many +1/+1 counters, or you get the bonus on the card.
a|Umbra armor|totem armor|If the creature it's on would be destroyed, this Aura is destroyed instead. Used to be called totem armor.
a|Undaunted||Costs {1} less for each opponent you have.
a|Undying||When it dies with no +1/+1 counters on it, it comes back with one.
a|Unearth||Pay the cost to bring it back from your graveyard with haste. It's exiled at the end of the turn. Only when you could cast a sorcery.
a|Unleash||You may have it enter with a +1/+1 counter. It can't block while it has one.
a|Vanishing||It enters with that many time counters. Take one off each of your upkeeps, and sacrifice it when the last one goes.
a|Visit||What this Attraction does when your visit roll lands on one of its lit-up numbers.
a|Warp||Cast it cheaply for the warp cost. It's exiled at the end of the turn, and you can cast it again from there on a later turn.
a|Web-slinging||Cast it for this cost by also returning one of your tapped creatures to your hand.
a|Wither||It deals damage to creatures as -1/-1 counters, so the damage doesn't wear off.
x|Abandon||In the Archenemy game, turn an ongoing scheme face down and put it on the bottom of the scheme deck.
x|Activate||Use an ability written as "cost: effect" by paying the cost.
x|Adapt||If it has no +1/+1 counters, put that many +1/+1 counters on it.
x|Airbend||Exile it. While it's exiled, its owner may cast it for {2}.
x|Amass||Put that many +1/+1 counters on your Army. If you don't have one, make a 0/0 Army token first.
x|Assemble||Put a Contraption onto the battlefield. Only on cards from the joke set Unstable.
x|Assimilate||Take control of a creature, or put a creature card onto the battlefield under your control. It gets a +1/+1 counter and becomes a Borg artifact creature.
x|Attach||Put an Aura or Equipment onto something.
x|Behold||Show a card of the named kind from your hand, or choose one you already control.
x|Blight||Put that many -1/-1 counters on a creature you control.
x|Bolster||Put that many +1/+1 counters on your creature with the least toughness.
x|Cast||Play a spell from your hand (or wherever a card lets you) by paying its cost.
x|Clash||You and an opponent each reveal your top card. The higher mana value wins. You can each put your card on the bottom.
x|Cloak||Put a card face down as a 2/2 creature with ward {2}. If it's a creature card, turn it face up any time for its mana cost.
x|Collect evidence||Exile cards from your graveyard with that much total mana value.
x|Connive||Draw a card, then discard a card. If you discarded a nonland card, put a +1/+1 counter on this creature.
x|Convert||Turn a Transformers card over to its other side.
x|Counter||Stop a spell or ability from happening. A countered spell goes to the graveyard.
x|Create||Put a token onto the battlefield.
x|Destroy||Put it from the battlefield into its owner's graveyard. Indestructible things can't be destroyed.
x|Detain||Until your next turn, it can't attack, block or use its activated abilities.
x|Discard||Put a card from your hand into your graveyard.
x|Discover||Exile cards from the top of your library until you hit a nonland card with that mana value or less. Cast it for free or put it in your hand.
x|Double||Give it as much again: a creature with doubled power goes from 3 to 6.
x|Earthbend||Turn one of your lands into a 0/0 creature with haste and that many +1/+1 counters. It's still a land. If it dies or is exiled, it comes back tapped.
x|Empower Jace|empower|Put that many loyalty counters on your Jace token. If you don't have one, make it first.
x|Endure||Either put that many +1/+1 counters on it, or make a white Spirit token that size.
x|Exchange||Swap the two things named. If the whole swap can't happen, none of it does.
x|Exert||Push it for a bonus when it attacks. It won't untap during your next untap step.
x|Exile||Take it out of the game, face up in its own pile. It only comes back if something says so.
x|Explore||Reveal the top card of your library. If it's a land, put it in your hand. Otherwise put a +1/+1 counter on this creature, and you may put the card in your graveyard.
x|Face a villainous choice||The player picks one of two nasty options, and it happens.
x|Fateseal||Look at that many cards from the top of an opponent's library, then put any of them on the bottom and the rest back on top.
x|Fight||Each creature deals damage equal to its power to the other.
x|Forage||Exile three cards from your graveyard, or sacrifice a Food.
x|Goad||Until your next turn, that creature has to attack if it can, and has to attack someone other than you if it can.
x|Harness||Switch it on for good. Its ∞ ability works from then on.
x|Heal||Take off damage a creature has been dealt this turn.
x|Incubate||Make an Incubator token with that many +1/+1 counters. Pay {2} to turn it into a 0/0 Phyrexian artifact creature.
x|Investigate||Create a Clue token. You can pay {2} and sacrifice it to draw a card.
x|Learn||Either put a Lesson card from outside the game into your hand, or discard a card to draw a card.
x|Manifest||Put a card face down as a plain 2/2 creature. If it's a creature card, turn it face up any time for its mana cost.
x|Manifest dread||Look at the top two cards of your library. Put one face down as a 2/2 creature and the other in your graveyard.
x|Meld||Join two particular cards into one giant card, printed across both their backs.
x|Mill||Put that many cards from the top of a library into its owner's graveyard.
x|Monstrosity||If it isn't monstrous yet, put that many +1/+1 counters on it and it becomes monstrous. Works once.
x|Open an Attraction||Put the top card of your Attraction deck onto the battlefield.
x|Planeswalk||In the Planechase game, move on to the next plane.
x|Play||Cast a spell or put down a land. You can usually play one land each turn.
x|Populate||Make a copy of a creature token you control.
x|Proliferate||Choose any number of things that have counters, and give each one more of a counter it already has.
x|Recruit||Draw a card, then discard a card. If you discarded a nonland card, make a 1/1 white Human Soldier token.
x|Regenerate||The next time it would be destroyed this turn, it isn't. It's tapped, healed and taken out of combat instead.
x|Reveal||Show a card to everyone.
x|Roll to visit your Attractions||Roll a six-sided die. You visit each of your Attractions with that number lit up.
x|Sacrifice||Put something of your own into the graveyard. Even indestructible things can be sacrificed.
x|Scry||Look at that many cards from the top of your library, then put any of them on the bottom and the rest back on top in any order.
x|Search||Look through a library for a card.
x|Set in motion||In the Archenemy game, turn the top scheme card face up.
x|Shuffle||Mix up a library so nobody knows the order.
x|Support||Put a +1/+1 counter on each of up to that many creatures.
x|Surveil||Look at that many cards from the top of your library, then put any into your graveyard and the rest back on top in any order.
x|Suspect||The creature has menace and can't block.
x|Tap and untap|tap,untap|Turn a card sideways to show it's been used, or back upright so it's ready again. {T} in a cost means tap this.
x|The Ring tempts you||Choose a creature as your Ring-bearer. Each time you're tempted, the Ring gives it another power, up to four.
x|Time travel||For each of your suspended cards and permanents with time counters, add or remove a time counter.
x|Transform||Turn this double-faced card over to its other side.
x|Triple||Make it three times as much: a creature with tripled power goes from 3 to 9.
x|Venture into the dungeon||Start a dungeon, or move to its next room, and get what the room says.
x|Vote||Each player, in turn order, picks one of the options. The card says what the result does.
x|Waterbend||Pay the cost, but your artifacts and creatures can help: each one you tap pays for {1}.
w|Adamant||You get a bonus if you spent three or more mana of the same colour to cast it.
w|Addendum||You get a bonus if you cast it during your main phase.
w|Alliance||Triggers whenever another creature enters under your control.
w|Battalion||Triggers when this and at least two other creatures attack.
w|Battlefront||Counts how many opponents you attacked this turn.
w|Bloodrush||Pay the cost and discard this creature card to boost an attacking creature.
w|Celebration||Works if two or more nonland permanents entered under your control this turn.
w|Channel||Pay the cost and discard this card for an effect, instead of casting it.
w|Chroma||Counts mana symbols of a colour in costs.
w|Cohort||Tap this and another untapped Ally you control for an effect.
w|Constellation||Triggers whenever an enchantment enters under your control.
w|Converge||Gets better with each different colour of mana you spent to cast it.
w|Corrupted||Works if an opponent has three or more poison counters.
w|Council's dilemma||Everyone votes between two options, and each vote counts towards the result.
w|Coven||Works if you control three or more creatures with different powers.
w|Delirium||Works if there are four or more card types among the cards in your graveyard.
w|Descend|descend 4,descend 8,descended|Works if you have that many permanent cards in your graveyard. "Descended" means one went there this turn.
w|Disappear||Works if a permanent left the battlefield under your control this turn.
w|Domain||Counts the different basic land types (Plains, Island, Swamp, Mountain, Forest) among your lands.
w|Eerie||Triggers whenever an enchantment enters under your control, or you fully unlock a Room.
w|Eminence||This commander's ability works even from the command zone, before you've cast it.
w|Enrage||Triggers whenever this creature is dealt damage.
w|Fateful hour||Works if you have 5 life or less.
w|Fathomless descent||Counts the permanent cards in your graveyard.
w|Federation||Counts the different creature types among your creatures that aren't Borg.
w|Ferocious||Works if you control a creature with 4 or more power.
w|Flurry||Triggers whenever you cast your second spell each turn.
w|Formidable||Works if your creatures have 8 or more power between them.
w|Grandeur||Discard another card with this same name for an effect.
w|Hellbent||Works if you have no cards in your hand.
w|Hero's Reward||A bonus when you beat one of the enemy cards in the old Theros challenge decks.
w|Heroic||Triggers whenever you cast a spell that targets this creature.
w|Imprint||Exiles a card with this one, then uses it for something.
w|Infusion||You get a bonus if you gained life this turn.
w|Inspired||Triggers whenever this creature untaps.
w|Join forces||Every player can chip in mana, and the total decides how big the effect is.
w|Kinfall||Triggers whenever a creature that shares a type with this enters under your control. Only on playtest cards.
w|Kinship||On your upkeep, look at your top card. If it shares a creature type with this, you can show it for a bonus.
w|Landfall||Triggers whenever a land enters the battlefield under your control.
w|Landship||On your upkeep, if the top card of your library is a land, you can show it to get a token. Only on playtest cards.
w|Legacy||As you build your deck, circle the extra abilities you want. Each one makes the card cost more. Only on playtest cards.
w|Lieutenant||Works while you control your commander.
w|Magecraft||Triggers whenever you cast or copy an instant or sorcery.
w|Metalcraft||Works if you control three or more artifacts.
w|Morbid||Works if a creature died this turn.
w|Opus||Triggers whenever you cast an instant or sorcery, and does more if you spent five or more mana on it.
w|Pack tactics||Triggers when this attacks, if your attackers have 6 or more power between them.
w|Paradox||Triggers whenever you cast a spell from anywhere other than your hand.
w|Parley||Everyone reveals their top card. You get something for each nonland one, then everyone draws a card.
w|Radiance||Affects the target and everything else of the same kind that shares a colour with it.
w|Raid||Works if you attacked this turn.
w|Rally||Triggers whenever this or another Ally enters under your control.
w|Renew||Pay the cost and exile this from your graveyard to put counters on a creature. Only when you could cast a sorcery.
w|Repartee||Triggers whenever you cast an instant or sorcery that targets a creature.
w|Revolt||Works if a permanent you controlled left the battlefield this turn.
w|Rulebreaker||A deck with this commander can break one deck-building rule. The card says which.
w|Secret council||Everyone votes in secret, then all the votes are revealed together.
w|Seek out||Triggers whenever you draw your second card each turn.
w|Spell mastery||You get a bonus if there are two or more instants or sorceries in your graveyard.
w|Strange new worlds||Counts how many of your lands have different names.
w|Strive||Costs more for each extra target you choose.
w|Survival||Triggers at your second main phase, if this creature is tapped.
w|Sweep||Return any number of one kind of basic land to your hand. The more you return, the bigger the effect.
w|Tempting offer||You get an effect, then each opponent can take it too. You get it again for each one who does.
w|Threshold||Works if you have seven or more cards in your graveyard.
w|Underdog||You get a bonus if you've already lost a game in this match. Only on playtest cards.
w|Undergrowth||Counts the creature cards in your graveyard.
w|Valiant||Triggers the first time each turn you target this creature with a spell or ability.
w|Vivid||Counts the different colours among your permanents.
w|Void||Works if a nonland permanent left the battlefield this turn, or a spell was warped this turn.
w|Will of the council||Everyone votes, and the option with the most votes happens.
w|Will of the Planeswalkers||In the Planechase game, everyone votes on whether to planeswalk or cause chaos.
t|Blood||A token. Pay {1}, tap it, discard a card and sacrifice it to draw a card.
t|City's blessing||You get it for the rest of the game once you control ten permanents with ascend around. Some cards then get better.
t|Clue||A token. Pay {2} and sacrifice it to draw a card.
t|Commit a crime||Target an opponent, something they control or a card in their graveyard. Any spell or ability counts.
t|Energy||{E} counters you save up and spend. They're yours, not a card's, so they stay when a card leaves.
t|Expend||Triggers when the mana you've spent on things this turn reaches that total.
t|Face a dilemma||Happens whenever you choose from a list of options on a spell or ability.
t|Food||A Food is a token you can pay {2}, tap and sacrifice to gain 3 life.
t|Historic||Artifacts, legendary cards and Sagas.
t|Lander||A token. Pay {2}, tap and sacrifice it to put a basic land from your library onto the battlefield tapped.
t|Mana value|converted mana cost|The total amount of mana in a card's cost. {2}{G} has mana value 3.
t|Map||A token. Pay {1}, tap and sacrifice it to have one of your creatures explore. Only when you could cast a sorcery.
t|Modified||A creature with a counter on it, an Equipment attached, or one of your own Auras on it.
t|Monarch||The monarch draws an extra card at the end of their turn. Deal combat damage to the monarch and you take the crown.
t|Mutagen||A token. Pay {1}, tap and sacrifice it to put a +1/+1 counter on a creature.
t|Outlaw||Any Assassin, Mercenary, Pirate, Rogue or Warlock.
t|Party||Up to one each of a Cleric, Rogue, Warrior and Wizard you control. A full party is all four.
t|Permanent||Anything on the battlefield: creatures, lands, artifacts, enchantments, planeswalkers and battles.
t|Powerstone||A token that taps for {C}, which you can't spend on nonartifact spells.
t|Prepared|prepare|While a creature is prepared, you can cast a copy of the spell printed on it. Doing that unprepares it.
t|Role|role token|A token Aura attached to a creature, like Royal (+1/+1 and ward {1}) or Cursed (it becomes a 1/1). A creature can only have one Role from each player.
t|Speed||Goes from 1 to 4 on cards with "start your engines!". Hitting 4 switches on max speed abilities.
t|The initiative|initiative|Whoever has it ventures into the Undercity each upkeep. Deal combat damage to them and you take it.
t|Treasure||A Treasure is a token you can sacrifice to add one mana of any colour.
`
  .trim()
  .split("\n")
  .map(l => {
    const [kind, name, also, text] = l.split("|");
    return { kind, name, also: also ? also.split(",") : [], text };
  })
  .sort((a, b) => a.name.localeCompare(b.name));
const KWMAP = new Map(KEYWORDS.flatMap(k => [k.name, ...k.also].map(n => [n.toLowerCase(), k])));
/* Scryfall names every variety on its own ("plainscycling", "snow swampwalk"), so those find the one they belong to */
const kwFor = n => {
  const k = String(n).toLowerCase().trim();
  return (
    KWMAP.get(k) ||
    (/walk$/.test(k) && KWMAP.get("landwalk")) ||
    (/cycling$/.test(k) && KWMAP.get("cycling")) ||
    (/^(hexproof|protection) from/.test(k) && KWMAP.get(k.split(" ")[0])) ||
    null
  );
};
/* ---------- The Keywords tab ---------- */
const KWKIND = {
  e: ["Everyday", "Abilities you'll see in almost every set"],
  a: ["Abilities", "Other abilities"],
  x: ["Actions", "Things cards tell you to do"],
  w: ["Ability words", "A label for cards that care about the same thing"],
  t: ["Tokens & terms", "Tokens and game terms"],
};
let kwQ = "",
  kwKind = "", // "" for all of them, a kind, or "mine"
  kwOwn = null;
/* how many of your different cards have each one */
function kwMine() {
  const m = new Map(),
    seen = new Set();
  for (const i of own()) {
    const n = fname(i.card.name);
    if (seen.has(n)) continue;
    seen.add(n);
    for (const k of new Set((i.card.kw || []).map(kwFor).filter(Boolean))) m.set(k, (m.get(k) || 0) + 1);
  }
  return m;
}
/* names first, starting with what you typed, then anywhere in the name, then in the explanation */
function kwFind(q, kind) {
  const w = q.trim().toLowerCase(),
    /* the explanation counts from the start of a word: "ward" shouldn't find "towards" */
    inText = w.length > 2 && new RegExp("(^|[^a-z])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"),
    rank = k => {
      const names = [k.name, ...k.also].map(n => n.toLowerCase());
      if (!w) return 1;
      if (names.some(n => n === w)) return 4;
      if (names.some(n => n.startsWith(w))) return 3;
      if (names.some(n => n.includes(w))) return 2;
      return inText && inText.test(k.text) ? 1 : 0;
    };
  return KEYWORDS.filter(k => !kind || (kind === "mine" ? kwOwn.has(k) : k.kind === kind))
    .map(k => [k, rank(k)])
    .filter(x => x[1])
    .sort((a, b) => b[1] - a[1] || a[0].name.localeCompare(b[0].name))
    .map(x => x[0]);
}
const kwMark = (t, q) => {
  const w = q.trim(),
    i = w ? t.toLowerCase().indexOf(w.toLowerCase()) : -1;
  return i < 0
    ? esc(t)
    : `${esc(t.slice(0, i))}<mark>${esc(t.slice(i, i + w.length))}</mark>${esc(t.slice(i + w.length))}`;
};
const kwLetter = k => (/^[a-z]/i.test(k.name) ? k.name[0].toUpperCase() : "#");
function drawKeywords() {
  const v = $("kwView");
  kwOwn = kwMine();
  if (kwKind === "mine" && !kwOwn.size) kwKind = "";
  if (!$("kwQ")) {
    v.innerHTML = `<div class="kwtop"><input id="kwQ" type="search" placeholder="Find a keyword, e.g. ward" aria-label="Find a keyword" autocomplete="off" enterkeyhint="search">
      <div class="kwchips" id="kwChips" role="group" aria-label="Which keywords"></div></div>
      <p class="meta" id="kwN" role="status"></p><div id="kwAZ" class="kwaz"></div><div id="kwList"></div>`;
    $("kwQ").oninput = e => {
      kwQ = e.target.value;
      kwDraw();
      v.scrollTop = 0;
    };
  }
  $("kwQ").value = kwQ;
  kwDraw();
}
function kwDraw() {
  const l = kwFind(kwQ, kwKind),
    chip = (k, n) =>
      `<button type="button" data-kwk="${k}" data-key="k${k}" aria-pressed="${k === kwKind}">${n}</button>`;
  patch(
    $("kwChips"),
    chip("", "All") +
      Object.entries(KWKIND)
        .map(([k, [n]]) => chip(k, esc(n)))
        .join("") +
      (kwOwn.size ? chip("mine", "On your cards") : "")
  );
  $("kwN").textContent = l.length
    ? `${plural(l.length, "keyword")}${kwKind && kwKind !== "mine" ? ` · ${KWKIND[kwKind][1]}` : kwKind ? " on cards you own" : ""}`
    : "";
  const card = k => {
    const n = kwOwn.get(k) || 0,
      also = k.also.length ? `<div class="meta">Also: ${k.also.map(x => kwMark(x, kwQ)).join(", ")}</div>` : "";
    return `<article class="kwc k-${k.kind}" data-key="${esc(k.name)}"><div class="kwh"><h3>${kwMark(k.name, kwQ)}</h3><span class="kwt">${esc(KWKIND[k.kind][0])}</span></div><p>${sym(k.text)}</p>${also}${n ? `<div class="kwown">✓ On ${plural(n, "card")} you own</div>` : ""}</article>`;
  };
  const by = new Map();
  if (kwQ.trim()) by.set("", l);
  else for (const k of l) by.set(kwLetter(k), [...(by.get(kwLetter(k)) || []), k]);
  const letters = [...by.keys()].filter(Boolean);
  $("kwAZ").hidden = letters.length < 6;
  $("kwAZ").innerHTML = letters
    .map(x => `<button type="button" data-kwl="${x}" aria-label="Jump to ${x}">${x}</button>`)
    .join("");
  $("kwList").innerHTML = l.length
    ? [...by]
        .map(
          ([x, ks]) =>
            `<section${x ? ` id="kwl-${x}"` : ""}>${x ? `<h2 class="kwsec">${x}</h2>` : ""}<div class="kwgrid">${ks.map(card).join("")}</div></section>`
        )
        .join("")
    : `<div class="empty"><p>Nothing matches “${esc(kwQ.trim())}”${kwKind ? " here" : ""}.</p>${kwKind ? '<button type="button" data-kwk="">Look in all of them</button>' : '<p class="meta">Check the spelling, or try part of the word.</p>'}</div>`;
}
$("kwView").addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.kwk != null) {
    kwKind = b.dataset.kwk;
    kwDraw();
    $("kwView").scrollTop = 0;
    $("kwChips").querySelector("[aria-pressed=true]")?.scrollIntoView({ block: "nearest", inline: "center" });
  } else if (b.dataset.kwl) {
    const v = $("kwView"),
      s = $("kwl-" + b.dataset.kwl);
    v.scrollTo({
      top:
        s.getBoundingClientRect().top -
        v.getBoundingClientRect().top +
        v.scrollTop -
        v.querySelector(".kwtop").offsetHeight,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }
});
