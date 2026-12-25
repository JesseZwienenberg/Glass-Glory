# Decisions

One line each: what was chosen, and why.

- **Node runs the TypeScript directly** (type stripping, `erasableSyntaxOnly`): the headless tools need no extra build step, and the engine code is the same file in the browser, the worker and the calibration.
- **Fixed base path `/Glass-Glory/`**: that is the GitHub Pages address, and local preview uses the same one so path mistakes show up before a merge.
- **Three court styles as standalone pages in `styles/`**: same scripted point, players and decision layers in all three, so only the look differs. The rally there is a stand-in and shares nothing with `src/sim`. After the choice, step 2 takes over what it needs and the folder can go.
- **The game looks like Floodlight** (Jesse's choice out of three): night match on glowing blue with real reflections in the glass. The details are in `styles/README.md`.
