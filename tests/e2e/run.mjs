// Executa os testes de página: servidor estático local + Chromium (Playwright) + Supabase falso.
import http from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node22/lib/node_modules/playwright'); }
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };

const server = http.createServer(async (req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  try { const b = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': MIME[extname(p)] || 'application/octet-stream' }); res.end(b); }
  catch { res.writeHead(404); res.end('404'); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;
const browser = await pw.chromium.launch();

const only = process.argv[2];
const files = (await readdir(join(ROOT, 'tests/e2e'))).filter(f => f.endsWith('.spec.mjs') && (!only || f.includes(only)));
let pass = 0, fail = 0;
for (const f of files) {
  const { tests } = await import(join(ROOT, 'tests/e2e', f));
  for (const [nome, fn] of tests) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, timezoneId: 'Asia/Tokyo' });
    const page = await ctx.newPage(); page.setDefaultTimeout(5000);
    const erros = [];
    page.on('pageerror', e => erros.push(e.message));
    try {
      await fn({ page, BASE });
      if (erros.length) throw new Error('erros na página: ' + erros.join(' | '));
      pass++; console.log('ok   ', f, '›', nome);
    } catch (e) { fail++; console.log('FALHA', f, '›', nome, '\n      ', String(e.message).split('\n')[0]); }
    await ctx.close();
  }
}
await browser.close(); server.close();
console.log(`\n${pass} ok, ${fail} falhas`);
process.exit(fail ? 1 : 0);
