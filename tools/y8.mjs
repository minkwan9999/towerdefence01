// Y8 전용 파일 만들기: node tools/y8.mjs 1.1.53 <App ID> <Game ID>  → y8/canyon-hold-y8.zip
// 두 ID는 Y8 개발자 포털의 게임 → SDK Initialization 탭에 있습니다(공개돼도 되는 값). ID가 없으면 광고 없는 파일이 됩니다.
// CrazyGames 판(cg)과 같은 구성에 y8 표시를 더해, 결과 화면의 보상형 광고 버튼과 '화면을 벗어나면 멈춤'을 켭니다.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'y8/dist'), ZIP = path.join(ROOT, 'y8/canyon-hold-y8.zip'), [, , vn = '', app = '', game = ''] = process.argv;
if (!/^\d+(\.\d+)+$/.test(vn)) { console.error('버전을 적어 주세요. 예: node tools/y8.mjs 1.1.53 <App ID> <Game ID>'); process.exit(1); }
if (!!app !== !!game || /[^\w-]/.test(app + game)) { console.error('App ID와 Game ID를 둘 다 정확히 적어 주세요.'); process.exit(1); }
let s = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const r = (a, b) => { if (s.split(a).length !== 2) throw new Error('찾지 못함: ' + a); s = s.replace(a, () => b); };
r('<html lang="ko">', '<html lang="ko" class="cg y8">'); r("ver: 'dev',", `ver: 'y8-${vn}',`); r("vname: '',", `vname: '${vn}',`);
if (app) r('<title>협곡 방어전</title>', `<title>Canyon Hold</title>\n<script>window.Y8_IDS = { app: '${app}', game: '${game}' };</script>\n<script src="https://cdn.y8.com/minimal-sdk/2-0/y8.min.js" async></script>`);
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(path.join(OUT, 'audio'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'index.html'), s);
for (const f of fs.readdirSync(path.join(ROOT, 'audio')).filter(f => f.endsWith('.ogg'))) fs.copyFileSync(path.join(ROOT, 'audio', f), path.join(OUT, 'audio', f));
fs.rmSync(ZIP, { force: true }); execFileSync('python', ['-c', "import shutil,sys;shutil.make_archive(sys.argv[1][:-4],'zip',sys.argv[2])", ZIP, OUT]);
console.log(ZIP, (fs.statSync(ZIP).size / 1048576).toFixed(2) + 'MB', app ? '광고 연결됨' : '광고 없음(ID 없음)');
