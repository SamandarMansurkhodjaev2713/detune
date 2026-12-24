import { PATCHES } from '../audio/patches';
import { draft } from './draft';
import { type Ctx, esc, foot, link, orderButton, panel, still, two } from './parts';

export const sound = (c: Ctx): string => {
  const t = c.t.sound;
  return `<main id="main" class="sheet" data-shot="patches">${draft('patches')}${panel(c)}<div class="col">
<h1>${two(t.title)}</h1><p class="lead">${t.body}</p>
<ol class="patches">${PATCHES.map((p) => {
    const [name = '', what = ''] = t.list[p.id] ?? [];
    return `<li><button type="button" data-patch="${p.id}" aria-pressed="false"><span class="pn">${two(name)}</span><span class="pd">${what}</span><span class="ps" data-play="${t.play}" data-stop="${t.stop}">${t.play}</span></button></li>`;
  }).join('')}</ol><p class="small">${t.note}</p></div>${foot(c)}</main>`;
};

export const specs = (c: Ctx): string => {
  const t = c.t.specs;
  return `<main id="main" class="sheet" data-shot="specs">${draft('specs')}<div class="col"><h1>${t.title}</h1><p class="lead">${t.body}</p>
<table><tbody>${t.rows.map(([a, b]) => `<tr><th scope="row">${a}</th><td>${b}</td></tr>`).join('')}</tbody></table>
<p class="lead price">${t.price}</p><p>${orderButton(c)}</p></div>${foot(c)}</main>`;
};

export const order = (c: Ctx): string => {
  const t = c.t.order;
  const radio = (name: string, value: string, label: string, note = ''): string =>
    `<label class="opt"><input type="radio" name="${name}" value="${value}"><span><b>${label}</b>${note ? `<small data-note="${value}">${note}</small>` : ''}</span></label>`;
  return `<main id="main" class="sheet order" data-shot="order">${draft('order')}<div class="col">${still(c, 'order', t.still)}
<h1>${two(t.title, 'span', '', 'data-own="title"')}</h1>
<form novalidate id="order"><fieldset><legend>${t.batch}</legend>${radio('batch', '1', t.one, t.oneNote)}${radio('batch', '2', t.two, t.twoNote)}<p class="gone" role="status"></p></fieldset>
<div class="b1"><fieldset><legend>${t.sides}</legend><div class="three">${(['walnut', 'ash', 'black'] as const).map((s) => radio('side', s, t.side[s])).join('')}</div></fieldset>
<div class="pair"><p><label for="qty">${t.qty}</label><select id="qty" name="qty"><option>1</option><option>2</option></select></p>
<p><label for="to">${t.to}</label><select id="to" name="to">${(['eu', 'uk', 'us', 'ot'] as const).map((r) => `<option value="${r}">${t.regions[r]}</option>`).join('')}</select></p></div>
<dl class="sum"><div><dt>${t.unit}</dt><dd data-s="unit"></dd></div><div><dt>${t.delivery}</dt><dd data-s="delivery"></dd></div><div><dt>${t.total}</dt><dd data-s="total"></dd></div><div class="now"><dt>${t.now}</dt><dd data-s="now"></dd></div></dl>
<p class="small" data-s="note"></p></div>
<p class="mail"><label for="mail">${t.email}</label><input id="mail" name="mail" type="email" autocomplete="email" inputmode="email" aria-describedby="mail-e mail-l"><span class="says"><span class="err" id="mail-e" role="alert"></span><small id="mail-l">${t.like}</small></span></p>
<p class="err pay-e" role="alert"></p>
<p class="demo">${t.demo}</p><button class="btn go big" type="submit">${two(t.pay(c.t.money(200)))}</button>
<details><summary>${t.controls}</summary><label class="opt"><input type="checkbox" class="x-dec"><span>${t.decline}</span></label><label class="opt"><input type="checkbox" class="x-sold"><span>${t.sellout}</span></label></details></form>
<div class="done" tabindex="-1" hidden><h2></h2><p></p><p class="acts"><button class="btn d-edit" type="button">${two(t.edit)}</button><button class="btn d-new" type="button">${two(t.fresh)}</button></p></div>
</div>${foot(c)}</main>`;
};

export const lost = (c: Ctx): string => {
  const t = c.t.lost;
  return `<main id="main" class="lost" data-shot="lost"><div class="grating" aria-hidden="true"></div><div class="card"><h1>${two(t.title)}</h1><p>${esc(t.body)}</p>
<p class="acts"><button class="btn hear" type="button" aria-pressed="false">${two(t.hear)}</button><a class="btn" href="${link(c, 'home')}">${two(t.back)}</a></p></div></main>`;
};
