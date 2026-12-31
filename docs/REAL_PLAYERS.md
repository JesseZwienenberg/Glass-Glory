# Real players, later

The game only has invented players now. This page says how real opponents can be added from the database of another app, through a small server. Nothing of that server exists yet.

**Never put real names, ratings or passwords in this repository**, also not in tests, examples and commit messages.

## What is ready

- `PlayerSource` (`src/players/source.ts`) stands between the game and its people. A source answers one question: who fits this place, and is not around already? It gives a `Listing`: id, name, rating, and perhaps a side and a club.
- `InventedPlayerSource` is the only source. It makes somebody up for every place.
- `peopleFor(career, source, hands)` (`src/players/people.ts`) turns a source into the `Newcomer` that the career asks for. It
  - makes style, side and attributes from the id and the rating, so a person always plays the same way;
  - never sends somebody who is already in the career;
  - invents somebody when the source has nobody who fits.
- `ByHand` is what you decide about somebody yourself: name, side, hand, `traits` (what they are known for) and `stats` (any of the 29, from 0 to 100, as the screens show them). What you leave out is drawn from the id and the rating. Stats that aren't set move a little so that the rating still says how good somebody is (`withStats` in `src/players/byHand.ts`); with all of them set somebody is exactly that. `retouch(career, id, hand)` changes somebody who already plays in a career.
- The career stores the complete player. It never needs the source again for somebody who is in it.

## What to build

### The server

A small program with its own login, between the other app's database and the game.

- **The secrets stay on the server**: the address and password of the database are in its environment, never in the game. Everything in the game can be read by anybody, because it is a public web page.
- **Read-only, twice**: a database user that may only read, and only a view with the five fields of a `Listing`. A mistake in the server can then not change or show anything else.
- **Its own login** for the few people who may see the list. The server checks it at every request, limits the number of attempts, and gives a session that ends by itself.
- It answers only to the address of the game (`Access-Control-Allow-Origin`), over HTTPS.
- One request is enough: `GET /players?from=5.5&to=7.5` gives a list of `Listing`s. The ids are made for the game, for example a keyed hash of the real one, so they cannot be used to look somebody up.
- It keeps no careers. Those stay on the phone.

### In the game

1. A screen to log in and fetch the list. Keep the list in the store under a key of its own, for example `people`, with a kind and a version in `src/app/migrate.ts`. Do not add it to the save file.
2. A `ListSource` that implements `PlayerSource` with that list. `find` answers at once from the phone, so a career goes on without a connection. The one in `tests/players.test.ts` shows how small it is.
3. Keep `find` predictable: the same place and the same people around give the same answer. Stay within about 0.3 of the asked rating, because the strength of the league is built from it.
4. Store the `Handbook` next to the list, and add a screen to edit it.
5. Pass the source to `peopleFor` in the screens. Nothing in `src/career` has to change.

## Think about first

- **The people in the list.** They did not ask to be in a game. Keep it to people who agree, or show a first name and an initial, and make it easy to take somebody out.
- **Save files hold names.** A career with real opponents in it does too when it is saved to a file. Say so on the screen that saves.
- **Taking the list away.** After logging out the list has to go from the phone. People who are already in a career stay there, so offer to rename them.
