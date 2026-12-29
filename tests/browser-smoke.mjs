import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = process.env.APP_DIR || process.cwd();
const OUT = process.env.TEST_OUTPUT_DIR || path.resolve('test-results');
fs.mkdirSync(OUT, { recursive: true });
const failures = [];
const checks = [];
const pageErrors = [];
const consoleErrors = [];
const failedLocalRequests = [];

function check(name, ok, details = '') {
  checks.push({ name, ok: Boolean(ok), details });
  if (!ok) failures.push(name + (details ? ': ' + details : ''));
}
function mime(file) {
  const ext = path.extname(file).toLowerCase();
  return ({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'})[ext] || 'application/octet-stream';
}
const server = http.createServer((req,res) => {
  let pathname;
  try { pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); }
  catch { res.writeHead(400).end('Bad request'); return; }
  const target = path.resolve(ROOT, '.' + pathname);
  if (!target.startsWith(path.resolve(ROOT) + path.sep) && target !== path.resolve(ROOT)) {
    res.writeHead(403).end('Forbidden'); return;
  }
  fs.stat(target, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, {'content-type':mime(target),'cache-control':'no-store'});
    fs.createReadStream(target).pipe(res);
  });
});
await new Promise((resolve,reject) => {
  server.once('error',reject);
  server.listen(4173,'127.0.0.1',resolve);
});

