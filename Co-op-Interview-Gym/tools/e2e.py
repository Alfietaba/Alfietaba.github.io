"""Drive the built page in Chrome: every view, every question type, phone and desktop.
Usage: python3 tools/e2e.py [--shots DIR]"""
import json, pathlib, sys, time, random
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'index.html').as_uri()
shots = pathlib.Path(sys.argv[sys.argv.index('--shots') + 1]) if '--shots' in sys.argv else None
errors = []

def seed_history(page):
    # Fake history for screenshots only: injected into this test browser's storage, never shipped.
    page.evaluate("""() => {
      const S = JSON.parse(localStorage.getItem('cig.v1') || 'null') || {v:1, role:'gen', off:[], popOnly:false, qs:{}, log:{}, snap:{}, mocks:[], stories:{}, extra:[], ai:{model:'claude-sonnet-5-5'}};
      const pad = n => String(n).padStart(2,'0'); const key = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
      let m = 0; const now = new Date();
      for (let i = 60; i >= 0; i--) { const d = new Date(now); d.setDate(d.getDate()-i);
        if (Math.random() < 0.3 && i) continue; const n = 4 + Math.floor(Math.random()*22), c = Math.floor(n*(0.55+0.35*(60-i)/60));
        S.log[key(d)] = {n, c, tr:{}}; m = Math.min(118, m + Math.floor(Math.random()*4)); S.snap[key(d)] = m; }
      const ids = BANK.map(q=>q.id).concat(GENS.map(g=>g.id));
      ids.forEach((id,i) => { const r = i % 5; if (r===0) return; S.qs[id] = {s: r>=3 ? 4 : r, n: 6, c: 4, due: Date.now()+864e5, last: Date.now()}; });
      S.mocks = [52,61,58,70,78].map((p,i)=>({ts: Date.now()-(5-i)*6*864e5, pct:p, role:'gen', parts:[]}));
      localStorage.setItem('cig.v1', JSON.stringify(S));
    }""")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for name, vp in [('desktop', {'width': 1360, 'height': 900}), ('phone', {'width': 390, 'height': 844})]:
        ctx = b.new_context(viewport=vp, device_scale_factor=2 if name == 'phone' else 1)
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
        page.on('console', lambda m: m.type == 'error' and 'ERR_FAILED' not in m.text and errors.append(f'{name} console: {m.text}'))
        page.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        page.route('**/fonts.gstatic.com/**', lambda r: r.abort())
        page.goto(URL); page.wait_for_selector('#qcard .qtext')
        # answer 40 questions of whatever type comes up
        seen = set()
        for i in range(40):
            card = page.locator('#qcard')
            qtype = card.locator('.qtype').inner_text()
            seen.add(qtype.split(' · ')[0])
            if card.locator('.opt').count():
                card.locator('.opt').nth(random.randrange(card.locator('.opt').count())).click()
            elif card.locator('#numin').count():
                if random.random() < 0.3: card.locator('[data-hint]').click()
                card.locator('#numin').fill(str(random.randrange(256)) if card.locator('#numin').get_attribute('placeholder') == '0x00' else str(round(random.uniform(0.1, 50), 2)))
                card.locator('#numin').press('Enter')
            elif card.locator('[data-reveal]').count():
                if card.locator('[data-story]').count(): card.locator('[data-story]').first.click()
                card.locator('#notes').fill('My answer notes about this question go here, enough to review.')
                card.locator('[data-reveal]').click()
                if card.locator('[data-pt]').count(): card.locator('[data-pt]').first.check()
                card.locator('[data-rate]').nth(random.randrange(3)).click()
            if name == 'desktop' and shots and i == 3:
                page.screenshot(path=str(shots / 'practice-answered.png'))
            card.locator('[data-next]').click()
        print(name, 'types seen in practice:', sorted(seen))
        if shots: page.screenshot(path=str(shots / f'practice-{name}.png'), full_page=(name == 'phone'))
        # rail interactions
        page.locator('[data-role="rob"]').click(); page.locator('[data-track="code"]').click(); page.locator('#poponly').check(); page.locator('#poponly').uncheck()
        # mock interview end to end
        page.goto(URL + '#mock'); page.locator('[data-mstart]').click()
        for k in range(8):
            mc = page.locator('#mcard')
            if mc.locator('.opt').count(): mc.locator('.opt').first.click()
            elif mc.locator('#numin').count(): mc.locator('#numin').fill('12')
            elif mc.locator('#notes').count(): mc.locator('#notes').fill('Notes for this part of the mock interview answer.')
            if k == 2 and shots and name == 'desktop': page.screenshot(path=str(shots / 'mock-running.png'))
            page.locator('[data-mnext]').click()
        for part in page.locator('.review-part').all():
            if part.locator('[data-rate]').count(): part.locator('[data-rate]').nth(1).click()
        page.locator('[data-msave]').click()
        assert page.locator('.score-hero .n').count() == 1, 'mock score not saved'
        if shots and name == 'desktop': page.screenshot(path=str(shots / 'mock-review.png'))
        # stories
        page.goto(URL + '#stories'); page.locator('[data-sk="a"]').first.fill('I switched to phototransistors.'); page.locator('[data-stime]').first.click()
        if shots: page.screenshot(path=str(shots / f'stories-{name}.png'))
        page.locator('[data-goq]').first.click(); page.wait_for_selector('#qcard .qtext')
        # sources + AI dialog
        page.goto(URL + '#about'); page.locator('[data-aiset]').click(); page.wait_for_selector('#k-in')
        if shots and name == 'desktop': page.screenshot(path=str(shots / 'ai-dialog.png'))
        page.locator('[data-close]').click()
        if shots: page.screenshot(path=str(shots / f'about-{name}.png'), full_page=True)
        # progress, empty-ish then seeded
        page.goto(URL + '#progress'); page.wait_for_selector('#f-mastery svg')
        seed_history(page); page.reload(); page.wait_for_selector('#f-mastery svg path')
        page.mouse.move(*[v for v in (page.locator('#f-mastery').bounding_box()[k] for k in ('x', 'y'))]); 
        box = page.locator('#f-mastery').bounding_box(); page.mouse.move(box['x'] + box['width'] * 0.7, box['y'] + box['height'] / 2)
        time.sleep(0.2)
        if shots: page.screenshot(path=str(shots / f'progress-{name}.png'), full_page=True)
        # nothing wider than the viewport
        overflow = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        if overflow > 1: errors.append(f'{name}: page is {overflow}px wider than the viewport')
        ctx.close()
    b.close()
print('\n'.join(errors) if errors else 'no page errors, no horizontal overflow')
sys.exit(1 if errors else 0)
