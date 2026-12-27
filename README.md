# Kazeyama Online

A racing game for the browser. Two maps (Kazemachi city, Kazeyama mountain road), four cars, and private rooms for up to eight friends. Races start by day and slide into nightfall or a thunderstorm by the last lap.

![City circuit at nightfall](screenshots/nightfall.jpg)

## Run it

```
npm ci --omit=dev
npm start
```

Open http://localhost:3000. The game is already built in `public/`. Set `PORT` to change the port.

## Put it on Render

New > Blueprint > pick this repository. `render.yaml` holds the settings. By hand instead: Web Service, Node, build `npm ci --omit=dev`, start `npm start`, health check `/health`. Keep one instance: rooms live in the memory of the server.

## Play with friends

Choose Play online and make a room. Friends open the invite link from the Esc menu, or type the four-letter code. The host presses G for a race, T for a drift battle.

## Controls

W A S D or arrows drive, Space handbrake, C view, R reset and repair, L lights, F photo, H hide the display, Esc pause. Gamepad and touch work too.

## Change it

`npm install`, edit `src/`, then `npm run build` and commit `public/`. Car bodies are drawn in `src/assets/car/d/`, run `npm run cars` after changing one. The city plan is `src/city/plan.js`, day and weather are `src/game/daytime.js`, the server is `server.mjs`.

## Credits

Built on [KOMOREBI](https://github.com/Leonxlnx/komorebi) by Leonxlnx (MIT, see LICENSE): engine, forest, driving model and sound. Font: Barlow (OFL, `src/ui/fonts/OFL.txt`).
