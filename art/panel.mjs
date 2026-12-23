// Silkscreen of the front panel, 340 x 176 mm at 12 px per mm, drawn from the same coordinates as the model.
import { chromium } from '../../tools/node_modules/playwright/index.mjs';
import { readFileSync } from 'node:fs';
const { K, S } = JSON.parse(readFileSync(new URL('d1.json', import.meta.url)));
const f = (n) => readFileSync(new URL(`../../../source/fonts/pick/${n}.woff2`, import.meta.url)).toString('base64');
let t = '';
for (const q of K) {
  const big = q.r > 20, n = big ? 51 : 11, R = q.r + (big ? 3 : 2.2);
  for (let i = 0; i < n; i++) {
    const a = ((-225 + (270 * i) / (n - 1)) * Math.PI) / 180, L = big ? (i % 10 === 0 ? 4.6 : i % 5 === 0 ? 3.4 : 1.9) : 1.4;
    t += `<line x1="${q.x + R * Math.cos(a)}" y1="${q.y + R * Math.sin(a)}" x2="${q.x + (R + L) * Math.cos(a)}" y2="${q.y + (R + L) * Math.sin(a)}"/>`;
  }
}
const lab = K.map((q) => `<text x="${q.x}" y="${q.y + (q.r < 20 ? 17.5 : 48)}" text-anchor="middle" font-size="${q.r < 20 ? 3.1 : 5.4}" ${q.r > 20 ? 'font-weight="600"' : ''}>${q.n}</text>`).join('');
const nums = [0, 12, 25, 37, 50].map((v, i) => { const a = ((-225 + 67.5 * i) * Math.PI) / 180; return `<text x="${150 + 44 * Math.cos(a)}" y="${70 + 44 * Math.sin(a) + 1.4}" text-anchor="middle" font-size="4">${v}</text>`; }).join('');
const steps = S.map((s, i) => `<text x="${s.x}" y="${s.y - 10}" text-anchor="middle" font-size="2.8">${i + 1}</text>`).join('');
const html = `<style>@font-face{font-family:A;src:url(data:font/woff2;base64,${f('anybody')});font-weight:100 900;font-stretch:50% 150%}@font-face{font-family:Z;src:url(data:font/woff2;base64,${f('azeret')});font-weight:100 900}body{margin:0}</style>
<svg xmlns="http://www.w3.org/2000/svg" width="4096" height="2120" viewBox="0 0 340 176" font-family="Z" fill="#111"><rect width="340" height="176" fill="#e7e5df"/>
<g stroke="#111" stroke-width=".35">${t}</g><g stroke="#111" stroke-width=".5"><path d="M16 20H100M16 72H100M200 20H324M200 72H324M14 128H326"/></g>
<g font-size="4.2" font-weight="600"><text x="16" y="17.5">OSC A</text><text x="16" y="69.5" fill="#d9301a">OSC B</text><text x="202" y="17.5">FILTER</text><text x="202" y="69.5">ENVELOPE</text><text x="16" y="126">SEQUENCE</text></g>${lab}${nums}${steps}
<g font-family="A" font-weight="800" font-size="12" style="font-stretch:150%"><text x="131.2" y="15.4" fill="#ff3b1f">D-1</text><text x="130" y="15" style="mix-blend-mode:multiply">D-1</text></g></svg>`;
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 4096, height: 2120 } });
await p.setContent(html); await p.waitForTimeout(500);
await p.screenshot({ path: new URL('panel.png', import.meta.url).pathname });
await b.close();