let browser;
try {
  browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader'
    ]
  });
  const context = await browser.newContext({ viewport:{width:1440,height:900}, deviceScaleFactor:1 });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  page.on('pageerror', e => pageErrors.push(String(e && e.stack || e)));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('requestfailed', r => {
    if (r.url().startsWith('http://127.0.0.1:4173/')) failedLocalRequests.push({url:r.url(),error:r.failure()?.errorText||'unknown'});
  });

  const response = await page.goto('http://127.0.0.1:4173/oyun.html', {waitUntil:'domcontentloaded',timeout:120000});
  check('HTML responds successfully', response && response.status() === 200, String(response?.status()));
  await page.waitForSelector('#menu #baslaBtn', {state:'visible',timeout:120000});
  await page.waitForFunction(() => !document.querySelector('#yukleme'), undefined, {timeout:120000});
  await page.waitForFunction(() => !!window.THREE && Array.from(document.querySelectorAll('canvas')).some(c => c.id !== 'harita' && c.width > 500 && c.height > 300), undefined, {timeout:120000});
  await page.screenshot({path:path.join(OUT,'01-main-menu.png'),fullPage:false});
  const initial = await page.evaluate(() => ({
    title:document.title,
    version:document.querySelector('#surumYazi')?.textContent || '',
    threeRevision:window.THREE?.REVISION || '',
    canvasCount:document.querySelectorAll('canvas').length,
    mainCanvas:(() => { const c=Array.from(document.querySelectorAll('canvas')).find(x=>x.id!=='harita'&&x.width>500&&x.height>300); return c?{width:c.width,height:c.height}:null; })(),
    gfxActive:window.SEHIR_GFX?.active ?? null,
    gfxError:window.SEHIR_GFX?.error ?? null,
    graphics:window.SEHIR_GFX?.systems || null
  }));
  check('Three.js loads', !!initial.threeRevision, JSON.stringify(initial));
  check('WebGL canvas created', initial.canvasCount >= 2 && !!initial.mainCanvas, JSON.stringify(initial));
  check('Main menu version matches release', initial.version === 'Sürüm 28', initial.version);
  check('Graphics module initializes', initial.gfxActive === true, JSON.stringify({active:initial.gfxActive,error:initial.gfxError,systems:initial.graphics}));

  await page.locator('#ayarBtn').click();
  await page.locator('#ayarEkran').waitFor({state:'visible'});
  await page.locator('#havaSecim [data-h="yagmur"]').click();
  const rainMode = await page.evaluate(() => window.havaModuAl?.() || '');
  const storedRain = await page.evaluate(() => localStorage.getItem('sehirSurusuHava'));
  check('Settings screen opens', await page.locator('#ayarEkran').isVisible());
  check('Rain mode selection works', rainMode === 'yagmur' && storedRain === 'yagmur', JSON.stringify({rainMode,storedRain}));
  await page.locator('#ayarEkran .geri').click();

  await page.locator('#garajBtn').click();
  await page.locator('#garajEkran').waitFor({state:'visible'});
  await page.screenshot({path:path.join(OUT,'02-garage.png'),fullPage:false});
  const carListText = (await page.locator('#arabaListe').innerText()).trim();
  check('Garage opens with car list', carListText.length > 0, carListText.slice(0,160));
  await page.locator('#sekmeler button[data-s="gorunus"]').click();
  const appearanceVisible = await page.locator('#garajPanel .bolum[data-s~="gorunus"]').evaluate(el => getComputedStyle(el).display !== 'none');
  check('Garage appearance tab opens', appearanceVisible);
  await page.screenshot({path:path.join(OUT,'03-garage-appearance.png'),fullPage:false});
  await page.locator('#garajTuslar .geri').click();
  await page.locator('#anaEkran').waitFor({state:'visible'});

  await page.locator('#baslaBtn').click();
  await page.waitForFunction(() => window.oyunDurduMu?.() === false, undefined, {timeout:30000});
  await page.mouse.click(800,600);
  await page.evaluate(() => {
    window.__smokeKeyTrace = [];
    window.addEventListener('keydown', e => window.__smokeKeyTrace.push({key:e.key,target:e.target?.tagName,active:document.activeElement?.tagName}), true);
  });
  const startState = await page.evaluate(() => ({
    paused:window.oyunDurduMu?.(),
    map:!!window.haritaAcik,
    key:typeof keys !== 'undefined' ? keys.w : null,
    speed:typeof speed !== 'undefined' ? speed : null,
    x:typeof carGroup !== 'undefined' ? carGroup.position.x : null,
    z:typeof carGroup !== 'undefined' ? carGroup.position.z : null,
    active:document.activeElement?.tagName || ''
  }));
  await page.keyboard.down('w');
  await page.waitForTimeout(500);
  const keyDownState = await page.evaluate(() => ({
    key:typeof keys !== 'undefined' ? keys.w : null,
    speed:typeof speed !== 'undefined' ? speed : null,
    x:typeof carGroup !== 'undefined' ? carGroup.position.x : null,
    z:typeof carGroup !== 'undefined' ? carGroup.position.z : null,
    simTime:typeof havaZamani !== 'undefined' ? havaZamani : null,
    trace:window.__smokeKeyTrace || []
  }));
  await page.waitForTimeout(2200);
  await page.keyboard.up('w');
  const driveState = await page.evaluate(() => ({
    key:typeof keys !== 'undefined' ? keys.w : null,
    speed:typeof speed !== 'undefined' ? speed : null,
    x:typeof carGroup !== 'undefined' ? carGroup.position.x : null,
    z:typeof carGroup !== 'undefined' ? carGroup.position.z : null,
    simTime:typeof havaZamani !== 'undefined' ? havaZamani : null
  }));
  const speedAfterDrive = await page.locator('#speedDisplay').innerText();
  const speedValue = Number(String(speedAfterDrive).replace(',','.').replace(/[^\d.-]/g,''));
  const movedDistance = startState.x !== null && driveState.x !== null
    ? Math.hypot(driveState.x-startState.x,driveState.z-startState.z) : 0;
  check('Game starts and unpauses', startState.paused === false, JSON.stringify(startState));
  check('W key reaches gameplay input', keyDownState.key === true, JSON.stringify({startState,keyDownState}));
  check('W key produces movement', (Number(driveState.speed)||0) > 0.1 || movedDistance > 0.05, JSON.stringify({speedAfterDrive,driveState,movedDistance}));
  await page.keyboard.press('c');
  await page.keyboard.press('r');
  await page.screenshot({path:path.join(OUT,'04-driving.png'),fullPage:false});

  // Wait for the simulation's wetness state, not wall-clock time; software rendering can slow frames.
  await page.waitForFunction(() => typeof islakS === 'number' && islakS >= 0.9, undefined, {timeout:180000});
  const wetState = await page.evaluate(() => ({
    wetness:typeof islakS !== 'undefined' ? islakS : null,
    rain:typeof yagS !== 'undefined' ? yagS : null,
    road:typeof yolMat !== 'undefined' ? yolMat.roughness : null,
    intersection:typeof kavsakMat !== 'undefined' ? kavsakMat.roughness : null,
    simTime:typeof havaZamani !== 'undefined' ? havaZamani : null
  }));
  const wetRoadRoughness = wetState.road;
  const wetIntersectionRoughness = wetState.intersection;
  check('Rain wets road to stable level', typeof wetRoadRoughness === 'number' && wetRoadRoughness < 0.4 && wetState.wetness >= 0.9, JSON.stringify(wetState));
  check('Intersection asphalt also becomes wet', typeof wetIntersectionRoughness === 'number' && Math.abs(wetIntersectionRoughness-wetRoadRoughness)<0.0001, JSON.stringify(wetState));
  await page.keyboard.press('Escape');
  await page.locator('#ayarBtn').click();
  await page.locator('#havaSecim [data-h="acik"]').click();
  await page.locator('#ayarEkran .geri').click();
  await page.locator('#baslaBtn').click();
  await page.waitForFunction(() => window.oyunDurduMu?.() === false, {timeout:30000});
  await page.waitForFunction(() => typeof yagS === 'number' && yagS < 0.05, undefined, {timeout:120000});
  const wetnessAfterRainStops = await page.evaluate(() => islakS);
  await page.waitForFunction(previous => typeof islakS === 'number' && islakS <= previous - 0.015, wetnessAfterRainStops, {timeout:120000});
  const dryState = await page.evaluate(() => ({
    wetness:typeof islakS !== 'undefined' ? islakS : null,
    rain:typeof yagS !== 'undefined' ? yagS : null,
    road:typeof yolMat !== 'undefined' ? yolMat.roughness : null,
    intersection:typeof kavsakMat !== 'undefined' ? kavsakMat.roughness : null,
    simTime:typeof havaZamani !== 'undefined' ? havaZamani : null
  }));
  const dryRoadRoughness = dryState.road;
  const dryIntersectionRoughness = dryState.intersection;
  check('Wetness fades gradually after rain stops', dryState.wetness < wetState.wetness && dryRoadRoughness > wetRoadRoughness && dryRoadRoughness < 0.42, JSON.stringify({wetState,dryState}));
  check('Intersection keeps the same drying response', typeof dryIntersectionRoughness === 'number' && Math.abs(dryIntersectionRoughness-dryRoadRoughness)<0.0001, JSON.stringify(dryState));
  await page.screenshot({path:path.join(OUT,'05-post-rain-road.png'),fullPage:false});

  await page.keyboard.press('Escape');
  check('ESC returns to menu', !(await page.locator('#menu').evaluate(el => el.classList.contains('gizli'))));
  const storedClear = await page.evaluate(() => localStorage.getItem('sehirSurusuHava'));
  check('Weather choice persists', storedClear === 'acik', storedClear || 'null');
  await page.reload({waitUntil:'domcontentloaded',timeout:120000});
  await page.waitForSelector('#menu #baslaBtn', {state:'visible',timeout:120000});
  await page.waitForFunction(() => !document.querySelector('#yukleme'), undefined, {timeout:120000});
  const persistedAfterReload = await page.evaluate(() => ({
    weather:localStorage.getItem('sehirSurusuHava'),
    mode:window.havaModuAl?.() || ''
  }));
  check('Weather setting survives reload', persistedAfterReload.weather === 'acik' && persistedAfterReload.mode === 'acik', JSON.stringify(persistedAfterReload));

  check('No uncaught JavaScript exceptions', pageErrors.length === 0, pageErrors.join('\n').slice(0,4000));
  check('No missing local runtime assets', failedLocalRequests.length === 0, JSON.stringify(failedLocalRequests));
  const report = {
    ok:failures.length===0,
    appRoot:ROOT,
    version:'28',
    initial,
    speedAfterDrive,
    startState,
    keyDownState,
    driveState,
    movedDistance,
    wetState,
    dryState,
    wetRoadRoughness,
    dryRoadRoughness,
    checks,
    failures,
    pageErrors,
    consoleErrors,
    failedLocalRequests
  };
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
  if (failures.length) process.exitCode=1;
} catch (error) {
  const report = {ok:false,fatal:String(error?.stack||error),checks,failures,pageErrors,consoleErrors,failedLocalRequests};
  fs.writeFileSync(path.join(OUT,'report.json'),JSON.stringify(report,null,2));
  console.error(JSON.stringify(report,null,2));
  process.exitCode=1;
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
