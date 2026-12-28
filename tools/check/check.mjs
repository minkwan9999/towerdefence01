// 업데이트 전 점검: 용량 · 느려짐 · GPU 사용량(발열 추정) · 메모리를 지난 버전(git HEAD)과 비교합니다.
//   node tools/check/check.mjs                 전체
//   node tools/check/check.mjs size            용량만
//   node tools/check/check.mjs open5 fort      고른 장면만
//   BASE=<커밋> 으로 비교 대상을 바꿀 수 있습니다. GPU 값이 섞이지 않게 한 번에 하나씩 잽니다(다른 무거운 프로그램은 끄고 실행).
import { spawn, execFile, execFileSync } from 'node:child_process';
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..'), BASE = process.env.BASE || 'HEAD';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const LIMIT = { fpsDrop: .10, gpuUp: .15, mem: 45, size: 1.0 };   // 경고 기준: 프레임 -10%, GPU +15%, 메모리 +45MB(그림 재사용 저장소 상한이 40MB), 용량 +1MB
const SCENES = {
  basic1: `__c.startGame(0,'basic')`, basic5: `__c.startGame(4,'basic')`, open5: `__c.startGame(4,'special')`,
  maze: `__c.startGame(4,'special',true,{maze:true,stage:3})`, wall: `__c.startGame(4,'special',true,{sw:true})`, fort: `__c.startGame(4,'special',true,{fort:true,stage:2})`,
  rush: `__c.startGame(0,'special',false,{rush:1})`, rush3: `__c.startGame(0,'special',false,{rush:3})`, adv: null };
