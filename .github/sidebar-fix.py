"""One-shot fix for the sidebar rail width and the account-row focus order.

Runs once from the Sidebar layout fix workflow, then removes itself and the
workflow file in the same commit.
"""
import os
import pathlib
import subprocess
import sys

ANCHOR = '  <button type="button" class="sh-signout" id="side-out" data-ic="logout"> Sign out</button>\n'
OLD_WIDTH = '#shell{grid-template-columns:252px minmax(0,1fr)!important}'
NEW_WIDTH = '#shell{grid-template-columns:264px minmax(0,1fr)!important}'

changed = False
for name in ('app.html', 'test/index.html'):
    path = pathlib.Path(name)
    text = path.read_text(encoding='utf-8')
    original = text
    text = text.replace(OLD_WIDTH, NEW_WIDTH)
    start = text.find('  <div class="sh-user">')
    search = text.find('  <input id="sh-search"')
    if start != -1 and search != -1 and start < search:
        block = text[start:search]
        if 'id="umenu"' in block and 'id="side-out"' not in block:
            text = text[:start] + text[search:]
            pos = text.index(ANCHOR) + len(ANCHOR)
            text = text[:pos] + block + text[pos:]
    if text != original:
        path.write_text(text, encoding='utf-8')
        changed = True
        print(name, 'updated')

if not changed:
    print('already applied')
    sys.exit(0)

if os.environ.get('SIDEBAR_FIX_DRY') == '1':
    sys.exit(0)

subprocess.run(['git', 'rm', '-q', '.github/workflows/sidebar-fix.yml', '.github/sidebar-fix.py'], check=True)
subprocess.run(['git', 'config', 'user.name', 'Viora AI'], check=True)
subprocess.run(['git', 'config', 'user.email', 'gamer360810@gmail.com'], check=True)
subprocess.run(['git', 'add', 'app.html', 'test/index.html'], check=True)
subprocess.run(['git', 'commit', '-q', '-m',
                'Match the old rail width and focus order\n\n'
                'The desktop rail is 264px again, as in the "Good afternoon" design, and the\n'
                'account row now follows Sign out in the page code, so keyboard focus reaches\n'
                'it last like the eye does.'], check=True)
subprocess.run(['git', 'push', 'origin', 'HEAD:main'], check=True)
