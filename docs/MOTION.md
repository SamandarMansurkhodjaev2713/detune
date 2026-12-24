# Motion

One physical idea: two plates and the distance between them. Every movement is that distance growing, shrinking or beating.

| What                      | Rule                                                                            | Numbers                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Beat of the moiré         | One line of the red grating passes per beat                                     | True rate up to 2 a second, folded by whole numbers above that                                             |
| Second voice after a turn | `1 - exp(-dt / tau)`                                                            | tau 90 ms                                                                                                  |
| Camera behind the scroll  | The same place, a little later                                                  | tau 85 ms; the first screen is tied to the scroll without delay                                            |
| Plates while scrolling    | The red one lags by the speed of the scroll                                     | up to 5 px of the window, tau 80 ms                                                                        |
| Keys of the page          | Down at once, up a little later; under a pointer the plates click into register | down in the same frame, up 140 ms, plates 260 ms                                                           |
| Words of a section        | Come and go by the clock when the camera has made room for them                 | sheet from behind the bottom row 460 ms in, 260 ms out; heading of the opened case 500 ms, from both sides |
| Socket names              | A line runs from each socket to its name                                        | 340 ms, 45 ms apart, after 93 % of the way                                                                 |
| Turning by hand           | Follows, then runs on and stops                                                 | tau 400 ms                                                                                                 |

**The scroll plays.** Going through the filter opens it and shuts it. In the envelope the note is printed as it is heard: a pen walks along the curve, ink behind it, an outline ahead, and the knob whose part goes by is pulled and underlined. In the sixteen steps it turns the row like a musical box, backwards too: the number of the step is stamped on the paper in front of its key, solid when it sounds, made of the two gratings when it rests. The red plate of the number lands a fifth of its width away and joins the black one, tau 70 ms. The end of the page brings the red knob to zero. No knob turns faster than a hand would. Knob, drawing and sound move together because it is the same knob a hand would turn. A hand on it ends this for the visit, and past the section it goes back to where it stood. The end of the page does it once.

**A long way at once.** After a throw, the End key or a link to the top, when the camera is more than a screen and a half behind the page, it does not fly past everything in between. The new picture is rolled over the old one, red first and black after it, in 0.46 s. The same two rolls carry one page into the next; there the top row and the sound row stay.

**Whose scroll it is.** The page never moves by itself. While zero happens and while the menu is open it is held where it stands, and the wheel turned in that time is not saved up. A key that moves the page frees it at once.

**Zero, 5 s.** From four cents down a turning hand, or the scroll, draws the rings out of the knob. The words on the bare paper leave first, in 0.1 s, and the rings wipe away everything they reach except the knob, so no line ever runs over a letter that has to be read. At zero they stand in the corners after 0.7 s and the knob in the middle of the window. Nothing moves until 1.6 s. Then the note beats four times, 0.6 s apart and weaker each time. The first beat bursts: red ink runs to the corners in under a second and the knob itself dissolves into rings. The others walk, 1.5 s from the middle to the corner. A wave is a swelling of the lines with a thin place behind it. The word takes a breath with each. Loudness, waves and breath are one function of time. The way back starts at 4.3 s and takes 0.75 s; the ring closes on the knob and leaves the instrument behind it, then the small words return. With reduced motion, on inner pages and without the model nothing travels: the red ink fades out and back.

**Flicker.** Nothing beats faster than three times a second: the moiré is folded to two, the intro starts at two, zero has 1.7. Counted on the recorded frames of zero, less than one part in a hundred of the window changes more often than three times a second, and that is the edge of the moving letters.

**Intro, 2.1 s, once per tab.** The instrument is on the page from the first paint as a line drawing, in HTML, exactly where the model will stand. A roller takes the lines with it and lays the black plate in 0.6 s. The red one slides over it, misses by 2 % of the window and beats about twice a second, slower each time, until it is seven cents away. The last frame is the page. A key, a touch or the wheel plays the rest nine times faster. In the same tab later: a nudge of 1.4 %, under half a second.

**Menu.** A critically damped spring carries the black sheet to one side and the red one to the other, 80 % of the window each; it can be turned back half way without a jump. The black half of every word comes out of the black sheet, the red half out of the red one. Each word is misprinted in its own way and corrects itself under the pointer. Closing is a third faster.

**Language, 0.78 s.** The red plate is printed in the new language while the black one is still in the old. For a moment there is only red. Then black joins it. A second press during this time is kept: the words finish and go back. Scroll, form, sound and the model stay as they were.

**Rest.** Fourteen seconds after the last action the drift stops, the picture is drawn once in full density and the frame loop ends.

**Reduced motion.** No intro, no drift, no travelling camera: each section fades to its own view, the case is already open, the language changes at once.
