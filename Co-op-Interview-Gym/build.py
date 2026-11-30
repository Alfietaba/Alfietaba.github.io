#!/usr/bin/env python3
"""Build index.html: one self-contained page from src/.

The C model solutions shown in the app are cut from src/code/*.c, the same
files tools/check.sh compiles and tests, so what you see is what was tested."""
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT / 'src'


def solution(path):
    text = path.read_text()
    m = re.search(r'// ---8<--- solution\n(.*?)// ---8<--- tests', text, re.S)
    if not m:
        raise SystemExit(f'{path.name}: missing solution/tests markers')
    return m.group(1).strip() + '\n'


def main():
    code = {p.stem: solution(p) for p in sorted((SRC / 'code').glob('*.c'))}
    code_js = 'window.CODE = ' + json.dumps(code, ensure_ascii=False).replace('<', '\\u003c') + ';'
    data = '\n'.join([(SRC / 'bank.js').read_text(), (SRC / 'gens.js').read_text(), code_js])
    for chunk in (data, (SRC / 'app.js').read_text()):
        if '</script' in chunk.lower():
            raise SystemExit('a script chunk contains </script>')
    html = (SRC / 'template.html').read_text()
    html = html.replace('/*STYLE*/', (SRC / 'style.css').read_text())
    html = html.replace('/*DATA*/', data)
    html = html.replace('/*APP*/', (SRC / 'app.js').read_text())
    (ROOT / 'index.html').write_text(html)
    print(f'index.html: {len(html) // 1024} KB, {len(code)} code solutions')


if __name__ == '__main__':
    main()
