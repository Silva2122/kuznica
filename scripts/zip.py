# zip.py <папка> <архив.zip> <имя-папки-в-архиве> [исключения...]
# Исключения — шаблоны fnmatch по имени файла или папки (node_modules, *.blend ...).
import fnmatch
import os
import sys
import zipfile

src, out, name, *exclude = sys.argv[1:]
# Секреты не уходят в архив никогда, что бы ни было в meta.json.
exclude += ['.env', '.env.*', '*.pem', '*.key', 'id_rsa*', 'id_ed25519*', '.git', '.DS_Store']
skip = lambda n: any(fnmatch.fnmatch(n, e) for e in exclude)

with zipfile.ZipFile(out + '.tmp', 'w', zipfile.ZIP_DEFLATED, compresslevel=6) as z:
    for d, dirs, files in os.walk(src):
        dirs[:] = sorted(x for x in dirs if not skip(x))
        for f in sorted(files):
            if skip(f):
                continue
            p = os.path.join(d, f)
            z.write(p, os.path.join(name, os.path.relpath(p, src)))
os.replace(out + '.tmp', out)
print(f'{out}: {os.path.getsize(out) / 1048576:.1f} МБ')
