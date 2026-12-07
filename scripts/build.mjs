// Собирает статический сайт в dist/ из content/projects/<slug>/.
// У проекта: meta.json, prompt.md (несколько промтов — через заголовки «## »), картинки.
// Архив исходников и демо пересобираются, только если их ещё нет; --zip и --demo — пересобрать принудительно.
import { execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const dist = join(root, 'dist')
const cache = join(root, '.cache')
const args = new Set(process.argv.slice(2))
const SITE = 'Кузница'

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const paras = (s) => s.trim().split(/\n\s*\n/).map((p) => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('')
const mb = (n) => (n / 1048576).toLocaleString('ru-RU', { maximumFractionDigits: n < 10485760 ? 1 : 0 }) + ' МБ'
const ruDate = (d) => new Date(d).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', '')

function readPrompts(file) {
  const text = readFileSync(file, 'utf8').trim()
  if (!/^## /m.test(text)) return [{ title: 'Промт', body: text }]
  return text.split(/^## /m).filter((s) => s.trim()).map((s) => {
    const [title, ...rest] = s.split('\n')
    return { title: title.trim(), body: rest.join('\n').trim() }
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
  const out = join(cache, 'demo', slug)
  const base = `/demo/${slug}/`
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

const page = (title, body, desc = '') => `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="icon" href="/logo.svg">
<link rel="stylesheet" href="/style.css">
</head>
<body>
<header class="top">
  <a class="brand" href="/"><picture><source srcset="/logo-dark.svg" media="(prefers-color-scheme: dark)"><img src="/logo.svg" alt=""></picture>${SITE}</a>
  <nav><a href="/#projects">Проекты</a></nav>
</header>
${body}
<footer class="foot"><span>${SITE} — промты и исходники проектов, сделанных с Claude</span><span>Всё бесплатно</span></footer>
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

for (const p of projects) {
  const out = join(dist, 'p', p.slug)
  mkdirSync(out, { recursive: true })
  for (const f of readdirSync(p.dir)) if (!/^(meta\.json|prompt\.md)$/.test(f)) cpSync(join(p.dir, f), join(out, f))

  let zip = ''
  if (p.source) {
    const z = buildZip(p.slug, p.source)
    cpSync(z, join(out, `${p.slug}.zip`))
    zip = `<a class="btn primary" href="/p/${p.slug}/${p.slug}.zip" download>Скачать исходники <span>zip · ${mb(statSync(z).size)}</span></a>`
  }
  let demo = ''
  if (p.demo) {
    cpSync(buildDemo(p.slug, p.demo), join(dist, 'demo', p.slug), { recursive: true })
    demo = `<a class="btn" href="/demo/${p.slug}/" target="_blank" rel="noopener">Открыть демо ↗</a>`
  }
  const media = p.video
    ? `<video src="${esc(p.video)}" poster="${esc(p.poster)}" controls playsinline preload="metadata"></video>`
    : `<img src="${esc(p.poster)}" alt="${esc(p.title)}">`
  const prompts = p.prompts.map((pr, i) => `
    <div class="prompt">
      <div class="prompt-head"><span>${p.prompts.length > 1 ? `${i + 1}. ` : ''}${esc(pr.title)}</span><button class="copy" type="button">Скопировать</button></div>
      <div class="prompt-body">${paras(pr.body)}</div>
      <textarea hidden>${esc(pr.body)}</textarea>
    </div>`).join('')
  const shots = (p.shots || []).map((s) => `<img src="${esc(s)}" alt="" loading="lazy">`).join('')

  writeFileSync(join(out, 'index.html'), page(`${p.title} — ${SITE}`, `
<main class="wrap project">
  <a class="back" href="/">← Все проекты</a>
  <h1>${esc(p.title)}</h1>
  <p class="lead">${esc(p.subtitle)}</p>
  <div class="actions">${zip}${demo}</div>
  <figure class="media">${media}</figure>
  <section class="cols">
    <div>
      <h2>${p.prompts.length > 1 ? 'Промты' : 'Промт'}</h2>
      <p class="hint">Вставь в Claude Code в пустой папке — и он соберёт такой же проект.</p>
      ${prompts}
    </div>
    <aside class="facts">
      <dl>
        <dt>Что это</dt><dd>${esc(p.about)}</dd>
        ${p.stack ? `<dt>На чём</dt><dd>${esc(p.stack)}</dd>` : ''}
        <dt>Опубликовано</dt><dd>${ruDate(p.date)}</dd>
      </dl>
    </aside>
  </section>
  ${shots ? `<section class="shots">${shots}</section>` : ''}
</main>`, p.subtitle))
}

const cards = projects.map((p) => `
  <a class="card" href="/p/${p.slug}/">
    <div class="thumb"><img src="/p/${p.slug}/${esc(p.poster)}" alt="" loading="lazy"></div>
    <div class="card-text">
      <h3>${esc(p.title)}</h3>
      <p>${esc(p.subtitle)}</p>
      <div class="tags">${(p.tags || []).map((t) => `<span>${esc(t)}</span>`).join('')}<span class="when">${ruDate(p.date)}</span></div>
    </div>
  </a>`).join('')

writeFileSync(join(dist, 'index.html'), page(`${SITE} — промты и исходники`, `
<main class="wrap">
  <section class="hero">
    <h1>Промты, из которых<br>получаются проекты</h1>
    <p class="lead">Готовые работы, сделанные с Claude. У каждой — промт, который можно скопировать, живое демо и исходники одним архивом. Бесплатно и без регистрации.</p>
  </section>
  <section id="projects">
    <div class="section-head"><h2>Проекты</h2><span>${projects.length}</span></div>
    <div class="grid">${cards}</div>
  </section>
</main>`, 'Промты и исходники проектов, сделанных с Claude'))

console.log(`Готово: ${projects.length} проект(ов) → dist/`)
