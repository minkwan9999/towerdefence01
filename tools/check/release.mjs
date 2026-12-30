// 올리기 전 체크리스트: 지난번에 올린 버전과 비교해 이번에 필요한 일을 한 번에 알려 줍니다.
//   node tools/check/release.mjs            빠른 확인(약 10초)
//   node tools/check/release.mjs --perf     느려짐·발열·용량 점검까지(장면마다 약 30초)
//   BASE=<커밋> 으로 비교 대상을 바꿀 수 있습니다. 기준과 순서는 docs/release_checklist.md
import { execFileSync, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const sh = (c, a) => { try { return execFileSync(c, a, { cwd: ROOT, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8'); } catch { return null; } };
const read = f => { try { return fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r/g, ''); } catch { return null; } }, at = (ref, f) => { const t = sh('git', ['show', `${ref}:${f}`]); return t == null ? null : t.replace(/\r/g, ''); };
const out = { ok: [], me: [], you: [], bad: [] }, add = (k, t) => out[k].push(t);

// 0. 비교 기준: 마지막으로 업로드에 성공한 커밋
let base = process.env.BASE, note = '';
if (!base) { try { base = JSON.parse(sh('gh', ['run', 'list', '--workflow', 'release.yml', '--status', 'success', '--limit', '1', '--json', 'headSha']))[0].headSha; } catch { base = 'HEAD'; note = ' (업로드 기록을 못 읽어 마지막 커밋과 비교)'; } }
const now = read('index.html'), old = at(base, 'index.html'); if (!old) { console.error('비교할 버전을 찾지 못했습니다: ' + base); process.exit(2); }
console.log(`비교 기준: ${base.slice(0, 7)}${note}\n`);
const had = new Set(old.split('\n')), added = now.split('\n').filter(l => !had.has(l)); add(added.length ? 'ok' : 'bad', added.length ? `게임 바뀐 줄 ${added.length}개` : '게임 파일이 지난번과 같습니다');

// 1. 코드 문법
{ let n = 0, e = ''; for (const m of now.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)) { if (/type=(?!["']?(text\/javascript|module))/.test(m[1])) continue; n++; try { new vm.Script(/module/.test(m[1]) ? `(async()=>{${m[2]}\n})` : m[2]); } catch (x) { e = x.message; } } add(e ? 'bad' : 'ok', e ? '문법 오류: ' + e : `문법 정상(스크립트 ${n}개)`); }

// 2. 영어 번역이 빠진 새 문구
{ const miss = new Set(); for (const l of added) for (const m of l.matchAll(/\btr\('((?:[^'\\]|\\.)*[가-힣](?:[^'\\]|\\.)*)'/g)) if (!now.includes(`'${m[1]}':`)) miss.add(m[1]); add(miss.size ? 'me' : 'ok', miss.size ? '영어 번역 없는 문구: ' + [...miss].slice(0, 8).join(' / ') : '새 문구 영어 번역 있음'); }

// 3. 밖으로 보내는 정보가 바뀌었는지 → 개인정보 안내
{ const RE = /\bfetch\(|statsFail\(|statsKey|statsFlush|JSON\.stringify\(\{ *(kind|id)|sendBeacon|XMLHttpRequest|navigator\.geolocation/, ch = added.filter(l => RE.test(l)).length, pv = read('privacy.html'), live = (sh('git', ['fetch', '-q', 'origin', 'main']), at('origin/main', 'privacy.html')), touched = pv !== at(base, 'privacy.html');
  if (ch && !touched) add('you', `서버로 보내는 코드가 ${ch}줄 바뀜 → 개인정보 안내 문구 확인·승인`); else add('ok', ch ? '보내는 정보가 바뀌었고 안내도 고침' : '서버로 보내는 정보 그대로');
  if (live && pv !== live) add('me', '개인정보 안내가 공개된 것과 다름 → 승인받고 main 에 올리기'); else add(live ? 'ok' : 'bad', live ? '공개된 개인정보 안내와 같음' : 'origin/main 의 privacy.html 을 읽지 못함'); }

// 4. 서버 코드
for (const [f, n] of [['docs/feedback_apps_script.gs', '의견함·통계'], ['docs/xfer_apps_script.gs', '기록 지키기']]) { const a = read(f), b = at(base, f); if (a !== b) add('you', `${n} 서버 코드가 바뀜 → Apps Script 에 붙여넣고 「배포 관리 → 새 버전」 (이미 하셨으면 넘어감)`); else add('ok', `${n} 서버 코드 그대로`); }
for (const [n, re] of [['의견함·통계', /const FEEDBACK = \{ url: '([^']+)'/], ['기록 지키기', /const XFER_URL = (?:IS_CG \? '' : )?'([^']+)'/]]) { const u = (now.match(re) || [])[1]; try { const j = await (await fetch(u, { signal: AbortSignal.timeout(20000) })).json(); add(j.ok ? 'ok' : 'bad', `${n} 서버 ${j.ok ? '응답 정상' : '이상 응답'}`); } catch (e) { add('bad', `${n} 서버 응답 없음`); } }

// 5. 저장소
{ const st = (sh('git', ['status', '--porcelain']) || '').split('\n').filter(Boolean), KNOWN = ['itch-io/PAGE.md', 'docs/outbox/', 'game/', 'index.before-jeongong.html'], f = st.map(l => l.slice(3)).filter(x => !KNOWN.includes(x)); add(f.length ? 'me' : 'ok', f.length ? '커밋할 파일: ' + f.join(', ') : '커밋 안 한 파일 없음'); const br = (sh('git', ['branch', '--show-current']) || '').trim(); if (br !== 'merge-hunter') add('bad', '작업 가지가 merge-hunter 가 아님: ' + br); }

const show = (t, a, s) => { if (a.length) console.log(`[${t}]\n` + a.map(x => `  ${s} ${x}`).join('\n') + '\n'); };
show('문제', out.bad, '✗'); show('직접 하실 일', out.you, '□'); show('Claude 가 할 일', out.me, '□'); show('확인됨', out.ok, '✓');
if (process.argv.includes('--perf')) for (const a of [['size', 'basic1'], ['rush']]) spawnSync(process.execPath, [path.join(HERE, 'check.mjs'), ...a], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, BASE: base } });
else console.log('성능 점검은 --perf 를 붙여 실행합니다.');
process.exitCode = out.bad.length ? 1 : 0;
