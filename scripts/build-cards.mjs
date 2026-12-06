import { readFile, writeFile, mkdir } from 'node:fs/promises';

const LOGIN = 'kanushka';
const OUT = new URL('../cards/', import.meta.url);
const TOKEN = process.env.GITHUB_TOKEN;

const THEMES = {
  light: { fg: '#1f2328', inv: '#ffffff', faint: 'rgba(31,35,40,.16)' },
  dark: { fg: '#f0f6fc', inv: '#0d1117', faint: 'rgba(240,246,252,.18)' },
};

const FONT = "'Bricolage Grotesque', 'Segoe UI', system-ui, sans-serif";
const SINHALA = "'Noto Sans Sinhala', 'Iskoola Pota', sans-serif";
const NARROW = "font-variation-settings:'opsz' 96,'wdth' 80";

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const textWidth = (s, size, k = 0.56) => s.length * size * k;

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data;
}

async function loadData() {
  const data = await gql(
    `query($login: String!) {
      user(login: $login) {
        repositories(ownerAffiliations: OWNER, privacy: PUBLIC) { totalCount }
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks { contributionDays { contributionCount date } }
          }
        }
        cell: repository(name: "cell-architect") { stargazerCount primaryLanguage { name } }
        skills: repository(name: "skills") { stargazerCount primaryLanguage { name } }
      }
    }`,
    { login: LOGIN },
  );
  const u = data.user;
  const cal = u.contributionsCollection.contributionCalendar;
  const days = cal.weeks.flatMap((w) => w.contributionDays);
  return {
    repos: u.repositories.totalCount,
    total: cal.totalContributions,
    weeks: cal.weeks.map((w) => w.contributionDays.map((d) => d.contributionCount)),
    streak: streak(days),
    cell: u.cell,
    skills: u.skills,
  };
}

function streak(days) {
  let i = days.length - 1;
  if (days[i] && days[i].contributionCount === 0) i--;
  let n = 0;
  for (; i >= 0 && days[i].contributionCount > 0; i--) n++;
  return n;
}

async function fontCss(family, axes, text) {
  const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';
  const url = `https://fonts.googleapis.com/css2?family=${family}${axes}&text=${encodeURIComponent(text)}`;
  try {
    const css = await (await fetch(url, { headers: { 'User-Agent': ua } })).text();
    const blocks = css.match(/@font-face\s*{[^}]+}/g) || [];
    const out = [];
    for (const b of blocks) {
      const src = b.match(/url\(([^)]+)\)/)[1];
      const buf = Buffer.from(await (await fetch(src)).arrayBuffer());
      out.push(b.replace(/src:[^;]+;/, `src:url(data:font/woff2;base64,${buf.toString('base64')}) format('woff2');`));
    }
    return out.join('\n');
  } catch (e) {
    console.warn(`font ${family} not embedded: ${e.message}`);
    return '';
  }
}

function svg(w, h, body, { fonts, title }) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
<title>${esc(title)}</title>
<style>${fonts}
text{font-family:${FONT}}
</style>
${body}
</svg>
`;
}

const frame = (w, h, t, fill = 'none') =>
  `<rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="20" fill="${fill}" stroke="${t.fg}" stroke-width="2"/>`;

const pill = (x, y, label, t, { size = 14, disc = false, fill = 'none', color = t.fg } = {}) => {
  const h = size + 18;
  const pad = disc ? 36 : 16;
  const w = Math.round(textWidth(label, size, 0.58) + pad + 16);
  const r = h / 2;
  const discEl = disc
    ? `<circle cx="${x + 18}" cy="${y + r}" r="8" fill="none" stroke="${t.fg}" stroke-width="2"/><path d="M${x + 18} ${y + r - 8} a8 8 0 0 0 0 16z" fill="${t.fg}"/>`
    : '';
  return {
    w,
    el: `<rect x="${x + 1}" y="${y + 1}" width="${w - 2}" height="${h - 2}" rx="${r - 1}" fill="${fill}" stroke="${t.fg}" stroke-width="2"/>${discEl}<text x="${x + pad}" y="${y + r + size * 0.36}" font-size="${size}" font-weight="700" fill="${color}">${esc(label)}</text>`,
  };
};

const RIGHT_LID = '<ellipse cx="302" cy="254" rx="36" ry="16" fill="#db9461"/><path d="M270 252 Q302 268 334 252" fill="none" stroke="#141414" stroke-width="6" stroke-linecap="round"/>';

function hero(t, avatar) {
  const W = 830, H = 340;
  const p = pill(260, 272, 'kanushka.com', t, { disc: true });
  return svg(W, H, `
