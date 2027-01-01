# Real players, and the three groups

People come from three groups, and the settings on the front page switch each of them on or off (Jesse, 31 December):

| Group | Who | Where they are |
| --- | --- | --- |
| `pros` | The twenty best men and women of the world ranking of 28 December 2026 | `src/data/professionals.ts`. They are public figures, so they may be in the repository. Their faces are likenesses made from the library, some of them measured on photos, and only photos with a free licence are in the game (`docs/ARCHITECTURE.md`, "The forty professionals have a head of their own") |
| `own` | People Jesse knows, from the database of another app | Only on the phone, sent there by that app: see "How the list gets here" |
| `random` | 60 made-up people, six of every level | `src/players/crowd.ts` |

**Never put names, ratings or descriptions of people Jesse knows, or passwords, in this repository**, also not in tests, examples and commit messages. The page is public: whatever is in the build can be read by anybody.

## What is ready

- **`Known`** (`src/players/known.ts`) is somebody of a group: id, first and last name, rating, and everything that may be said about them by hand, all of it optional: `traits`, `stats` (0 to 100, as on the screens), `body` (face, height, headband and so on), side, left-handed, partner, club, a line for the match sheet, and `mates`: who they play with and how often, as `{ id, times }`, the most frequent ones first. Twelve are kept, and only ids from the own list. `level` is how good they really are when the rating says something else, and `strength` how good that turns out to be when `level` had to be corrected for it (only the professionals have it).
- **`personFrom(known)`** makes the player. What isn't said is drawn from the id and the level, so it is always the same. Who isn't described is balanced: stats differ about 6 to 8 points around their own average (about 18 for the people that a career makes up), they have at most one trait, and it adds less than half of what it does for somebody who was given it. What is said counts in full, and the rest moves so that all of it together fits the level. Such people are an even match for the regulars of the club at every level that was measured (0, 1, 3 and 6: 49 to 50 points in 100).
- **Names**: of the `own` group a career, a match and a file only ever hold the first name and one letter (`nameIn`). The full name is looked up by id when a screen draws it (`shownName`, `callThem` in `src/app/people.ts`), and only with "Full names" on. What is kept gets its title from `titleToKeep`, and `shownIn` fills in the full names again on a screen. Two people with the same first name and letter get their rating behind it where they are together, and in the list their club. That switch is there when the list holds full last names. The search in the friendly match menu finds somebody by their whole last name either way: whoever types it knows it, and what is shown stays a letter.
- **`Roster`** (`src/players/roster.ts`) is everybody of the groups that are on. It is a `PlayerSource`, so new people in a career come out of it, and it makes the pairs for friendlies: real partners together, the others with somebody else every day. Whoever is asked for by a career place has to be within 0.3 of it. Where a group has nobody, a career invents somebody and a friendly gets the regulars of the club. Random players only come when they are switched on. `matesOf(id)` says who somebody plays with most, for the suggestion in the friendly match menu (Jesse, 1 January: "when I select a player, it should suggest the teammate that he plays with most often"). One of the two saying so is enough.
- **The list** is read by `readPeople` (`src/players/list.ts`), which only lets through what the game knows, and is kept on the phone under `people`: `keepPeople(list)` stores what the Padel app sent, `forgetPeople()` takes it away. It is no save, so it never goes into a file. Ids have to start with `own-`. 100,000 people were tried in a browser: the game still starts in two seconds.
- A career stores the complete player and never needs the list again for somebody who is in it. `retouch(career, id, hand)` changes somebody who already plays in one.
- **The four pairs of the club and Milan** are nobody's group: they play at any level, which nobody from a group does.

## How the list gets here

There is no server of our own and no password (Jesse chose this on 1 January). The Padel app is online behind a Google sign-in that only lets Jesse in, and that is the login.

1. "Get my players" in the settings (`askPadel` in `src/app/fetchPeople.ts`) opens `/game` of the Padel app in a tab. That tab asks for the Google sign-in when it has to.
2. Jesse taps Send there. The page posts a parcel to the tab that opened it, and only to the address of the game: `{ padelApp: 'people', people: [...] }`.
3. The game listens to that one tab and that one address, reads the parcel (`src/players/parcel.ts`, `readPeople`), keeps it with `keepPeople` and answers `{ glassGlory: 'got', count }`, so the page can say that it worked. A parcel without anybody changes nothing.
4. When the two tabs have lost each other (a sign-in in between, or Android closed the game), the page offers the same parcel as a file, and "Open a file" in the settings reads it. That file holds full names.

"Remove my players" calls `forgetPeople`. New ratings come along by doing it again.

- **Nothing here is a secret.** The address of the Padel app is in the game, and whoever opens it without that Google account sees nothing.
- **What is sent per person**: `id`, `first`, `last`, `rating`, `woman` when that is known (without it they are a man), who they play with, and `said`. Never a member number, a profile or a match. The id is `own-` and a keyed hash of the real one, so it can't be used to look somebody up, and it stays the same, so careers keep their people.
- **`said` is what Jesse wrote about somebody**, in plain words: `looks`, `traits`, `side` and `other`. It comes from a spreadsheet that Jesse uploads in the Padel app. `described` in `src/players/describe.ts` turns it into the fields of `Known`, again every time the list is read: **when the game learns to show something new, teach `describe.ts` the words for it, and nobody has to send anything again.** The words themselves are never shown. What it knows by now: figure, height, age, skin, hair and its colour, a ponytail or long hair, what grows on a face and its colour (moustache, goatee, small beard, full beard), glasses and sports glasses, a tattoo in the neck or all around it, a compression sleeve and its colour, a cap or a headband, clothes of Padelcasa, traits, good and bad strokes, the hand, a backhand with two hands, and not liking the Australian formation. In `Known` those last ones are `body.facial`, `body.facialColor`, `body.glasses`, `body.tattoo`, `body.sleeve`, `outfit`, `twoHanded` and `formation`.
- **Whoever nothing was said about looks plain** (Jesse, 1 January): a white, right-handed man of about 30 with short blonde or dark hair, or a woman when the database says so. The same goes for everything that a description leaves out. `plainLook` in `src/players/plain.ts` works it out every time, and nothing of it is kept. This is only for people from the Padel app: the random players and the people of a career stay a mix.
- **A side can be wanted more or less**: "always", "strong" and plain (`insists`). Of two partners for the same side whoever wants it most gets it (`seated`).
- The other half is `padel/game.py` and `padel/pages/game.py` in the repository of that app. A change to the parcel has to be made on both sides, and the game has to keep reading the old one.

If friends ever get a list of their own, full last names may only go to Jesse: a switch in a web page protects nothing.

## Think about first

- **The people in the list.** They did not ask to be in a game. They are shown with a first name and a letter; make it easy to take somebody out.
- **Save files hold names.** A career with real opponents in it does too when it is saved to a file. Say so on the screen that saves.
- **Taking the list away.** "Remove my players" takes the list off the phone. People who are already in a career stay there, by first name and letter.
