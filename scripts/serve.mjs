// Раздаёт dist/ — для просмотра на сервере. Порт: PORT или 4500.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'

const dist = resolve(import.meta.dirname, '../dist')
const port = Number(process.env.PORT) || 4500
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.zip': 'application/zip', '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm', '.hdr': 'application/octet-stream', '.bin': 'application/octet-stream',
}

createServer((req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname))
  let file = join(dist, path)
  if (!file.startsWith(dist)) return res.writeHead(403).end()
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!existsSync(file)) return res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Не найдено')

  const size = statSync(file).size
  const head = { 'content-type': types[extname(file)] || 'application/octet-stream', 'accept-ranges': 'bytes' }
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '')
  if (range) {
    const start = range[1] ? +range[1] : size - +range[2]
    const end = range[1] && range[2] ? +range[2] : size - 1
    res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 })
    return createReadStream(file, { start, end }).pipe(res)
  }
  res.writeHead(200, { ...head, 'content-length': size })
  createReadStream(file).pipe(res)
}).listen(port, () => console.log(`http://localhost:${port}`))
