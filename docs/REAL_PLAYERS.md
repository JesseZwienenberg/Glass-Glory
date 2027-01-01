# Real players, and the three groups

People come from three groups, and the settings on the front page switch each of them on or off (Jesse, 31 December):

| Group | Who | Where they are |
| --- | --- | --- |
| `pros` | The twenty best men and women of the world ranking of 28 December 2026 | `src/data/professionals.ts`. They are public figures, so they may be in the repository. Their faces are likenesses made from the library, some of them measured on photos, and only photos with a free licence are in the game (`docs/ARCHITECTURE.md`, "The forty professionals have a head of their own") |
| `own` | People Jesse knows, from the database of another app | Only on the phone, after logging in. **Nothing of that server exists yet** |
| `random` | 60 made-up people, six of every level | `src/players/crowd.ts` |

**Never put names, ratings or descriptions of people Jesse knows, or passwords, in this repository**, also not in tests, examples and commit messages. The page is public: whatever is in the build can be read by anybody.

## What is ready

- **`Known`** (`src/players/known.ts`) is somebody of a group: id, first and last name, rating, and everything that may be said about them by hand, all of it optional: `traits`, `stats` (0 to 100, as on the screens), `body` (face, height, headband and so on), side, left-handed, partner, club, a line for the match sheet, and `mates`: who they play with and how often, as `{ id, times }`, the most frequent ones first. Twelve are kept, and only ids from the own list. `level` is how good they really are when the rating says something else, and `strength` how good that turns out to be when `level` had to be corrected for it (only the professionals have it).
- **`personFrom(known)`** makes the player. What isn't said is drawn from the id and the level, so it is always the same. Who isn't described is balanced: stats differ about 6 to 8 points around their own average (about 18 for the people that a career makes up), they have at most one trait, and it adds less than half of what it does for somebody who was given it. What is said counts in full, and the rest moves so that all of it together fits the level. Such people are an even match for the regulars of the club at every level that was measured (0, 1, 3 and 6: 49 to 50 points in 100).
- **Names**: of the `own` group a career, a match and a file only ever hold the first name and one letter (`nameIn`). The full name is looked up by id when a screen draws it (`shownName`, `callThem` in `src/app/people.ts`), and only with "Full names" on. What is kept gets its title from `titleToKeep`, and `shownIn` fills in the full names again on a screen. Two people with the same first name and letter get their rating behind it where they are together, and in the list their club. That switch is there when the list holds full last names, so **the server decides**: it sends `last: "B."` to everybody but Jesse's own account. A switch in a web page protects nothing.
- **`Roster`** (`src/players/roster.ts`) is everybody of the groups that are on. It is a `PlayerSource`, so new people in a career come out of it, and it makes the pairs for friendlies: real partners together, the others with somebody else every day. Whoever is asked for by a career place has to be within 0.3 of it. Where a group has nobody, a career invents somebody and a friendly gets the regulars of the club. Random players only come when they are switched on. `matesOf(id)` says who somebody plays with most, for the suggestion in the friendly match menu (Jesse, 1 January: "when I select a player, it should suggest the teammate that he plays with most often"). One of the two saying so is enough.
- **The list** is read by `readPeople` (`src/players/list.ts`), which only lets through what the game knows, and is kept on the phone under `people`: `keepPeople(list)` stores what the server sent, `forgetPeople()` is for logging out. It is no save, so it never goes into a file. Ids have to start with `own-`. 100,000 people were tried in a browser: the game still starts in two seconds.
- A career stores the complete player and never needs the list again for somebody who is in it. `retouch(career, id, hand)` changes somebody who already plays in one.
- **The four pairs of the club and Milan** are nobody's group: they play at any level, which nobody from a group does.

## What to build

### The server

A small program with its own login, between the other app's database and the game.

- **The secrets stay on the server**: the address and password of the database are in its environment, never in the game. Everything in the game can be read by anybody, because it is a public web page.
- **Read-only, twice**: a database user that may only read, and only a view with the few fields that the game needs. A mistake in the server can then not change or show anything else.
- **Its own login** for the few people who may see the list. The server checks it at every request, limits the number of attempts, and gives a session that ends by itself.
- It answers only to the address of the game (`Access-Control-Allow-Origin`), over HTTPS.
- One request is enough: `GET /players?from=5.5&to=7.5` gives a list of `Known`s: `[{ "id": "own-…", "first": "…", "last": "…", "rating": 6.4, "woman": true }]`. The ids are made for the game: `own-` and a keyed hash of the real one, so they cannot be used to look somebody up.
- **Full last names only go to Jesse's account.** Anybody else gets the letter, made on the server with the rule of `letterOf`.
- **What Jesse says about people** (stats, traits, looks) is kept on the server too, by id, and comes with the list.
- It keeps no careers. Those stay on the phone.

### In the game

1. A screen to log in, which gives the answer of the server to `keepPeople`, and calls `forgetPeople` after logging out. The people in the settings, on the match sheet and in careers follow by themselves.
2. Perhaps a screen to describe somebody, that sends it to the server.
3. The line "Your list is not connected yet" in `Groups` (`src/ui/Settings.tsx`) becomes the way to that screen.

## Think about first

- **The people in the list.** They did not ask to be in a game. They are shown with a first name and a letter; make it easy to take somebody out.
- **Save files hold names.** A career with real opponents in it does too when it is saved to a file. Say so on the screen that saves.
- **Taking the list away.** After logging out the list has to go from the phone. People who are already in a career stay there, so offer to rename them.
