// CrazyGames 전용 파일 만들기: node tools/crazygames.mjs 1.1.53  → crazygames/canyon-hold-crazygames.zip
// index.html 에 cg 표시와 버전을 붙이고 배경음만 함께 묶습니다. cg 표시가 있으면 게임이 로그인·의견함·통계를 끄고, 첫 방문은 바로 첫 판으로 시작합니다.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'crazygames/dist'), ZIP = path.join(ROOT, 'crazygames/canyon-hold-crazygames.zip'), vn = process.argv[2] || '';
if (!/^\d+(\.\d+)+$/.test(vn)) { console.error('버전을 적어 주세요. 예: node tools/crazygames.mjs 1.1.53'); process.exit(1); }
let s = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const r = (a, b) => { if (s.split(a).length !== 2) throw new Error('찾지 못함: ' + a); s = s.replace(a, () => b); };
r('<html lang="ko">', '<html lang="ko" class="cg">'); r("ver: 'dev',", `ver: 'cg-${vn}',`); r("vname: '',", `vname: '${vn}',`);
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'audio'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), s);
for (const f of fs.readdirSync(path.join(ROOT, 'audio')).filter(f => f.endsWith('.ogg'))) fs.copyFileSync(path.join(ROOT, 'audio', f), path.join(OUT, 'audio', f));
fs.rmSync(ZIP, { force: true }); execFileSync('python', ['-c', "import shutil,sys;shutil.make_archive(sys.argv[1][:-4],'zip',sys.argv[2])", ZIP, OUT]);
console.log(ZIP, (fs.statSync(ZIP).size / 1048576).toFixed(2) + 'MB');
