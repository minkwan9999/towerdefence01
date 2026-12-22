/**
 * 협곡 방어전 · 기록 임시 옮기기 서버 (구글 시트 + Apps Script)
 *
 * 쓰는 법은 docs/xfer_setup.md 를 보세요.
 * - 기록을 임시로 올리면 짧은 코드가 나오고, 2시간 안에는 몇 번이든 그 코드로 받을 수 있습니다.
 * - 2시간이 지나면 자동으로 지워집니다. 시트에는 최근 2시간 치만 남습니다.
 * - 의견함·통계용 기존 스크립트와는 따로 만든 새 시트/스크립트에 붙이세요.
 */
const TTL_MS = 2 * 60 * 60 * 1000;        // 보관 시간: 2시간
const MAX_ROWS = 500;                     // 동시에 보관하는 기록 수 상한(도배 방지)
const MAX_LEN = 30000;                    // 기록 하나의 최대 글자 수
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // 헷갈리는 글자(I, L, O, 0, 1) 뺀 31자
const CODE_LEN = 8;
const LOG_MAX_ROWS = 50000;               // 이용 기록 시트 상한(넘으면 더 쌓지 않음)                       // 코드 길이(31^8 ≈ 8.5천억 가지)
const FAIL_LIMIT = 40, FAIL_WINDOW_S = 600;   // 10분 동안 틀린 코드가 40번 넘으면 잠시 막음(무작위 대입 방지)

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('xfer');
  if (!sh) { sh = ss.insertSheet('xfer'); sh.getRange('A:B').setNumberFormat('@'); sh.appendRow(['code', 'data', 'createdAt']); }
  return sh;
}
function purge_(sh) {   // 2시간 지난 줄을 지웁니다
  const n = sh.getLastRow(); if (n < 2) return;
  const t = sh.getRange(2, 3, n - 1, 1).getValues(), now = Date.now();
  for (let i = t.length - 1; i >= 0; i--) if (now - Number(t[i][0]) > TTL_MS) sh.deleteRow(i + 2);
}
function newCode_(sh) {
  const used = new Set(sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : []);
  for (let k = 0; k < 20; k++) {
    let c = ''; for (let i = 0; i < CODE_LEN; i++) c += ALPHA[Math.floor(Math.random() * ALPHA.length)];
    if (!used.has(c)) return c;
  }
  return null;
}
// 이용 기록: 통계 시트와 같은 방식(한 번에 한 줄). 기록 내용은 저장하지 않고, 통계를 켠 사람(익명 번호가 있는 요청)만 남깁니다.
function logUse_(req, what) {
  try {
    const aid = String(req.aid || ''); if (!/^[0-9a-f]{24}$/.test(aid)) return;
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName('이용');
    if (!sh) { sh = ss.insertSheet('이용'); sh.appendRow(['받은 시각', '종류', '접속한 곳', '게임 버전', '언어', '익명 번호']); }
    if (sh.getLastRow() > LOG_MAX_ROWS) return;
    const c = v => String(v || '').slice(0, 40);
    sh.appendRow([new Date(), what, c(req.platform), c(req.ver), c(req.lang), aid]);
  } catch (err) { /* 기록 실패가 옮기기를 막지 않게 */ }
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (err) { return out_({ ok: false, err: 'busy' }); }
  try {
    let req; try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, err: 'bad' }); }
    const sh = sheet_(); purge_(sh);
    if (req.kind === 'xput') {
      const data = String(req.data || '');
      if (data.indexOf('CH1:') !== 0 || data.length > MAX_LEN) return out_({ ok: false, err: 'bad' });
      if (sh.getLastRow() - 1 >= MAX_ROWS) return out_({ ok: false, err: 'full' });
      const code = newCode_(sh); if (!code) return out_({ ok: false, err: 'busy' });
      sh.appendRow([code, data, Date.now()]);
      logUse_(req, '만들기');
      return out_({ ok: true, code: code, ttl: TTL_MS / 1000 });
    }
    if (req.kind === 'xget') {
      const cache = CacheService.getScriptCache(), fails = Number(cache.get('fails') || 0);
      if (fails >= FAIL_LIMIT) { logUse_(req, '받기 막힘'); return out_({ ok: false, err: 'locked' }); }
      const code = String(req.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const n = sh.getLastRow();
      if (code.length === CODE_LEN && n > 1) {
        const v = sh.getRange(2, 1, n - 1, 2).getValues();
        for (let i = 0; i < v.length; i++) if (String(v[i][0]) === code) { logUse_(req, '받기 성공'); return out_({ ok: true, data: String(v[i][1]) }); }
      }
      cache.put('fails', String(fails + 1), FAIL_WINDOW_S);
      logUse_(req, '받기 실패');
      return out_({ ok: false, err: 'notfound' });
    }
    return out_({ ok: false, err: 'bad' });
  } finally { lock.releaseLock(); }
}
function doGet() { return out_({ ok: true, what: 'canyonhold-xfer' }); }

// 한 번만 실행: 1시간마다 오래된 기록을 지우는 정리 작업을 만듭니다.
function setup() {
  for (const t of ScriptApp.getProjectTriggers()) if (t.getHandlerFunction() === 'cleanup') ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger('cleanup').timeBased().everyHours(1).create();
  sheet_();
}
function cleanup() { const lock = LockService.getScriptLock(); lock.waitLock(8000); try { purge_(sheet_()); } finally { lock.releaseLock(); } }
