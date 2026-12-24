# Motion

One physical idea: two plates and the distance between them. Every movement is that distance growing, shrinking or beating.

| What                      | Rule                                                                            | Numbers                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Beat of the moiré         | One line of the red grating passes per beat                                     | True rate up to 2 a second, folded by whole numbers above that                                             |
| Second voice after a turn | `1 - exp(-dt / tau)`                                                            | tau 90 ms                                                                                                  |
| Camera behind the scroll  | The same place, a little later                                                  | tau 85 ms; the first screen is tied to the scroll without delay                                            |
| Plates while scrolling    | The red one lags by the speed of the scroll                                     | up to 12 px, tau 80 ms                                                                                     |
| Between two sections      | The plates pass each other once                                                 | 1.2 % of the window at the middle                                                                          |
| Keys of the page          | Down at once, up a little later; under a pointer the plates click into register | down in the same frame, up 140 ms, plates 260 ms                                                           |
| Words of a section        | Come and go by the clock when the camera has made room for them                 | sheet from behind the bottom row 460 ms in, 260 ms out; heading of the opened case 500 ms, from both sides |
| Socket names              | A line runs from each socket to its name                                        | 340 ms, 45 ms apart, after 93 % of the way                                                                 |
| Turning by hand           | Follows, then runs on and stops                                                 | tau 400 ms                                                                                                 |

**Zero, 5 s.** Below eight cents a turning hand draws the rings out of the knob. At zero they reach the corners in 0.7 s while the camera comes to stand above the knob and the rest of the instrument turns to paper. Nothing moves until 1.6 s. The red front takes 0.8 s to the farthest corner, slowing all the way. The wave through the lines, the swelling of the strokes and the loudness of the note are one function of time. The letters pass their place once and settle, 0.9 s. The way back starts at 4.3 s and takes 0.75 s. With reduced motion, on inner pages and without the model the red ink fades out and back instead.

**Intro, 2.1 s, once per tab.** The instrument is on the page from the first paint as a line drawing, in HTML, exactly where the model will stand. A roller takes the lines with it and lays the black plate in 0.6 s. The red one slides over it, misses by 2 % of the window and beats at 4.6 a second, slower each time, until it is seven cents away. The last frame is the page. A key, a touch or the wheel plays the rest nine times faster. In the same tab later: a nudge of 1.4 %, under half a second.

**Menu.** A critically damped spring carries the black sheet to one side and the red one to the other, 80 % of the window each; it can be turned back half way without a jump. The black half of every word comes out of the black sheet, the red half out of the red one. Each word is misprinted in its own way and corrects itself under the pointer. Closing is a third faster.

**Language, 0.78 s.** The red plate is printed in the new language while the black one is still in the old. For a moment there is only red. Then black joins it. Scroll, form, sound and the model stay as they were.

**Rest.** Fourteen seconds after the last action the drift stops, the picture is drawn once in full density and the frame loop ends.

**Reduced motion.** No intro, no drift, no travelling camera: each section fades to its own view, the case is already open, the language changes at once.
