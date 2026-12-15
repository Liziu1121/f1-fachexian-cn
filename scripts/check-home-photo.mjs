import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { mirrorCalendar } from './live-data.mjs';

const snapshotPath = '.live-cache/home-helmet-checks.json';
const now = Date.now();
const day = 24 * 3600_000;
const [schedule, previous] = await Promise.all([
  readFile(join(process.env.F1_PREVIEW_DIR || 'public', 'data.js'), 'utf8').then(mirrorCalendar),
  readFile(snapshotPath, 'utf8').then(JSON.parse, error => {
    if (error.code === 'ENOENT') return {};
    throw error;
  }),
]);
const checked = previous.checked || {};
const sessionId = session => `${session.meeting}:${session.name}:${session.startsAt}`;
const pending = schedule.filter(session => session.startsAt <= now &&
  session.startsAt > Math.max(previous.startedAt ?? now - 3600_000, now - 14 * day) && !checked[sessionId(session)])
  .sort((a, b) => a.startsAt - b.startsAt);

if (process.argv.includes('--pending')) {
  console.log(pending.length > 0);
  if (!previous.startedAt) await writeFile(snapshotPath, JSON.stringify({ startedAt: now - 3600_000, checked }));
} else if (!pending.length && !process.argv.includes('--smoke')) {
  if (!previous.startedAt) await writeFile(snapshotPath, JSON.stringify({ startedAt: now, checked }));
} else {
  const { chromium } = createRequire(import.meta.url)(process.env.F1_PLAYWRIGHT);
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      const file = pathname === '/' ? 'index.html' : pathname.slice(1);
      const types = { html: 'text/html', css: 'text/css', webp: 'image/webp', js: 'text/javascript', json: 'application/json' };
      response.setHeader('Content-Type', types[file.split('.').at(-1)] || 'application/octet-stream');
      response.end(await readFile(join(process.env.F1_PREVIEW_DIR || 'public', file)));
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const root = `http://127.0.0.1:${server.address().port}/#/home`;
  try {
    const browser = await chromium.launch({ executablePath: process.env.F1_CHROME || undefined });
    try {
      for (const session of process.argv.includes('--smoke') ? [{ location: 'Home', name: 'preview', startsAt: now }] : pending) {
        const pages = [320, 390, 430].map((width, index) => ({ width, height: [568, 844, 932][index] }));
        for (const viewport of pages) {
          const page = await browser.newPage({ viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
          try {
            await page.clock.setFixedTime(session.startsAt + 1000);
            await page.goto(root, { waitUntil: 'domcontentloaded', timeout: 15_000 });
            await page.waitForFunction(() => ['.helmet-stage img','.winner-photo img'].every(s=>document.querySelector(s)?.naturalWidth > 0));
            for (const lang of ['zh-CN','en']) {
              if (lang === 'en') await page.locator('#language').click();
              const state = await page.evaluate(() => {
                const photo = document.querySelector('.helmet-stage img');
                const rect = selector => document.querySelector(selector).getBoundingClientRect();
                return { lang:document.documentElement.lang, visible:getComputedStyle(photo).visibility,
                  helmet:photo.getBoundingClientRect(), copy:rect('.hero-copy'), actions:rect('.hero-actions'),
                  reel:rect('.hero-reel'), navigation:rect('.top'), overflow:document.documentElement.scrollWidth-innerWidth,
                  oldCover:Boolean(document.querySelector('[data-hero-frame]')) };
              });
              assert.equal(state.lang,lang);
              assert.equal(state.visible,'visible');
              assert(!state.oldCover && state.overflow <= 1);
              assert(state.helmet.width >= 140 && state.helmet.top >= state.navigation.bottom-1);
              assert(state.helmet.bottom <= state.copy.top+1 && state.actions.bottom < state.reel.top);
              assert(state.reel.bottom <= viewport.height+1);
            }
            await page.emulateMedia({reducedMotion:'no-preference'});
            await page.waitForSelector('.helmet-stage.rendered',{state:'attached',timeout:10_000});
            const scene=page.locator('.ink-scene');
            assert(await scene.isVisible());
            assert.match(await scene.getAttribute('aria-label'), /Swipe/);
            const photo=page.locator('.winner-photo img');
            const initial=await photo.boundingBox();
            await page.touchscreen.tap(viewport.width/2,viewport.height*.36);
            await page.waitForTimeout(360);
            assert.deepEqual(await photo.boundingBox(),initial);
            await page.emulateMedia({reducedMotion:'reduce'});
            await page.locator('.helmet-stage img').waitFor({state:'visible'});
          } catch (error) {
            const name = `home-photo-${session.startsAt}-${viewport.width}.png`;
            await page.screenshot({ path: name, timeout: 4000 }).catch(() => {});
            throw new Error(`${session.location} ${session.name}, ${viewport.width}px: ${error.message}`);
          } finally {
            await page.close();
          }
        }
        if (process.argv.includes('--smoke')) { console.log('Bilingual mobile helmet preview verified.'); continue; }
        checked[sessionId(session)] = session.startsAt;
        await writeFile(snapshotPath, JSON.stringify({ startedAt: previous.startedAt ?? now - 3600_000,
          checked: Object.fromEntries(Object.entries(checked).filter(([, time]) => time > now - 14 * day)) }));
        console.log(`Mobile helmet verified for ${session.location} ${session.name}.`);
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.close();
  }
}
