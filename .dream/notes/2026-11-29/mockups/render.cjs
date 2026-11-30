// 2026-11-29: same as 2026-11-27. Inlines base.css.txt into each concept-*.html, then renders 390x844 JPEGs (q70) into ../shots/.
// Google Fonts is unreachable from the sandbox, so local OFL copies of Instrument Serif,
// Bricolage Grotesque, Geist Mono and Instrument Sans (stand-in for Geist) are injected at render time.
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const dir = __dirname;
const shots = path.join(dir, '..', 'shots');
const base = fs.readFileSync(path.join(dir, 'base.css.txt'), 'utf8');
const F = '/mnt/skills/examples/canvas-design/canvas-fonts/';
const face = (fam, file, style = 'normal', weight = 'normal') =>
  fs.existsSync(F + file)
    ? `@font-face{font-family:'${fam}';font-style:${style};font-weight:${weight};src:url(data:font/ttf;base64,${fs.readFileSync(F + file).toString('base64')})}`
    : '';
const fonts = [
  face('Instrument Serif', 'InstrumentSerif-Regular.ttf'),
  face('Instrument Serif', 'InstrumentSerif-Italic.ttf', 'italic'),
  face('Bricolage Grotesque', 'BricolageGrotesque-Regular.ttf', 'normal', '400'),
  face('Bricolage Grotesque', 'BricolageGrotesque-Bold.ttf', 'normal', '600 700'),
  face('Geist Mono', 'GeistMono-Regular.ttf', 'normal', '400'),
  face('Geist Mono', 'GeistMono-Bold.ttf', 'normal', '600 700'),
  face('Instrument Sans', 'InstrumentSans-Regular.ttf', 'normal', '400 500'),
  face('Instrument Sans', 'InstrumentSans-Bold.ttf', 'normal', '600 700'),
].join('\n');

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  for (const f of fs.readdirSync(dir).filter((n) => /^concept-.*\.html$/.test(n))) {
    const p = path.join(dir, f);
    const html = fs.readFileSync(p, 'utf8').replace(/\/\*BASE START\*\/[\s\S]*?\/\*BASE END\*\//, `/*BASE START*/\n${base}\n/*BASE END*/`);
    fs.writeFileSync(p, html);
    await page.goto('file://' + p);
    await page.addStyleTag({ content: fonts });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(300);
    const out = path.join(shots, f.replace(/\.html$/, '.jpg'));
    await page.screenshot({ path: out, type: 'jpeg', quality: 70 });
    console.log(out, fs.statSync(out).size);
  }
  await browser.close();
})();
