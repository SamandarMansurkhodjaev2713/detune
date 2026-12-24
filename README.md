# DETUNE

![The first screen: the word DETUNE printed twice over a moiré, the D-1 below it](docs/media/cover.jpg)

The page of the D-1, a desktop synthesiser that does not exist, and the synthesiser itself: every knob turns, every key presses, and the sound is made in the browser. English and Russian.

**[Open the site](https://samandarmansurkhodjaev2713.github.io/detune/)**

Everything on it is printed twice, in black and in red. The red knob sets how far apart the two prints are, and the same number sets how far apart the two oscillators sound.

![Frames of the page on a computer](docs/media/desktop.jpg)

![Frames of the page on a phone](docs/media/phone.jpg)

## Run it

```sh
npm install
npm run dev       # http://localhost:5102
npm run check     # types, linter, formatting, build, browser tests
```

Node 22 or newer. The tests need `npx playwright install chromium webkit`.

## How it is made

| Where                      | What                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------- |
| `src/content`, `src/pages` | Words in two languages and the HTML made from them at build time                               |
| `src/state`                | One instrument: fifteen knobs and sixteen steps. The model, the drawings and the sound read it |
| `src/audio`                | Two oscillators, filter, envelope, sequencer, the hum of the circuit, the sounds of the case   |
| `src/gl`                   | One scene for the whole site: the device, the paper with two gratings, the two printing plates |
| `src/motion`               | One frame loop that falls asleep, and the director that turns scroll and knobs into a frame    |
| `src/ui`                   | Intro, menu, change of language, knobs, order form                                             |
| `art`                      | Blender scripts of the model, the panel print, the keys and caps the page uses as buttons      |

No framework. Three.js draws the scene and comes after the first picture. Without WebGL the panel becomes ordinary sliders and the scenes become pictures; without scripts the text and the way to the order stay.

More in `docs`: [direction](docs/DIRECTION.md), [motion](docs/MOTION.md), [sound](docs/SOUND.md), [performance](docs/PERFORMANCE.md), [critique](docs/CRITIQUE.md).

## Honest notes

The instrument, its price and its batches are invented. The order form is a demo: it charges nothing and sends nothing. The pictures are computer models. Typefaces and libraries are listed in [CREDITS.md](CREDITS.md).
