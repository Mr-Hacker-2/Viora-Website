"""One-shot patch: add the Smart Response selector to app.html and test/index.html.

Run from the repository root. Locally, set SMART_PATCH_LOCAL=1 to only edit the
files. The temporary workflow runs it without that flag, then commits and pushes
the pages and removes the workflow and this script in the same commit.
"""
import os
import subprocess
import sys
from pathlib import Path

MARKUP = '''
          <div class="sr-wrap">
            <button id="sr-btn" class="sr-btn" type="button" data-level="balanced" aria-haspopup="listbox" aria-expanded="false" aria-controls="sr-menu" title="Smart Response: choose how much depth Viora uses. Low is fast and short; Ultra plans, checks and explains more."><span class="sr-orb" aria-hidden="true"></span><span class="sr-name">Smart</span><span class="sr-value" id="sr-value">Balanced</span></button>
            <section id="sr-menu" class="sr-menu" role="listbox" aria-label="Smart Response level" hidden>
              <p class="sr-head">Smart Response<span>How much depth Viora uses before it answers</span></p>
              <button type="button" class="sr-opt" data-level="low" role="option" aria-selected="false"><span class="sr-dot" aria-hidden="true"></span><span class="sr-copy"><b>Low</b><small>Fast and short. The answer, with no extra detail.</small></span></button>
              <button type="button" class="sr-opt" data-level="balanced" role="option" aria-selected="true"><span class="sr-dot" aria-hidden="true"></span><span class="sr-copy"><b>Balanced</b><small>A steady mix of speed and useful detail.</small></span></button>
              <button type="button" class="sr-opt" data-level="max" role="option" aria-selected="false"><span class="sr-dot" aria-hidden="true"></span><span class="sr-copy"><b>Max</b><small>More analysis, edge cases and a check before the answer.</small></span></button>
              <button type="button" class="sr-opt" data-level="ultra" role="option" aria-selected="false"><span class="sr-dot" aria-hidden="true"></span><span class="sr-copy"><b>Ultra</b><small>The deepest pass: plans, checks and explains.</small></span></button>
            </section>
          </div>'''

JS = '''
/* ---------- Smart Response: four levels that change the real request ---------- */
const SR_KEY = 'viora_smart_' + S.email;
const SR_LEVELS = {
  low: { name: 'Low', rule: 'Smart Response level: Low. Answer in the fewest words that fully solve the request. Lead with the answer. Skip extra sections, examples and background. Do not add a verification pass.' },
  balanced: { name: 'Balanced', rule: 'Smart Response level: Balanced. Give a clear, complete answer with the detail the question needs. Stay focused and skip padding.' },
  max: { name: 'Max', rule: 'Smart Response level: Max. Work carefully. Cover the key steps and edge cases, use a clear structure, and check the result before you finish. Include the detail a person needs to act on the answer.' },
  ultra: { name: 'Ultra', rule: 'Smart Response level: Ultra. Plan before you write. Break the task into parts, weigh alternatives, cover edge cases, and check facts, numbers and code before you finish. State the assumptions that matter. Then give a thorough, well-structured answer. Use only the tools and evidence that are available.' }
};
const srSaved = ls.get(SR_KEY, 'balanced');
let smartLevel = SR_LEVELS[srSaved] ? srSaved : 'balanced';
function withSmartRule(text) { return [text, SR_LEVELS[smartLevel].rule].filter(Boolean).join('\\n\\n'); }
function smartThink(asked) { return smartLevel === 'low' ? false : smartLevel === 'max' || smartLevel === 'ultra' ? true : asked; }
function syncSmart() {
  const b = $('#sr-btn'); if (!b) return;
  const meta = SR_LEVELS[smartLevel] || SR_LEVELS.balanced;
  b.dataset.level = smartLevel;
  const v = $('#sr-value'); if (v) v.textContent = meta.name;
  b.setAttribute('aria-label', 'Smart Response level: ' + meta.name);
  $$('#sr-menu .sr-opt').forEach(o => o.setAttribute('aria-selected', String(o.dataset.level === smartLevel)));
}
function initSmartSelect() {
  const btn = $('#sr-btn'), menu = $('#sr-menu'); if (!btn || !menu) return;
  const place = () => {
    menu.style.left = '0px';
    const wrap = btn.parentElement, r = wrap.getBoundingClientRect();
    const form = btn.closest('#composer'), top = form ? form.getBoundingClientRect().top : r.top;
    menu.style.bottom = Math.max(8, r.bottom - top + 8) + 'px';
    const w = menu.offsetWidth;
    if (!w) return;
    const shift = Math.min(0, innerWidth - 10 - (r.left + w));
    menu.style.left = Math.max(10 - r.left, shift) + 'px';
  };
  const close = back => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus({ preventScroll: true }); };
  const open = () => {
    menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); place();
    const sel = menu.querySelector('.sr-opt[aria-selected="true"]') || menu.querySelector('.sr-opt');
    if (sel) sel.focus({ preventScroll: true });
  };
  btn.addEventListener('click', e => { e.stopPropagation(); menu.hidden ? open() : close(); });
  menu.addEventListener('click', e => {
    const opt = e.target.closest('.sr-opt'); if (!opt || !SR_LEVELS[opt.dataset.level]) return;
    smartLevel = opt.dataset.level; ls.set(SR_KEY, smartLevel); syncSmart();
    toast('Smart Response: ' + SR_LEVELS[smartLevel].name);
    close(true);
  });
  menu.addEventListener('keydown', e => {
    const opts = $$('#sr-menu .sr-opt'), i = opts.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      opts[(i + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length].focus();
    } else if (e.key === 'Escape') { e.preventDefault(); close(true); }
  });
  document.addEventListener('click', e => { if (!menu.hidden && !e.target.closest('.sr-wrap')) close(); });
  addEventListener('resize', () => { if (!menu.hidden) place(); });
  syncSmart();
}
initSmartSelect();'''