<defs>
  <pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="9" cy="9" r="1.3" fill="${t.faint}"/></pattern>
  <clipPath id="card"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20"/></clipPath>
  <clipPath id="face"><circle cx="134" cy="170" r="84"/></clipPath>
  <filter id="mono"><feColorMatrix type="saturate" values="0"/><feComponentTransfer><feFuncR type="linear" slope="1.35" intercept="-.12"/><feFuncG type="linear" slope="1.35" intercept="-.12"/><feFuncB type="linear" slope="1.35" intercept="-.12"/></feComponentTransfer></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#dots)" clip-path="url(#card)"/>
${frame(W, H, t)}
<circle cx="134" cy="170" r="84" fill="#ffffff"/>
<style>
@keyframes blink{0%,25%{opacity:0}25.1%,26.9%{opacity:1}27%,100%{opacity:0}}
@keyframes glint{0%,50%{transform:translate(110px,0)}62.5%,100%{transform:translate(420px,0)}}
.blink{opacity:0}
.blink{animation:blink 8s infinite}
.glint{transform:translate(110px,0);animation:glint 8s linear infinite}
@media (prefers-reduced-motion:reduce){.blink,.glint{animation:none}}
</style>
<g clip-path="url(#face)" filter="url(#mono)">
  <g>
    <image href="data:image/png;base64,${avatar}" x="50" y="86" width="168" height="168"/>
    <g transform="translate(50 86) scale(.336)">
      <g class="blink">
        <ellipse cx="192" cy="253" rx="34" ry="16" fill="#db9461"/>
        <path d="M162 251 Q192 267 222 251" fill="none" stroke="#141414" stroke-width="6" stroke-linecap="round"/>
      </g>
      <g class="blink">${RIGHT_LID}</g>
      <clipPath id="lenses"><rect x="150" y="238" width="76" height="52" rx="10"/><rect x="264" y="238" width="78" height="52" rx="10"/></clipPath>
      <g clip-path="url(#lenses)">
        <g class="glint"><polygon points="0,220 22,220 -18,310 -40,310" fill="#ffffff" opacity=".85"/><polygon points="30,220 38,220 -2,310 -10,310" fill="#ffffff" opacity=".6"/></g>
      </g>
    </g>
  </g>
</g>
<circle cx="134" cy="170" r="85" fill="none" stroke="${t.fg}" stroke-width="2"/>
<text x="256" y="128" font-size="78" font-weight="800" letter-spacing="-2.6" fill="${t.fg}" style="${NARROW}">Kanushka</text>
<text x="256" y="196" font-size="78" font-weight="800" letter-spacing="-2.6" fill="${t.fg}" style="${NARROW}">Gayan</text>
<text font-size="18" fill="${t.fg}"><tspan x="260" y="232">Software engineer. I learn by day, and build things</tspan><tspan x="260" y="256">that make life easier along the way.</tspan></text>
${p.el}
<text x="${260 + p.w + 14}" y="293" font-size="14" font-weight="600" fill="${t.fg}" opacity=".72">Software Engineer @ WSO2 · Sri Lanka</text>
`, { fonts: hero.fonts, title: 'Kanushka Gayan — Software engineer' });
}

function shades(t) {
  return t.inv === '#ffffff' ? { L: '#ffffff', D: t.fg } : { L: t.fg, D: t.inv };
}

function stageCard(t, { stage, title, titleExtra = '', sub, cta, aria }) {
  const W = 407, H = 230, S = 120;
  const p = pill(0, 0, cta, t, { size: 14 });
  const px = W - 24 - p.w;
  const q = pill(px, S + (H - S) / 2 - 16, cta, t, { size: 14 });
  return svg(W, H, `
<defs><clipPath id="c"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20"/></clipPath></defs>
<g clip-path="url(#c)">${stage(W, S)}</g>
<line x1="0" y1="${S}" x2="${W}" y2="${S}" stroke="${t.fg}" stroke-width="2"/>
${frame(W, H, t)}
<text x="24" y="${S + 46}" font-size="22" font-weight="800" letter-spacing="-.4" fill="${t.fg}">${esc(title)}${titleExtra}</text>
<text x="24" y="${S + 72}" font-size="14" fill="${t.fg}">${esc(sub)}</text>
${q.el}
`, { fonts: cards.fonts, title: aria });
}

function mirrorline(t) {
  const { L, D } = shades(t);
  return stageCard(t, {
    title: 'Mirrorline', sub: 'A black and white gravity game I made', cta: 'Play →',
    aria: 'Mirrorline — a black and white gravity game',
    stage: (W, S) => {
      const m = S / 2, r = 11;
      const x = (p) => (-0.04 * W + 1.08 * W * p).toFixed(1);
      const kf = [[0, 0], [40, 0], [50, 2 * r], [80, 2 * r], [90, 0], [100, 0]]
        .map(([p, dy]) => `${p}%{transform:translate(${x(p / 100)}px,${dy}px)}`).join('');
      return `
