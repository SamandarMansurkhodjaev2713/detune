import { draft } from './draft';
import { LETTERS } from './name';
import { type Ctx, esc, foot, orderButton, panel, still, two } from './parts';

const range = (id: string, label: string): string =>
  `<label class="fader" for="e-${id}"><span>${label}</span><output id="o-${id}"></output><input id="e-${id}" data-knob="${id}" type="range" min="0" max="100" step="1"></label>`;

/** On a phone only the first sentences stay: the picture and the keys need the room. */
const short = (text: string, keep: number): string => {
  const all = text.split(/(?<=\.) /);
  return `${all.slice(0, keep).join(' ')}<span class="wide-only"> ${all.slice(keep).join(' ')}</span>`;
};

/**
 * The first screen before the scene is there: the instrument photographed by scripts/poster.mjs, one picture
 * for each plate. They lie exactly where the model will be, so the change is not seen.
 */
const photo = (root: string): string =>
  `<div class="photo"><div>${['black', 'red']
    .map(
      (ink) =>
        `<picture><source media="(max-aspect-ratio: 4/5)" srcset="${root}stills/hero-tall-${ink}.webp"><img class="${ink}" src="${root}stills/hero-${ink}.webp" alt="" fetchpriority="${ink === 'black' ? 'high' : 'auto'}" decoding="async"></picture>`,
    )
    .join('')}</div></div>`;

/** The name in two inks, letter by letter: outlines, so it is there before any typeface and alike in every browser. */
const NAME = LETTERS.map(([wide, line]) => {
  const ink = (plate: string): string =>
    `<svg class="${plate}" viewBox="0 0 ${wide} 740"><path d="${line}"/></svg>`;
  return `<span class="two" style="width:${wide / 1000}em" aria-hidden="true">${ink('k')}${ink('r')}</span>`;
}).join('');

export function home(c: Ctx): string {
  const t = c.t;
  const k = t.play.knobs;
  return `<main id="main">
<section class="hero" data-shot="hero"><div class="stand">
<div class="grating" aria-hidden="true"></div>
${draft(undefined, photo(c.root))}
<h1 class="word" aria-label="Detune">${NAME}</h1>
<div class="under"><p class="lead" data-own="lead">${t.hero.lead}</p><p class="kind tall-only">${t.hero.kind}</p><p class="more" data-own="more">${t.hero.body}</p></div><p class="aim tall-only">${t.hero.hint}</p>
</div></section>

<section class="play" data-shot="play">
${panel(c)}
<div class="pin"><div class="card"><h2>${two(t.play.title)}</h2><p>${t.play.body}</p><p class="wide-only">${t.play.keys} ${t.play.drag} ${t.play.wheel}</p></div>${still(c, 'play', t.play.still)}</div>
</section>

<section class="filter" data-shot="filter"><div class="pin"><div class="side">
<h2 class="cut" data-t="${t.filter.title}"><span>${t.filter.title}</span></h2>
<p>${short(t.filter.body, 1)}</p>
<svg class="bars" viewBox="0 0 480 200" preserveAspectRatio="none" role="img" aria-label="${t.filter.axis}"></svg>
<div class="faders">${range('cutoff', k.cutoff)}${range('resonance', k.resonance)}</div></div></div>
</section>

<section class="envelope" data-shot="envelope"><div class="pin">
<div class="say"><h2>${two(t.envelope.title)}</h2><p>${t.envelope.body}</p></div>
<div class="shape" aria-hidden="true"><svg viewBox="0 0 1000 1000" preserveAspectRatio="none"><path class="sg"/></svg><svg class="ink" viewBox="0 0 1000 1000" preserveAspectRatio="none"><path class="sb"/><path class="sa"/><path class="sl"/></svg><i class="needle"><b></b></i></div>
<div class="base"><div class="faders four">${(['attack', 'decay', 'sustain', 'release'] as const).map((id) => range(id, k[id])).join('')}</div></div></div>
</section>

<section class="sequence" data-shot="sequence"><div class="pin"><div class="band"><div class="row"><h2>${two(t.sequence.title)}</h2><p>${short(t.sequence.body, 2)}</p>
<button class="btn run2" type="button" aria-pressed="false" data-run="${t.desk.run}" data-stop="${t.desk.stop}">${two(t.desk.run)}</button></div>
<div class="grid" role="group" aria-label="${t.play.steps}">${Array.from({ length: 16 }, (_, i) => `<button type="button" data-step="${i}" aria-pressed="false" aria-label="${t.play.step(i + 1)}">${i + 1}</button>`).join('')}</div></div></div>
</section>

<section class="apart" data-shot="apart"><div class="pin">
<div class="say"><h2>${two(t.apart.title)}</h2><p>${t.apart.body}</p></div>
<div class="traces"><p class="tr sum"><span>${t.apart.sum}</span><svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true"><path/></svg></p>
<p class="tr va"><span>${t.apart.a}</span><svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true"><path/></svg></p>
<p class="tr vb"><span>${t.apart.b}</span><svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true"><path/></svg></p>
<p class="src" data-live="${esc(t.apart.live)}" data-model="${esc(t.apart.model)}">${t.apart.model}</p></div>
${still(c, 'apart', t.apart.still)}</div>
</section>

<section class="back" data-shot="back"><div class="pin"><ul class="wires">${t.back.list.map((x, i) => `<li style="--i:${i}"><span>${x}</span></li>`).join('')}</ul>
<div class="band"><div class="row"><h2>${two(t.back.title)}</h2><p>${t.back.body}</p></div></div>${still(c, 'back', t.back.still)}</div>
</section>

<section class="zero" data-shot="zero"><div class="pin"><div class="card"><h2>${two(t.zero.title)}</h2>
<div class="z-say"><p class="z-done" role="status"></p><p class="z-ask">${t.zero.body}</p></div>
<p class="acts"><button class="btn to0" type="button">${two(t.zero.to0)}</button><button class="btn to7" type="button">${two(t.zero.to7)}</button></p>
<p class="z-batch" data-own="batch">${t.zero.batch}</p><p class="acts">${orderButton(c)}</p></div></div>
</section>
${foot(c)}</main>`;
}
