// Run from any directory with Node.js and tokscale v4 on PATH.
// Pass --render to rebuild the image from the reviewed usage.json.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const path = name => new URL('../' + name, import.meta.url);
const read = name => readFileSync(path(name));
const colors = {claude:'#d08a5a', codex:'#3d7bfa', cursor:'#9ea8f5', ollama:'#f4f4fa', grok:'#8f94a8', antigravity:'#5fc79a', opencode:'#f0c35a', kiro:'#7851db', pi:'#4ec9c2', muse:'#e46fa8', dsh:'#66cacc'};
const names = {claude:'Claude', codex:'Codex', opencode:'OpenCode', dsh:'DeepSeek (Ollama)'};
const sum = nums => nums.reduce((a,b)=>a+b,0);
function aggregate() {
  const report = JSON.parse(execSync('tokscale graph --offline --no-spinner', {encoding:'utf8', maxBuffer:256*1024*1024, stdio:['ignore','pipe','inherit']}));
  const agents = Object.create(null);
  for (const day of report.contributions) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day.date)) throw Error('Invalid report date');
    let total = 0;
    for (const {client,tokens} of day.clients) {
      if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(client)) throw Error('Unexpected client identifier');
      const counts = Object.values(tokens);
      if (!counts.every(n=>Number.isSafeInteger(n) && n>=0)) throw Error('Invalid token count');
      const count = sum(counts);
      total += count;
      if (!count) continue;
      agents[client] = (agents[client] || 0) + count;
    }
    if (total !== day.totals.tokens) throw Error('Client totals disagree with the daily report');
  }
  if (!Object.keys(agents).length) throw Error('No recorded usage');
  const now=new Date();
  const asOf=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  return {asOf, total:sum(Object.values(agents)), agents};
}

function chart({asOf, total, agents}, animated) {
  const entries = Object.entries(agents).sort((a,b) => b[1] - a[1]);
  if (!Number.isSafeInteger(total) || total <= 0 || total !== sum(Object.values(agents))) {
    throw Error('Invalid aggregate total');
  }
  const compact = new Intl.NumberFormat('en-US', {notation:'compact', maximumFractionDigits:2});
  const percent = new Intl.NumberFormat('en-US', {style:'percent', maximumFractionDigits:1});
  const font = (family, file) => `@font-face{font-family:${family};src:url(data:font/woff2;base64,${read('assets/fonts/'+file+'.woff2').toString('base64')});font-weight:400 800}`;
  const rows = Math.ceil(entries.length / 4);
  const height = 172 + rows * 24;
  let offset = 40;
  const bars = [];
  const legend = [];
  for (const [i, [id, count]] of entries.entries()) {
    const color = colors[id] || ['#f39dcc','#88d3ad','#aaa1fc'][i % 3];
    const share = count / total;
    const width = 880 * share;
    const x = 40 + (i % 4) * 220;
    const y = 163 + Math.floor(i / 4) * 24;
    bars.push(`<rect x="${offset}" y="119" width="${width}" height="7" fill="${color}"/>`);
    offset += width;
    legend.push(`<circle cx="${x+4}" cy="${y-5}" r="4" fill="${color}"/><text x="${x+16}" y="${y}" font-size="16">${names[id] || id}<tspan dx="6" fill="#b5b6cd">${percent.format(share)}</tspan></text>`);
  }
  const motion = animated ? `@media(prefers-reduced-motion:no-preference){
    .headline{animation:appear 1.15s ease-out}.bar{transform-origin:40px 0;animation:grow 1.4s ease-out}
    @keyframes appear{from{opacity:0;transform:translateY(7px)}}
    @keyframes grow{from{transform:scaleX(0)}}
  }` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="${height}" viewBox="0 0 960 ${height}" role="img" aria-labelledby="title">
<title id="title">My personal usage: ${compact.format(total)} tokens as of ${asOf}</title>
<style>${font('Syne','syne')}${font('Instrument','instrument-sans')}text{font-family:Instrument,sans-serif}${motion}</style>
<rect x=".5" y=".5" width="959" height="${height-1}" rx="18" fill="#101019" stroke="#343344"/>
<text x="920" y="42" text-anchor="end" fill="#9ea8f5" font-size="18">My personal usage · as of ${asOf}</text>
<text class="headline" x="37" y="91" fill="#d08a5a" style="font-family:Syne;font-size:72px;font-weight:650">${compact.format(total)}<tspan dx="12" style="font:25px Instrument,sans-serif" fill="#f4f4fa">tokens, all mine</tspan></text>
<g class="bar">${bars.join('')}</g><g fill="#f4f4fa">${legend.join('')}</g></svg>`;
}

const cached = process.argv.includes('--render');
const data = cached ? JSON.parse(read('usage.json')) : aggregate();
const animated = chart(data, true);
const still = chart(data, false);
if (!cached) writeFileSync(path('usage.json'), JSON.stringify(data,null,2)+'\n');
writeFileSync(path('assets/usage.svg'), animated);
writeFileSync(path('assets/usage-still.svg'), still);