<style>@keyframes ride{${kf}}.rider{animation:ride 4s linear infinite}@media (prefers-reduced-motion:reduce){.rider{animation:none;transform:translate(${x(0.3)}px,0)}}</style>
<clipPath id="top"><rect width="${W}" height="${m}"/></clipPath>
<clipPath id="bot"><rect y="${m}" width="${W}" height="${m}"/></clipPath>
<rect width="${W}" height="${m}" fill="${L}"/>
<rect y="${m}" width="${W}" height="${m}" fill="${D}"/>
<g clip-path="url(#top)"><g class="rider"><circle cy="${m - r}" r="${r}" fill="${D}"/></g></g><g clip-path="url(#bot)"><g class="rider"><circle cy="${m - r}" r="${r}" fill="${L}"/></g></g>`;
    },
  });
}

const SATHIYA_DELAYS = [0, 1.75, 3.5, 0.75, 2.5, 4.25, 1.5, 3.25, 0.5, 2.25, 4, 1.25, 3, 0.25, 2, 3.75, 1, 2.75];

function sathiya(t) {
  return stageCard(t, {
    title: 'Sathiya', titleExtra: `<tspan dx="8" font-weight="700" style="font-family:${SINHALA}">සතිය</tspan>`,
    sub: 'Free timetables for Sri Lankan schools', cta: 'Visit →',
    aria: 'Sathiya — free timetables for Sri Lankan schools',
    stage: (W, S) => {
      const padX = 14, padY = 12, gap = 5, cols = 6, rows = 3;
      const cw = (W - 2 * padX - gap * (cols - 1)) / cols, ch = (S - 2 * padY - gap * (rows - 1)) / rows;
      const cells = SATHIYA_DELAYS.map((d, i) => {
        const cx = padX + (i % cols) * (cw + gap), cy = padY + Math.floor(i / cols) * (ch + gap);
        return `<rect class="cell" style="animation-delay:${d}s" x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" rx="4" fill="${t.fg}" fill-opacity="0" stroke="${t.fg}" stroke-width="2"/>`;
      }).join('');
      return `
<style>@keyframes fill{0%,8%{fill-opacity:0}9%,85%{fill-opacity:1}86%,100%{fill-opacity:0}}.cell{animation:fill 6s steps(1) infinite}@media (prefers-reduced-motion:reduce){.cell{animation:none}}</style>
${cells}`;
    },
  });
}

function repoCard(t, { name, lines, repo, solid, footer }) {
  const W = 407, H = 180;
  const c = solid ? t.inv : t.fg;
  const lang = footer ?? repo?.primaryLanguage?.name ?? '';
  const stars = repo?.stargazerCount ?? 0;
  return svg(W, H, `
${frame(W, H, t, solid ? t.fg : 'none')}
<text x="24" y="52" font-size="26" font-weight="800" letter-spacing="-.5" fill="${c}">${esc(name)}</text>
<text font-size="14" fill="${c}">${lines.map((l, i) => `<tspan x="24" y="${80 + i * 19}">${esc(l)}</tspan>`).join('')}</text>
<text x="24" y="${H - 24}" font-size="13" font-weight="600" fill="${c}">${esc(lang)}</text>
<text x="${W - 24}" y="${H - 24}" text-anchor="end" font-size="13" font-weight="600" fill="${c}">★ ${stars}</text>
`, { fonts: cards.fonts, title: `${name} — ${lines.join(' ')}` });
}

