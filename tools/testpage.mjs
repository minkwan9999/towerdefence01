// 시험판: node tools/testpage.mjs <나올 폴더> [표시할 버전]. 깃허브 페이지 /test/ 용.
// 통계·의견은 보내지 않고, 검색에 안 나오게 하고, 저장은 같은 주소의 다른 판과 섞이지 않게 이름을 따로 씁니다.
import fs from 'node:fs';
const [,, out, ver = 'test'] = process.argv; if (!out) throw new Error('나올 폴더가 필요합니다');
let h = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const one = (a, b) => { if (h.split(a).length !== 2) throw new Error('한 번만 나와야 함: ' + a); h = h.replace(a, () => b); };
one("if (IS_CG) FEEDBACK.url = '';", "FEEDBACK.url = '';");
one("const TRK_DIR = 'audio/'", "const TRK_DIR = '../audio/'");
one("ver: 'dev'", `ver: '${ver}'`);
h = h.replace(/'canyonhold\./g, "'canyonhold.test.").replace(/<head>/i, m => m + '\n<meta name="robots" content="noindex,nofollow">');
fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(out + '/index.html', h); console.log(out, (h.length / 1e6).toFixed(2) + 'MB');
