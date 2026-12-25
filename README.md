# Glass & Glory

A strategic padel RPG for the phone. The full specification is in [docs/SPEC.md](docs/SPEC.md), the current state in [docs/PROGRESS.md](docs/PROGRESS.md).

Play or follow the build: https://jessezwienenberg.github.io/Glass-Glory/

## Run it

Needs Node 22.18 or newer.

```
npm install
npm run dev        # local server, also reachable from a phone on the same network
npm test           # unit tests
npm run check      # type check, tests and production build
```

## Deploy

Every merge into `main` runs `.github/workflows/pages.yml`: type check, tests, build, then GitHub Pages. For this to work, the repository setting Pages > Source must be "GitHub Actions".
