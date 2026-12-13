// Run the installed app twice in a fresh profile. All parsing requests stay on loopback.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const { _electron: electron } = createRequire(resolve(process.env.NOTA_SMOKE_DEPS || '.', 'package.json'))('playwright-core');
const executablePath = resolve(process.argv[2]);
assert.ok(existsSync(executablePath), 'Installed executable missing');
const dir = mkdtempSync(join(tmpdir(), 'Nota 论文 '));
const data = join(dir, '资料库');
mkdirSync('release', { recursive: true });
let uploads = 0;
const oxr = createServer(async (req, res) => {
  for await (const chunk of req) { /* consume local form */ }
  if (req.url === '/parse/async') uploads++;
  res.setHeader('content-type', 'application/json');
  const pages = [0, 1].map(page_num => ({ page_num, blocks: [
    { type: 'Text', content: '中文测试 · Nota paper ' + page_num }
  ] }));
  res.end(JSON.stringify({ code: 0, data: { task_id: 'smoke', status: 'SUCCESS', result: { outputs: { json: { pages } } } } }));
});
oxr.listen(0, '127.0.0.1');
await once(oxr, 'listening');
const env = { ...process.env, PAPER_DATA_DIR: data, OXR_BASE_URL: 'http://127.0.0.1:' + oxr.address().port };
for (const key of ['PAPER_PYTHON', 'PAPER_NODE_BIN', 'ELECTRON_RUN_AS_NODE']) delete env[key];
const errors = [];
try {
  for (const first of [true, false]) {
    const app = await electron.launch({ executablePath, env, args: ['--user-data-dir=' + join(dir, '用户')], timeout: 35000 });
    let page;
    try {
      page = await app.firstWindow({ timeout: 25000 });
      page.setDefaultTimeout(20000);
      page.on('pageerror', error => errors.push(error.message));
      await page.waitForSelector('.library-home');
      if (first) {
        await page.keyboard.press('Control+o');
        await page.setInputFiles('input[type=file]', resolve('sample/clip.pdf'));
        await page.getByText('指定页码', { exact: true }).click();
        await page.getByLabel('指定页码').fill('1,3');
        await page.getByRole('button', { name: '导入并解析' }).click();
      }
      // A pending import already has a row. Wait for the parsing service
      // to finish before asserting the persisted physical page numbers.
      const deadline = Date.now() + 30000;
      while (true) {
        const snapshot = await page.evaluate(async () => (await fetch('/api/state')).json());
        if (snapshot.importJob?.error) throw Error(snapshot.importJob.error);
        if (snapshot.paper.pages.length || Date.now() >= deadline) {
          assert.deepEqual(snapshot.paper.pages, [1, 3]);
          break;
        }
        await delay(200);
      }
      await page.locator('.feature-resume:enabled').click();
      await page.waitForSelector('.document [data-block]');
      await page.keyboard.press('Control+f');
      await page.getByLabel('搜索原文和译文').fill('中文测试');
      await page.getByLabel('搜索原文和译文').press('Enter');
      await page.waitForSelector('.index-list button');
      await delay(300);
      assert.equal(await page.locator('.index-list button').count(), 2);
      assert.deepEqual(errors, []);
      await page.screenshot({ path: 'release/smoke-' + (first ? 'import' : 'restart') + '.png' });
      console.log(first ? 'Imported sample PDF, pages 1 and 3' : 'Restored library and searched Chinese text after restart');
    } catch (error) {
      if (page) await page.screenshot({ path: 'release/smoke-error.png' }).catch(() => {});
      throw error;
    } finally { await app.close(); }
    assert.ok(!existsSync(join(data, 'service.lock')), 'Service did not close cleanly');
  }
  assert.equal(uploads, 1);
} finally {
  oxr.close();
  rmSync(dir, { force: true, recursive: true, maxRetries: 5 });
}