def patch(text):
    def once(old, new):
        nonlocal text
        count = text.count(old)
        assert count == 1, f'expected 1 match, found {count}: {old[:70]!r}'
        text = text.replace(old, new)

    once('<span>Think</span></button>', '<span>Think</span></button>' + MARKUP)
    once('const toast = setStatus;', 'const toast = setStatus;' + JS)
    once('  syncThink();', '  syncThink();\n  syncSmart();')
    once(
        "  else if (!humanizerOnly) context.instructions = [context.instructions, COPY_GUIDANCE].filter(Boolean).join('\\n\\n');",
        "  else if (!humanizerOnly) context.instructions = [context.instructions, COPY_GUIDANCE].filter(Boolean).join('\\n\\n');\n"
        "  if (!humanizerOnly) context.instructions = withSmartRule(context.instructions);"
    )
    once(
        "withPersona(a, tone, pj ? pj.instr : '', who()) }",
        "withSmartRule(withPersona(a, tone, pj ? pj.instr : '', who())) }"
    )
    once(
        "intelligence: { review: verifyAnswer }, think: thinkRequestFlag(thinkAsked, a) })",
        "intelligence: { review: verifyAnswer || smartLevel === 'ultra' }, think: thinkRequestFlag(smartThink(thinkAsked), a), responseLevel: smartLevel })"
    )
    once(
        'think: thinkRequestFlag(thinkAsked, askAssistant), context,',
        'think: thinkRequestFlag(smartThink(thinkAsked), askAssistant), responseLevel: smartLevel, context,'
    )
    return text


FILES = ('app.html', 'test/index.html')
changed = False
for name in FILES:
    path = Path(name)
    text = path.read_text(encoding='utf-8')
    if 'id="sr-btn"' in text:
        print(name, 'already applied')
        continue
    path.write_text(patch(text), encoding='utf-8')
    changed = True
    print(name, 'patched')

if not changed:
    sys.exit(0)

if os.environ.get('SMART_PATCH_LOCAL') == '1':
    sys.exit(0)

subprocess.run(['git', 'rm', '-q', '.github/workflows/smart-response.yml', 'tools/smart-response-patch.py'], check=True)
subprocess.run(['git', 'config', 'user.name', 'Viora AI'], check=True)
subprocess.run(['git', 'config', 'user.email', 'gamer360810@gmail.com'], check=True)
subprocess.run(['git', 'add', 'app.html', 'test/index.html'], check=True)
subprocess.run(['git', 'commit', '-q', '-m',
                'Add the Smart Response levels to the real chat page\n\n'
                'The composer now has a four-level selector on app.html and /test. The\n'
                'level is saved per account and changes the request: its rule joins the\n'
                'instructions, and Max and Ultra ask for the extra think pass while Ultra\n'
                'also asks for the review pass. The body carries responseLevel for the server.'], check=True)
subprocess.run(['git', 'push', 'origin', 'HEAD:main'], check=True)
