#!/usr/bin/env bash
# Собирает сайт для GitHub Pages и выкладывает в ветку gh-pages репозитория Silva2122/kuznica.
# Адрес: https://silva2122.github.io/kuznica/
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=https://github.com/Silva2122/kuznica.git
node scripts/build.mjs --base=/kuznica/ --out=dist-pages "$@"
cd dist-pages
rm -rf .git
git init -q -b gh-pages
git add -A
git -c user.name="Silva2122" -c user.email="legendavibecoder@gmail.com" commit -qm "Сайт $(date '+%Y-%m-%d %H:%M')"
git push -qf "$REPO" gh-pages
rm -rf .git
echo "Выложено: https://silva2122.github.io/kuznica/"
