# Performance

## What makes it light

- **The first picture is the page itself.** Styles are inside the HTML, and the instrument is there as two small photographs, one for each plate. The scene comes after them, in its own file, and never blocks a tap.
- **The boards come when somebody moves towards them.** They are half of the model and are seen only while the case is open. A file of the first picture that does not arrive in ten seconds leaves the pictures in its place, and everything can still be played.
- **One loop, and it sleeps.** Everything that moves is asked by one `requestAnimationFrame`. Fourteen seconds after the last action and in a hidden tab nothing is drawn at all.
- **Draw what has changed.** While only the printing plates or the rings of zero move, the finished picture under them is kept and the model is not drawn again. Shadows are drawn again only when a knob, a key or the case has moved.
- **The print is one texture.** Labels, lines and scales of the panel are a two-channel texture of 4096 × 2115, half of that on a phone. Contact shadows are baked into four small maps.
- **Density follows the machine.** The first two seconds in motion are measured in groups of twenty frames, and after that the scene is measured while it runs. If frames come late it is drawn with fewer pixels and gets them back at rest; the model, the light and the print stay as they are.
- **A machine that draws without a graphics card** is noticed within a few frames. It gets half the density and keeps real time, so things take as long as they should and only the frames between are missing.
- **The sheet first, the scene second.** From page to page the model waits until the new sheet has come over the old one.
- **No smooth-scroll library.** The page scrolls by itself. Only the camera arrives a little later.

## Sizes

| What                        | Size                                                      |
| --------------------------- | --------------------------------------------------------- |
| Script before the scene     | 37 KB gzip                                                |
| Scene with Three.js         | 154 KB gzip                                               |
| First screen, all of it     | 855 KB on a computer, 815 KB on a phone                   |
| Model                       | 343 KB at first, 312 KB with the boards, 93 628 triangles |
| Textures in memory, counted | about 59 MB on a computer, about 31 MB on a phone         |

## Smoothness, 24 December

A real Chrome window on an Apple silicon Mac whose screen runs at 120 Hz. Computer: 1440 × 900 at density 2. Phone: 390 × 844 at density 3 with the processor slowed down four times, which is a stand-in for a phone and not a phone. Milliseconds between two frames.

| Computer       | Half are under | 95 % are under | Longest | Long tasks |
| -------------- | -------------- | -------------- | ------- | ---------- |
| Intro          | 8.4            | 16.9           | 41.7    | 0          |
| At rest        | 8.4            | 16.7           | 18.3    | 0          |
| Menu opens     | 15.1           | 17.8           | 41.8    | 0          |
| Menu closes    | 15.3           | 17.3           | 24.7    | 0          |
| Language       | 8.4            | 17.4           | 25.0    | 0          |
| The whole page | 8.4            | 17.0           | 292.8   | 0          |

| Phone          | Half are under | 95 % are under | Longest | Long tasks |
| -------------- | -------------- | -------------- | ------- | ---------- |
| Intro          | 8.3            | 10.2           | 118.1   | 3          |
| At rest        | 8.3            | 9.8            | 10.3    | 0          |
| Menu opens     | 8.3            | 10.2           | 48.6    | 0          |
| Menu closes    | 8.3            | 16.6           | 26.2    | 0          |
| Language       | 8.4            | 17.0           | 241.0   | 0          |
| The whole page | 8.3            | 10.2           | 18.2    | 0          |

The moment of zero, 1440 × 900 at 60 Hz: half of the frames 16.7, 95 % 16.7, the longest 16.8. Before the picture under the rings was kept, half of the frames took 66.7 on the same machine, though it was busier then.

## Not measured

- A real phone and a computer with a weak graphics chip.
- Memory after an hour of playing.
