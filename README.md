# whiff ✨

A minimal yet elegant and hackable start page for your browser, designed on a whiff of inspiration from the leading romanian arch user.

## preview

![Preview](assets/preview.png)

[Live Preview](https://www.youtube.com/watch?v=d1YBv2mWll0)

## features

- Doesn't hurt your eyes (big plus).
- Not cluttered (wowowowowow).
- Uses the paradise theme (somewhat?).
- Customizable greeter.
- Search with Google, YouTube, GitHub or osu!.
- China club bangers if you click Mai.
- Weather for whatever location you specify in `js/page.js`. Click the temperature to switch between Celsius and Fahrenheit.

## setup

- Your name, bookmarks and search engines are in `index.html`.
- Put your city's latitude & longitude at the top of `js/page.js`.
- Done. No build step, it's just files.

Only if you change the background in `scene/`: `bun install && bun run build` makes `js/scene.js` again. `scene/figures.py` makes the two pictures she's drawn from.

## well, whats changed from whimsy?

- Design, glass and background are from [whimsy](https://github.com/asteriau/whimsy) (december 2026), without Next.js
- Mai stands in the background, drawn out of its own characters
- It uses Open-Meteo API so no keys are needed
- Google Sans Flex and JetBrains Mono, to match my desktop
- The background draws about 30 times a second, so it doesn't eat the gpu next to a game
- Music.

The old look is in the `old-whiff` branch.
