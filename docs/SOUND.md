# Sound

Nothing sounds until it is asked to: by the red knob, the sound row, a key, a patch or the sequencer. There are no recordings. The audio engine is created on the first press.

## Circuit

Two oscillators, a soft clipper, a four-pole low-pass filter (two 12 dB stages), an amplifier. One envelope opens the amplifier and moves the filter. A one-second room is mixed in at a fifth. The way out ends in a soft ceiling at 0.74 of full scale.

- **Detune** goes to the second oscillator's `detune` in cents. Moiré, text and sound read the same number.
- **No clicks.** The oscillators never stop, a note is only the envelope opening. The envelope is a chain of exponentials whose value is known at any moment, so a new note starts from where the last one was. Two poles at 95 Hz round its corners. A change of waveform happens in a 30 ms dip.
- **Even loudness.** Drive adds colour, not volume. Resonance is turned down by half of what it adds, and by more near the top, where the filter starts to whistle. Every patch carries a correction measured from its own riff.

## Zero

While a hand brings the red knob down the beat slows from one a second to none. At zero whatever was sounding is let go within a tenth of a second and for a second and a half there is nothing. Then both oscillators sound at the same pitch, four beats 0.6 s apart, and the filter opens and shuts with each. The envelope of this note is the curve that sends the waves through the lines on the page, so sound and picture cannot drift apart. Without sound switched on the same thing happens in silence.

## The thing itself

Keys of the page and of the panel land with a short plastic click, switches fall into the next position with a drier one. Both are heard only after the visitor has asked for sound, and stay well under the notes. The knobs that glide make no noise.

## Measured

`node scripts/sound.mjs` renders the engine offline. The click column compares the largest jump between two samples with what the waveform itself makes; below zero there is none.

|                             | Loudness, dB | Peak  | Click, dB |
| --------------------------- | ------------ | ----- | --------- |
| clerks                      | −18.5        | 0.485 | −6.3      |
| ruler                       | −18.5        | 0.620 | −39.2     |
| committee                   | −18.5        | 0.354 | −1.7      |
| opinion                     | −18.5        | 0.595 | −12.9     |
| elevator                    | −18.5        | 0.326 | −3.8      |
| engine                      | −18.5        | 0.624 | −6.6      |
| copier                      | −18.5        | 0.617 | −28.2     |
| argument                    | −18.5        | 0.486 | −12.0     |
| alarm                       | −18.5        | 0.451 | −9.1      |
| cellar                      | −18.5        | 0.352 | −6.0      |
| choir                       | −19.0        | 0.491 | −4.8      |
| lights                      | −18.4        | 0.328 | −6.5      |
| hold                        | −21.0        | 0.463 | −18.5     |
| hold, everything up         | −24.4        | 0.107 | −4.0      |
| hold, resonance on the note | −8.9         | 0.711 | −14.2     |
| sequence                    | −19.7        | 0.526 | −1.0      |
| zero, two voices as one     | −24.3        | 0.354 | −90.9     |

Beats at A 440: 1.78 and 5.11 a second for 7 and 20 cents, the arithmetic says 1.78 and 5.11. Filter slope 23.3 dB per octave. After the last note the level falls to −140 dB.
