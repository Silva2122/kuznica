// Собирает статический сайт в dist/ из content/projects/<slug>/.
// У проекта: meta.json, prompt.md (несколько промтов — через заголовки «## »), картинки.
// Архив исходников и демо пересобираются, только если их ещё нет; --zip и --demo — пересобрать принудительно.
// --base=/kuznica/ --out=dist-pages — сборка для GitHub Pages, где сайт живёт в подпапке.
import { execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const cache = join(root, '.cache')
const args = new Set(process.argv.slice(2))
const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d
const BASE = opt('base', '/')
const dist = join(root, opt('out', 'dist'))
const SITE = 'Кузница'

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// Промт — простой markdown: «### » — раздел, «- » и «1. » — списки, ``` — код, `код` и **жирный** внутри строк.
const inline = (t) => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
const paras = (s) => s.trim().split(/(^```[\s\S]*?^```)/m).map((part) => {
  if (part.startsWith('```')) return `<pre><code>${esc(part.replace(/^```\w*\n?/, '').replace(/\n?```$/, ''))}</code></pre>`
  return part.trim().split(/\n\s*\n/).filter(Boolean).map((b) => {
    b = b.trim()
    if (b.startsWith('### ')) return `<h4>${inline(b.slice(4))}</h4>`
    // Абзац с подписью и списком под ней («Требования:\n- …») — подпись отдельно, список отдельно
    const lines = b.split('\n')
    const at = lines.findIndex((l) => /^(- |\d+\. )/.test(l))
    if (at < 0) return `<p>${lines.map(inline).join('<br>')}</p>`
    const head = at > 0 ? `<p>${lines.slice(0, at).map(inline).join('<br>')}</p>` : ''
    const ol = /^\d+\. /.test(lines[at])
    const items = []
    for (const l of lines.slice(at)) {
      if (/^(- |\d+\. )/.test(l)) items.push(l.replace(/^(- |\d+\. )/, ''))
      else items[items.length - 1] += ' ' + l.trim()
    }
    // Короткие пункты (палитра, коллекции) — в две колонки, длинные — в одну
    const cls = !ol && items.every((i) => i.length < 60) ? ' class="cols2"' : ''
    return head + `<${ol ? 'ol' : 'ul'}${cls}>${items.map((i) => `<li>${inline(i)}</li>`).join('')}</${ol ? 'ol' : 'ul'}>`
  }).join('')
}).join('')
const mb = (n) => (n / 1048576).toLocaleString('ru-RU', { maximumFractionDigits: n < 10485760 ? 1 : 0 }) + ' МБ'
const ruDate = (d) => new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', '')

function readPrompts(file) {
  const text = readFileSync(file, 'utf8').trim()
  if (!/^## /m.test(text)) return [{ title: 'Промт', tool: 'Claude Code', body: text }]
  // «## Название | Где запускать»
  return text.split(/^## /m).filter((s) => s.trim()).map((s) => {
    const [head, ...rest] = s.split('\n')
    const [title, tool = 'Claude Code'] = head.split('|').map((x) => x.trim())
    return { title, tool, body: rest.join('\n').trim() }
  })
}

function buildZip(slug, src) {
  const out = join(cache, 'zip', `${slug}.zip`)
  if (existsSync(out) && !args.has('--zip')) return out
  mkdirSync(join(cache, 'zip'), { recursive: true })
  execSync(`python3 -I ${JSON.stringify(join(root, 'scripts/zip.py'))} ${JSON.stringify(src.dir)} ${JSON.stringify(out)} ${slug} ${src.exclude.map((e) => JSON.stringify(e)).join(' ')}`, { stdio: 'inherit' })
  return out
}

function buildDemo(slug, demo) {
  // Статический сайт без сборки — берём папку как есть (пути в нём относительные)
  if (demo.dir) return demo.dir
  const base = `${BASE}demo/${slug}/`
  const out = join(cache, 'demo', BASE === '/' ? slug : `${slug}@${BASE.replace(/\//g, '')}`)
  if (!existsSync(out) || args.has('--demo')) {
    execSync(demo.cmd.replace('{base}', base).replace('{out}', out), { cwd: demo.cwd, stdio: 'inherit' })
    // Пути из кода вида '/models/...' Vite не трогает — переводим их в подпапку демо.
    const walk = (d) => readdirSync(d).forEach((f) => {
      const p = join(d, f)
      if (statSync(p).isDirectory()) return walk(p)
      if (!/\.(js|css|html)$/.test(f)) return
      let t = readFileSync(p, 'utf8')
      for (const r of demo.rewrite || []) t = t.replace(new RegExp(`(['"\`(])${r.replace(/[/]/g, '\\/')}`, 'g'), `$1${base}${r.slice(1)}`)
      writeFileSync(p, t)
    })
    walk(out)
  }
  return out
}

const words = (s) => s.split(/\s+/).filter(Boolean).length
const plural = (n, one, few, many) => {
  const d = n % 10, h = n % 100
  return `${n.toLocaleString('ru-RU')} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`
}
const wordsLabel = (n) => plural(n, 'слово', 'слова', 'слов')
const num = (i) => String(i + 1).padStart(2, '0')

const page = (title, body, desc = '', cls = '') => `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="icon" href="/logo.svg">
<link rel="preload" href="/fonts/forum-cyrillic-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css">
</head>
<body class="${cls}">
<div class="glow" aria-hidden="true"></div>
<header class="top">
  <div class="top-in">
    <a class="brand" href="/"><picture><source srcset="/logo-dark.svg" media="(prefers-color-scheme: dark)"><img src="/logo.svg" alt=""></picture>${SITE}</a>
    <nav><a href="/#projects">Проекты</a><a href="/m/">Материалы</a><a href="/#how">Как это работает</a></nav>
  </div>
</header>
${body}
<footer class="foot">
  <div class="foot-in">
    <div class="foot-mark">${SITE}</div>
    <p>Промты и исходники проектов, сделанных с Claude.<br>Бери, повторяй, переделывай под себя.</p>
    <span>Всё бесплатно · ${new Date().getFullYear()}</span>
  </div>
</footer>
<script src="/desktop-check.js"></script>
<script src="/app.js"></script>
</body>
</html>
`

rmSync(dist, { recursive: true, force: true })
cpSync(join(root, 'static'), dist, { recursive: true })

const projects = readdirSync(join(root, 'content/projects')).map((slug) => {
  const dir = join(root, 'content/projects', slug)
  return { slug, dir, ...JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')), prompts: readPrompts(join(dir, 'prompt.md')) }
}).sort((a, b) => b.date.localeCompare(a.date))

for (const [i, p] of projects.entries()) {
  const out = join(dist, 'p', p.slug)
  mkdirSync(out, { recursive: true })
  for (const f of readdirSync(p.dir)) if (!/^(meta\.json|prompt\.md)$/.test(f)) cpSync(join(p.dir, f), join(out, f))

  p.n = projects.length - i
  if (p.source) {
    const z = buildZip(p.slug, p.source)
    cpSync(z, join(out, `${p.slug}.zip`))
    p.zipSize = mb(statSync(z).size)
  }
  if (p.demo) {
    // Само демо — app.html; index.html — заглушка, которая пускает дальше только компьютеры.
    const d = join(dist, 'demo', p.slug)
    cpSync(buildDemo(p.slug, p.demo), d, { recursive: true })
    const app = readFileSync(join(d, 'index.html'), 'utf8')
    writeFileSync(join(d, 'app.html'), app.replace('<head>', `<head>\n<script src="${BASE}desktop-check.js"></script>\n<script>if (!isDesktop()) location.replace('./' + location.search)</script>`))
    writeFileSync(join(d, 'index.html'), readFileSync(join(root, 'scripts/gate.html'), 'utf8')
      .replaceAll('{{title}}', esc(p.title)).replaceAll('{{slug}}', p.slug).replaceAll('{{poster}}', `/p/${p.slug}/${p.poster}`))
  }

  const zip = p.source ? `<a class="btn primary" href="/p/${p.slug}/${p.slug}.zip" download><span class="btn-t">Скачать исходники</span><span class="btn-s">zip · ${p.zipSize}</span></a>` : ''
  const demo = p.demo ? `<a class="btn ghost demo-btn" href="/demo/${p.slug}/" target="_blank" rel="noopener"><span class="btn-t">Открыть демо</span><span class="btn-s">↗</span></a>` : ''
  const media = p.video
    ? `<video src="${esc(p.video)}" poster="${esc(p.poster)}" autoplay muted loop playsinline></video>`
    : `<img src="${esc(p.poster)}" alt="${esc(p.title)}">`
  const total = p.prompts.reduce((s, pr) => s + words(pr.body), 0)
  const prompts = p.prompts.map((pr, j) => `
    <div class="prompt">
      <div class="prompt-head">
        <span class="prompt-n">${p.prompts.length > 1 ? num(j) + ' · ' : ''}${esc(pr.title)}</span>
        <span class="prompt-tool">${esc(pr.tool)}</span>
        <span class="prompt-meta">${wordsLabel(words(pr.body))}</span>
        <button class="copy" type="button">Скопировать</button>
      </div>
      <div class="prompt-body${words(pr.body) > 350 ? ' long' : ''}">${paras(pr.body)}</div>
      ${words(pr.body) > 350 ? '<button class="expand" type="button">Показать целиком</button>' : ''}
      <textarea hidden>${esc(pr.body)}</textarea>
    </div>`).join('')
  const shots = (p.shots || []).map((s) => `<figure><img src="${esc(s)}" alt="" loading="lazy"></figure>`).join('')

  writeFileSync(join(out, 'index.html'), page(`${p.title} — ${SITE}`, `
<section class="cover">
  <div class="cover-media">${media}</div>
  <div class="cover-text">
    <div class="eyebrow">Проект № ${num(p.n - 1)} · ${ruDate(p.date)}</div>
    <h1 class="t-d1">${esc(p.title)}</h1>
    <p class="cover-lead">${esc(p.subtitle)}</p>
    <div class="actions">${zip}${demo}</div>
  </div>
</section>
<main class="wrap project">
  <section class="cols">
    <div>
      <div class="label">${p.prompts.length > 1 ? 'Промты' : 'Промт'}</div>
      <h2 class="t-d2">${p.prompts.length > 1 ? `${p.prompts.length} шага до проекта` : `Вставь это в ${esc(p.prompts[0].tool)}`}</h2>
      <p class="hint">${p.prompts.length > 1
        ? p.prompts.map((pr, j) => `${j ? 'потом' : 'Сначала'} ${esc(pr.title.toLowerCase())} — в ${esc(pr.tool)}`).join(', ') + '.'
        : `В пустой папке. ${wordsLabel(total)} — и проект соберётся с нуля.`}</p>
      ${prompts}
    </div>
    <aside class="facts">
      <dl>
        <dt>Что это</dt><dd>${esc(p.about)}</dd>
        ${p.stack ? `<dt>На чём</dt><dd>${esc(p.stack)}</dd>` : ''}
        ${p.zipSize ? `<dt>Исходники</dt><dd>Весь проект одним архивом, ${p.zipSize}</dd>` : ''}
      </dl>
    </aside>
  </section>
  ${shots ? `<section class="shots"><div class="label">Кадры</div>${shots}</section>` : ''}
</main>`, p.subtitle, 'is-project'))
}

const excerpt = (p) => {
  // Первый обычный абзац, без заголовков и списков
  const t = p.prompts[0].body.split(/\n\s*\n/).find((b) => !/^(### |- )/.test(b.trim())).replace(/[`*]/g, '').replace(/\s+/g, ' ').trim()
  return t.length > 190 ? t.slice(0, t.lastIndexOf(' ', 190)) + '…' : t
}
const tags = (p) => (p.tags || []).map((t) => `<span>${esc(t)}</span>`).join('')
const feature = (first, k) => `
  <a class="feature${k % 2 ? ' flip' : ''}" href="/p/${first.slug}/">
    <div class="feature-media"><img src="/p/${first.slug}/${esc(first.poster)}" alt=""></div>
    <div class="feature-text">
      <div class="eyebrow">№ ${num(first.n - 1)} · ${k ? ruDate(first.date) : 'Новое'}</div>
      <h3 class="t-d2">${esc(first.title)}</h3>
      <p class="feature-sub">${esc(first.subtitle)}</p>
      <blockquote>«${esc(excerpt(first))}»</blockquote>
      <div class="feature-foot"><div class="tags">${tags(first)}</div><span class="more">Смотреть проект →</span></div>
    </div>
  </a>`
const cards = [].map((p) => `
  <a class="card" href="/p/${p.slug}/">
    <div class="thumb"><img src="/p/${p.slug}/${esc(p.poster)}" alt="" loading="lazy"></div>
    <div class="card-text">
      <div class="eyebrow">№ ${num(p.n - 1)} · ${ruDate(p.date)}</div>
      <h3 class="t-d3">${esc(p.title)}</h3>
      <p>${esc(p.subtitle)}</p>
      <div class="tags">${tags(p)}</div>
    </div>
  </a>`).join('')

writeFileSync(join(dist, 'index.html'), page(`${SITE} — промты и исходники`, `
<main class="wrap">
  <section class="hero">
    <div class="eyebrow"><i></i>Открытая мастерская</div>
    <h1 class="t-d1">Промты, из которых <br><em>получаются проекты</em></h1>
    <p class="lead">Готовые работы, сделанные с Claude. У каждой — промт, живое демо и исходники одним архивом. Бесплатно и без регистрации.</p>
  </section>
  <section id="how" class="how">
    <div><b>01</b><h4 class="t-d3">Копируешь промт</h4><p>Ровно тот текст, с которого начался проект.</p></div>
    <div><b>02</b><h4 class="t-d3">Смотришь демо</h4><p>Живая версия прямо в браузере, без установки.</p></div>
    <div><b>03</b><h4 class="t-d3">Скачиваешь исходники</h4><p>Весь код и ассеты — разбирай и меняй под себя.</p></div>
  </section>
  <section id="projects" class="projects">
    <div class="section-head"><h2 class="t-d2">Проекты</h2><span>${projects.length}</span></div>
    <div class="features">${projects.map(feature).join('')}</div>
  </section>
</main>`, 'Промты и исходники проектов, сделанных с Claude', 'is-home'))

// Материалы — подборки полезных сервисов: content/materials/<slug>/meta.json (title, subtitle, date, poster, items[{name,url,tag,shot,about}])
const host = (u) => new URL(u).hostname.replace(/^www\./, '')
const sets = readdirSync(join(root, 'content/materials')).map((slug) => {
  const dir = join(root, 'content/materials', slug)
  return { slug, dir, ...JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')) }
}).sort((a, b) => b.date.localeCompare(a.date))

for (const s of sets) {
  const out = join(dist, 'm', s.slug)
  mkdirSync(out, { recursive: true })
  for (const f of readdirSync(s.dir)) if (f !== 'meta.json') cpSync(join(s.dir, f), join(out, f))
  const items = s.items.map((it, j) => `
    <a class="tool" href="${esc(it.url)}" target="_blank" rel="noopener">
      <div class="tool-shot"><img src="${esc(it.shot)}" alt="${esc(it.name)}" loading="${j < 2 ? 'eager' : 'lazy'}"></div>
      <div class="tool-text">
        <div class="tool-head"><span class="tool-n">${num(j)}</span><span class="tool-tag">${esc(it.tag)}</span></div>
        <h3 class="t-d3">${esc(it.name)}</h3>
        <p>${esc(it.about)}</p>
        <span class="tool-link">${esc(host(it.url))} ↗</span>
      </div>
    </a>`).join('')
  writeFileSync(join(out, 'index.html'), page(`${s.title} — ${SITE}`, `
<main class="wrap">
  <section class="hero hero-m">
    <div class="eyebrow"><i></i><a href="/m/">Материалы</a> · ${ruDate(s.date)} · ${plural(s.items.length, 'сервис', 'сервиса', 'сервисов')}</div>
    <h1 class="t-d1">${esc(s.title)}</h1>
    <p class="lead">${esc(s.subtitle)}</p>
  </section>
  <section class="tools">${items}</section>
</main>`, s.subtitle, 'is-home'))
}

const setCards = sets.map((s, k) => `
  <a class="feature${k % 2 ? ' flip' : ''}" href="/m/${s.slug}/">
    <div class="feature-media"><img src="/m/${s.slug}/${esc(s.poster)}" alt=""></div>
    <div class="feature-text">
      <div class="eyebrow">${ruDate(s.date)} · ${plural(s.items.length, 'сервис', 'сервиса', 'сервисов')}</div>
      <h3 class="t-d2">${esc(s.title)}</h3>
      <p class="feature-sub">${esc(s.subtitle)}</p>
      <div class="feature-foot"><div class="tags">${s.items.map((it) => `<span>${esc(it.tag)}</span>`).join('')}</div><span class="more">Смотреть подборку →</span></div>
    </div>
  </a>`).join('')
mkdirSync(join(dist, 'm'), { recursive: true })
writeFileSync(join(dist, 'm', 'index.html'), page(`Материалы — ${SITE}`, `
<main class="wrap">
  <section class="hero hero-m">
    <div class="eyebrow"><i></i>Материалы</div>
    <h1 class="t-d1">Полезное <br><em>из роликов</em></h1>
    <p class="lead">Сервисы и ссылки, о которых я рассказываю в рилсах, — собраны в одном месте с коротким описанием.</p>
  </section>
  <section class="projects"><div class="features">${setCards}</div></section>
</main>`, 'Сервисы и ссылки из роликов', 'is-home'))

// Корневые ссылки сайта (/style.css, /p/…, url(/fonts/…)) переводим в подпапку BASE. Само демо уже собрано с нужным base.
if (BASE !== '/') {
  const fix = (f) => writeFileSync(f, readFileSync(f, 'utf8').replace(/((?:href|src|srcset)="|url\()\/(?!\/)/g, `$1${BASE}`))
  const walk = (d) => readdirSync(d).forEach((f) => {
    const p = join(d, f)
    if (statSync(p).isDirectory()) return f === 'demo' ? readdirSync(p).forEach((s) => fix(join(p, s, 'index.html'))) : walk(p)
    if (/\.(html|css)$/.test(f)) fix(p)
  })
  walk(dist)
  writeFileSync(join(dist, '.nojekyll'), '')
}

console.log(`Готово: ${projects.length} проект(ов) → ${dist.replace(root + '/', '')}/ (base ${BASE})`)