const now = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), old = execFileSync('git', ['show', BASE + ':index.html'], { cwd: ROOT, maxBuffer: 1 << 28 }).toString('utf8');
const MB = n => (n / 1048576).toFixed(2) + 'MB', warn = [];
const audio = fs.readdirSync(path.join(ROOT, 'audio')).filter(f => f.endsWith('.ogg')).reduce((a, f) => a + fs.statSync(path.join(ROOT, 'audio', f)).size, 0);
const args = process.argv.slice(2);
if (!args.length || args.includes('size')) {
  const a = Buffer.byteLength(old), b = Buffer.byteLength(now);
  console.log(`용량  게임 ${MB(a)} → ${MB(b)} · 내려받을 때(gzip) ${MB(zlib.gzipSync(old).length)} → ${MB(zlib.gzipSync(now).length)} · 음악 ${MB(audio)} · 합계 ${MB(b + audio)}`);
  if (b - a > LIMIT.size * 1048576) warn.push('용량이 1MB 넘게 늘었습니다');
}
const HOOK = `window.fetch=()=>Promise.reject(0);window.__c={S:()=>S,startGame,place,startWave,canPlace,update,prog,ADV,advStart,advTravel,SPR:()=>typeof sprPx==='undefined'?0:sprPx*4,mode:m=>{perfMode=m;perfLv=0;perfGlowRefresh();perfApply()},pause:v=>{paused=v},n:0};
{const f=fxTune;fxTune=function(a,b){__c.n++;perfLv=0;perfPlay=0;fxQ=2;return f(a,b)}};\n`;   // 자동 하향이 끼어들지 않게 고정하고, 실제로 그린 장수를 셈
async function run(html, scene, port) {
  const a = 'window.claude?.hot?.ready ? window.claude.hot.ready(start)'; if (html.split(a).length !== 2) throw new Error('시작 부분을 찾지 못했습니다');
  html = html.replace(a, () => HOOK + a);
  const srv = http.createServer((q, r) => { if (q.url.split('?')[0] === '/') { r.setHeader('content-type', 'text/html; charset=utf-8'); return r.end(html); } r.statusCode = 404; r.end(); }).listen(port - 4000);
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'chcheck-'));
  const chrome = spawn(CHROME, ['--headless=new', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-gpu-rasterization', '--enable-precise-memory-info', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run', '--mute-audio', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  const sleep = ms => new Promise(r => setTimeout(r, ms)); let ws;
  try {
    let tabs; for (let i = 0; i < 60; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); if (tabs.length) break; } catch { } await sleep(150); }
    ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r; });
    let id = 0, errs = 0; const pend = new Map();
    ws.onmessage = m => { const d = JSON.parse(m.data); if (pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } else if (d.method === 'Runtime.exceptionThrown') errs++; };
    const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    const ev = async e => { const r = await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result.result.value; };
    await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true }); await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await send('Page.navigate', { url: `http://localhost:${port - 4000}/` });
    for (let i = 0; i < 60; i++) { await sleep(200); try { if (await ev('!!window.__c')) break; } catch { } } await sleep(900);
    await ev(`{const P=__c.prog;P.unlocked=['police','fire','bumper','crane','flume'];P.persona='r7';P.aff.r7=30;P.news=[];for(const k of ['easy','normal','hard','hell','crazy'])P.rec[k]=P.rec['sp:'+k]={clears:1,plays:1,best:300};for(const k of ['twin:1','twin:2','twin:3','twin:4','maze','maze2','maze3','sw1','rad1','rad2'])P.rec['ch:'+k]={clears:1};P.rec.rush1=P.rec.rush2={clears:1,plays:1,best:300,hit:9};
      Math.random=(s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296})(7);__c.mode('auto');1}`);
    if (!SCENES[scene]) { await ev(`Object.assign(__c.ADV.mats,{jelly:500,hide:500,scrap:500,core:90});__c.ADV.pick=__c.ADV.pick||'police';__c.advStart();1`); await sleep(1500); }
    else await ev(`${SCENES[scene]};__c.pause(true);(()=>{const S=__c.S();S.gold=99999;let k=0;for(let c=1;c<30;c++)for(let r=0;r<20;r++)if(k<16&&(c+r)%2)try{if(__c.canPlace(c,r)&&__c.place(['police','fire','bumper','crane','flume'][k%5],c,r)){k++;S.towers.at(-1).lv=3}}catch(e){k++}
      S.wave=S.rush?(S.rush>1?6:4):S.wave>14?S.wave:14;S.autoT=.01;const big=()=>{S.lives=20;for(const q of S.towers)q.hp=q.maxHp||q.hp;for(const e of S.enemies)if(!e.big&&e.alive){e.big=1;e.hp*=60;e.maxHp*=60}};let n=0;try{__c.startWave()}catch(e){}while(n++<30*13&&!S.over){__c.update(1/30);big()}window.__keep=setInterval(big,30);__c.pause(false)})()`);
    const count = async ms => ev(`new Promise(r=>{const n=__c.n,t=performance.now();setTimeout(()=>r(+((__c.n-n)*1000/(performance.now()-t)).toFixed(1)),${ms})})`);
    await sleep(800);
    const play = count(5000), gpu = new Promise(z => execFile('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(HERE, 'gpu.ps1'), '-tag', 'remote-debugging-port=' + port, '-sec', '4'], (e, o) => z(parseFloat(o))));
    const out = { fps: await play, gpu: await gpu };
    await ev(`__c.mode('high');1`); await send('Emulation.setCPUThrottlingRate', { rate: 4 }); await sleep(400); out.slow = await count(5000);
    await send('Emulation.setCPUThrottlingRate', { rate: 1 }); await send('HeapProfiler.collectGarbage');
    out.mem = await ev('performance.memory.usedJSHeapSize+__c.SPR()'); out.errs = errs; return out;
  } finally { try { ws.close(); } catch { } const gone = new Promise(r => chrome.once('exit', r)); chrome.kill(); srv.close(); await Promise.race([gone, sleep(3000)]); await sleep(300); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5 }); } catch { } }
}
const pick = args.filter(x => x !== 'size'); for (const s of pick) if (!(s in SCENES)) throw new Error('모르는 장면: ' + s + ' (' + Object.keys(SCENES).join(' ') + ')');
const list = pick.length ? pick : args.length ? [] : Object.keys(SCENES);
let port = 9800 + Math.floor(process.pid % 80);
if (list.length) console.log('장면 | 느린 폰 흉내 fps(CPU 4배 느림) | 실제 설정 fps | GPU % | 메모리');
for (const s of list) {
  const f = async h => { try { return await run(h, s, port++); } catch (e) { return { err: String(e.message).slice(0, 160) }; } };
  const a = (s === 'rush' && !old.includes('function rushSetup') || s === 'rush3' && !old.includes('RUSH_CAR_SRC')) ? { err: '지난 버전에 없음' } : await f(old), b = await f(now);
  if (b.err) { console.log(s, '실패:', b.err); warn.push(s + ': 측정 실패'); continue; }
  const p = (k, g = x => x) => (a.err ? '—' : g(a[k])) + ' → ' + g(b[k]);
  console.log(`${s} | ${p('slow')} | ${p('fps')} | ${p('gpu')} | ${p('mem', MB)}` + (a.err ? ' (' + a.err + ')' : '') + (b.errs ? ' 오류 ' + b.errs : ''));
  if (b.errs) warn.push(s + ': 실행 오류 ' + b.errs); if (!(b.gpu > 0)) warn.push(s + ': GPU 값을 못 쟀습니다'); if (a.err) continue;
  if (b.slow < a.slow * (1 - LIMIT.fpsDrop)) warn.push(s + ': 느려졌습니다'); if (b.gpu > a.gpu * (1 + LIMIT.gpuUp)) warn.push(s + ': GPU 사용량이 늘었습니다(발열 주의)'); if (b.mem - a.mem > LIMIT.mem * 1048576) warn.push(s + ': 메모리가 늘었습니다');
}
console.log(warn.length ? '확인 필요:\n - ' + warn.join('\n - ') : '이상 없음'); process.exit(warn.length ? 1 : 0);
