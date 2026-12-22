// 저장소 루트의 index.html(GitHub Pages 테스트 버전)을 앱인토스 번들용으로 복사합니다.
// 게임 코드는 루트 index.html 하나만 고치면 되고, 이 폴더에서는 복사본으로 빌드합니다.
import { readFileSync, writeFileSync, cpSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
// <html>에 ait 클래스를 붙여, 앱인토스 오른쪽 위 ••• ✕ 버튼 자리를 비우는 CSS가 켜지게 합니다.
// 빌드할 때마다 버전을 '날짜-시분'(한국 시간)으로 찍어, 하루에 여러 번 올려도 로비 표시와 통계의 게임 버전으로 구분되게 합니다.
const kst = new Date(Date.now() + 9 * 3600e3).toISOString(), stamp = kst.slice(0, 10).replace(/-/g, '.') + '-' + kst.slice(11, 16).replace(':', '');
let html = readFileSync(resolve(here, '../../index.html'), 'utf8').replace('<html lang="ko">', '<html lang="ko" class="ait">');
if (!/ver: '[^']*',/.test(html)) throw new Error('index.html에서 FEEDBACK.ver 를 찾지 못했습니다');
html = html.replace(/ver: '[^']*',/, "ver: '" + stamp + "',");
html = html.replace(/vname: '[^']*',/, "vname: '" + ((process.env.VERSION_NAME || '').match(/\d+(?:\.\d+)+/) || [''])[0] + "',");   // 로비에 1.1.9 같은 번호도 보이게(워크플로의 VERSION_NAME)
console.log('version', stamp);
if (!html.includes('class="ait"')) throw new Error('index.html에서 <html lang="ko">를 찾지 못했습니다');
writeFileSync(resolve(here, '../index.html'), html);
console.log('synced ../index.html -> apps-in-toss/index.html');
// 배경음악(저장소 루트의 audio/*.ogg)을 vite 의 public 폴더로 복사 → 빌드하면 dist/audio 로 들어가 앱에 같이 묶입니다. (없으면 게임이 내장 합성 음악으로 대신합니다)
const pub = resolve(here, '../public/audio');
rmSync(pub, { recursive: true, force: true });
if (existsSync(resolve(here, '../../audio'))) { cpSync(resolve(here, '../../audio'), pub, { recursive: true }); console.log('synced ../audio -> apps-in-toss/public/audio'); }
