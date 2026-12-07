# Кузница — промты и исходники

Статический сайт в стиле Гефеста: у каждого проекта промт с кнопкой «Скопировать», живое демо и zip исходников. Всё бесплатно.

## Как добавить проект

Папка `content/projects/<slug>/`:
- `meta.json` — title, subtitle, date (YYYY-MM-DD), tags, poster, shots, about, stack, необязательно video;
  `source: {dir, exclude}` — откуда собрать zip (секреты .env/ключи/.git исключаются всегда);
  `demo: {cwd, cmd, rewrite}` — команда сборки демо под подпапку `/demo/<slug>/` (`{base}`, `{out}` подставляются),
  `rewrite` — абсолютные пути из кода (`/models/` и т.п.), которые надо перевести в подпапку.
- `prompt.md` — промт. Если промтов несколько, каждый начинается с `## Название шага`.
- картинки/видео — рядом, на них ссылается meta.json.

## Сборка и просмотр

```
node scripts/build.mjs            # dist/; zip и демо берутся из .cache, если уже собраны
node scripts/build.mjs --zip --demo   # пересобрать архивы и демо
PORT=4500 node scripts/serve.mjs
scripts/deploy.sh                 # выложить на https://silva2122.github.io/kuznica/
```
