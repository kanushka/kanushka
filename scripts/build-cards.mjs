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
<image href="data:image/png;base64,${avatar}" x="50" y="86" width="168" height="168" clip-path="url(#face)" filter="url(#mono)"/>
<circle cx="134" cy="170" r="85" fill="none" stroke="${t.fg}" stroke-width="2"/>
<text x="256" y="128" font-size="78" font-weight="800" letter-spacing="-2.6" fill="${t.fg}" style="${NARROW}">Kanushka</text>
<text x="256" y="196" font-size="78" font-weight="800" letter-spacing="-2.6" fill="${t.fg}" style="${NARROW}">Gayan</text>
<text font-size="18" fill="${t.fg}"><tspan x="260" y="232">Software engineer. I learn by day, and build things</tspan><tspan x="260" y="256">that make life easier along the way.</tspan></text>
${p.el}
<text x="${260 + p.w + 14}" y="293" font-size="14" font-weight="600" fill="${t.fg}" opacity=".72">Software Engineer @ WSO2 · Sri Lanka</text>
`, { fonts: hero.fonts, title: 'Kanushka Gayan — Software engineer' });
}

function mirrorline(t) {
  const W = 407, H = 230, half = W / 2;
  const p = pill(24, 174, 'Play →', t);
  return svg(W, H, `
<defs><clipPath id="c"><rect x="1" y="1" width="${W - 2}" height="${H - 2}" rx="20"/></clipPath></defs>
<g clip-path="url(#c)">
  <rect x="${half}" y="0" width="${half}" height="${H}" fill="${t.fg}"/>
  <line x1="${half + half / 2}" y1="0" x2="${half + half / 2}" y2="${H}" stroke="${t.inv}" stroke-width="2" stroke-dasharray="6 6"/>
  <circle r="11" fill="${t.inv}"><animate attributeName="cy" values="40;150;40" dur="2.4s" repeatCount="indefinite" calcMode="spline" keySplines=".5 0 .5 1;.5 0 .5 1"/><animate attributeName="cx" values="${half + 34};${half + 70};${half + 34}" dur="2.4s" repeatCount="indefinite"/></circle>
  <circle r="11" fill="none" stroke="${t.inv}" stroke-width="2"><animate attributeName="cy" values="150;40;150" dur="2.4s" repeatCount="indefinite" calcMode="spline" keySplines=".5 0 .5 1;.5 0 .5 1"/><animate attributeName="cx" values="${W - 34};${W - 70};${W - 34}" dur="2.4s" repeatCount="indefinite"/></circle>
  <rect x="${half + 20}" y="${H - 28}" width="${half - 40}" height="6" rx="3" fill="${t.inv}"/>
</g>
${frame(W, H, t)}
<text x="24" y="56" font-size="30" font-weight="800" letter-spacing="-.6" fill="${t.fg}">Mirrorline</text>
<text font-size="14" fill="${t.fg}"><tspan x="24" y="84">A black and white</tspan><tspan x="24" y="102">gravity game I made</tspan></text>
${p.el}
`, { fonts: cards.fonts, title: 'Mirrorline — a black and white gravity game' });
}

function sathiya(t) {
  const W = 407, H = 230;
  const filled = new Set([0, 2, 3, 6, 7, 9, 11, 12, 14]);
  const cw = (W - 48 - 16) / 5;
  let grid = '';
  for (let i = 0; i < 15; i++) {
    const x = 24 + (i % 5) * (cw + 4), y = 116 + Math.floor(i / 5) * 18;
    grid += `<rect x="${x}" y="${y}" width="${cw}" height="14" rx="4" fill="${filled.has(i) ? t.fg : 'none'}" stroke="${t.fg}" stroke-width="1.5"/>`;
  }
  const p = pill(24, 174, 'Visit →', t);
  return svg(W, H, `
${frame(W, H, t)}
<text x="24" y="56" font-size="30" font-weight="800" letter-spacing="-.6" fill="${t.fg}">Sathiya</text>
<text x="24" y="84" font-size="14" fill="${t.fg}">Free timetables for Sri Lankan schools</text>
<text x="${W - 24}" y="62" text-anchor="end" font-size="40" font-weight="700" fill="${t.fg}" style="font-family:${SINHALA}">සතිය</text>
${grid}
${p.el}
`, { fonts: cards.fonts, title: 'Sathiya — free timetables for Sri Lankan schools' });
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

const NOW = [
  'Building integration & cloud tooling at WSO2',
  'Exploring AI agents and agent skills',
  'Ask me about developer experience, developer tools, and how I use AI day to day',
];
const STACK = ['Go', 'TypeScript', 'Python', 'JavaScript', 'React', 'Flutter', 'Laravel', 'Ballerina', 'Docker', 'Kubernetes', 'Git', 'Linux'];

function now(t) {
  const W = 830;
  let y = 62;
  const bullets = NOW.map((s) => {
    y += 28;
    return `<circle cx="32" cy="${y - 5}" r="4" fill="${t.fg}"/><text x="48" y="${y}" font-size="16" fill="${t.fg}">${esc(s)}</text>`;
  }).join('');
  let x = 24, py = y + 28, pills = '';
  for (const s of STACK) {
    const p = pill(x, py, s, t, { size: 13 });
    if (x + p.w > W - 24) { x = 24; py += 42; }
    const q = pill(x, py, s, t, { size: 13 });
    pills += q.el;
    x += q.w + 8;
  }
  const H = py + 31 + 24;
  return svg(W, H, `
${frame(W, H, t)}
<text x="24" y="52" font-size="26" font-weight="800" letter-spacing="-.5" fill="${t.fg}">Right now</text>
${bullets}
${pills}
`, { fonts: cards.fonts, title: `Right now: ${NOW.join('. ')}. Stack: ${STACK.join(', ')}` });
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
    'skills.kanushka.com →', 'Right now', ...NOW, ...STACK, 'A year in dots repos contributions day streak .', ...LINKS.map((l) => l[1]),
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
    out[`now-${theme}`] = now(t);
    out[`activity-${theme}`] = activity(t, data);
    for (const [id, label] of LINKS) out[`link-${id}-${theme}`] = contact(t, label);
  }
  for (const [name, content] of Object.entries(out)) await writeFile(new URL(`${name}.svg`, OUT), content);
  console.log(`wrote ${Object.keys(out).length} cards · ${data.total} contributions · ${data.streak} day streak`);
}

main().catch((e) => { console.error(e); process.exit(1); });