function activity(t, d) {
  const W = 830, H = 214;
  const weeks = d.weeks.slice(-53);
  const counts = weeks.flat().filter((n) => n > 0).sort((a, b) => a - b);
  const q = (p) => counts[Math.floor(p * (counts.length - 1))] ?? 1;
  const cut = [q(0.25), q(0.5), q(0.75)];
  const sizes = [2, 4, 6, 8, 11];
  const step = (W - 48) / 53;
  let dots = '';
  weeks.forEach((w, wi) => w.forEach((n, di) => {
    const lvl = n === 0 ? 0 : n <= cut[0] ? 1 : n <= cut[1] ? 2 : n <= cut[2] ? 3 : 4;
    const cx = (24 + step * wi + step / 2).toFixed(1), cy = (92 + di * step + step / 2).toFixed(1);
    dots += `<circle cx="${cx}" cy="${cy}" r="${sizes[lvl] / 2}" fill="${t.fg}"${lvl === 0 ? ' opacity=".25"' : ''}/>`;
  }));
  const k = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n));
  const stats = [[k(d.repos), 'repos'], [k(d.total), 'contributions'], [String(d.streak), 'day streak']];
  let sx = W - 24, st = '';
  for (const [v, l] of stats.reverse()) {
    const lw = textWidth(l, 13, 0.55);
    st += `<text x="${sx}" y="52" text-anchor="end" fill="${t.fg}"><tspan font-size="22" font-weight="800">${v}</tspan><tspan font-size="13" font-weight="600" dx="5">${l}</tspan></text>`;
    sx -= lw + textWidth(v, 22, 0.6) + 34;
  }
  return svg(W, H, `
${frame(W, H, t)}
<text x="24" y="52" font-size="26" font-weight="800" letter-spacing="-.5" fill="${t.fg}">A year in dots</text>
${st}
${dots}
`, { fonts: cards.fonts, title: `${d.total} contributions in the last year, ${d.repos} public repos, ${d.streak} day streak` });
}

const LINKS = [
  ['linkedin', 'LinkedIn'],
  ['website', 'kanushka.com'],
  ['email', 'Email'],
  ['x', 'X @KanushkaTwi'],
  ['instagram', 'Instagram'],
];

function contact(t, label) {
  const p = pill(1, 1, label, t, { size: 15 });
  return svg(p.w + 2, 35, p.el, { fonts: cards.fonts, title: label });
}

const cards = {};

async function main() {
  if (!TOKEN) throw new Error('GITHUB_TOKEN is required');
  const data = await loadData();
  const avatar = (await readFile(new URL('../assets/avatar.png', import.meta.url))).toString('base64');

  const allText = [
    'KanushkaGayan', 'Software engineer. I learn by day, and build things that make life easier along the way.',
    'kanushka.com Software Engineer @ WSO2 · Sri Lanka', 'Mirrorline A black and white gravity game I made Play →',
    'Sathiya Free timetables for Sri Lankan schools Visit →', 'cell-architect skills ★ 0123456789 k',
    'Draw cell-based architecture diagrams from a small text DSL', 'Practical, tested skills for Claude Code, Codex and other AI coding agents',
    data.cell?.primaryLanguage?.name ?? '', data.skills?.primaryLanguage?.name ?? '',
    'skills.kanushka.com →', 'A year in dots repos contributions day streak .', ...LINKS.map((l) => l[1]),
  ].join(' ');
  const glyphs = [...new Set(allText)].join('');
  const bricolage = await fontCss('Bricolage+Grotesque', ':opsz,wdth,wght@12..96,75..100,300..800', glyphs);
  const sinhala = await fontCss('Noto+Sans+Sinhala', ':wght@700', 'සතිය');
  cards.fonts = bricolage;
  hero.fonts = bricolage;
  const sathiyaFonts = bricolage + '\n' + sinhala;

  await mkdir(OUT, { recursive: true });
  const out = {};
  for (const [theme, t] of Object.entries(THEMES)) {
    out[`hero-${theme}`] = hero(t, avatar);
    out[`mirrorline-${theme}`] = mirrorline(t);
    cards.fonts = sathiyaFonts;
    out[`sathiya-${theme}`] = sathiya(t);
    cards.fonts = bricolage;
    out[`cell-architect-${theme}`] = repoCard(t, { name: 'cell-architect', lines: ['Draw cell-based architecture diagrams', 'from a small text DSL'], repo: data.cell });
    out[`skills-${theme}`] = repoCard(t, { name: 'skills', lines: ['Practical, tested skills for Claude Code,', 'Codex and other AI coding agents'], repo: data.skills, solid: true, footer: 'skills.kanushka.com →' });
    out[`activity-${theme}`] = activity(t, data);
    for (const [id, label] of LINKS) out[`link-${id}-${theme}`] = contact(t, label);
  }
  for (const [name, content] of Object.entries(out)) await writeFile(new URL(`${name}.svg`, OUT), content);
  console.log(`wrote ${Object.keys(out).length} cards · ${data.total} contributions · ${data.streak} day streak`);
}

main().catch((e) => { console.error(e); process.exit(1); });
