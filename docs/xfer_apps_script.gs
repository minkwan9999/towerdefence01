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

// ---- 자동 백업: 복구 코드(12자리, 게임이 무작위로 만듦) 하나에 최신 기록 한 줄. 마지막으로 올린 뒤 1년이 지나면 지웁니다.
const BK_LEN = 12, BK_MAX_ROWS = 3000, BK_TTL_MS = 365 * 24 * 60 * 60 * 1000, BK_FAIL_LIMIT = 200;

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
function bkSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName('backup');
  if (!sh) { sh = ss.insertSheet('backup'); sh.getRange('A:B').setNumberFormat('@'); sh.getRange('D:D').setNumberFormat('@'); sh.appendRow(['code', 'data', 'rev', 'dev', 'updatedAt']); }
  return sh;
}
function bkFind_(sh, code) {   // 줄 번호(없으면 0)
  const n = sh.getLastRow(); if (n < 2) return 0;
  const v = sh.getRange(2, 1, n - 1, 1).getValues();
  for (let i = 0; i < v.length; i++) if (String(v[i][0]) === code) return i + 2;
  return 0;
}
function bkPurge_(sh, ttl) {
  const n = sh.getLastRow(); if (n < 2) return;
  const t = sh.getRange(2, 5, n - 1, 1).getValues(), now = Date.now();
  for (let i = t.length - 1; i >= 0; i--) if (now - Number(t[i][0]) > (ttl || BK_TTL_MS)) sh.deleteRow(i + 2);
}
// ---- 자동 백업 v2(암호화): 게임이 복구 코드로 기록을 잠가서(AES-GCM) 올립니다. 서버에는 코드가 오지 않고,
// 코드로 계산한 확인용 번호도 한 번 더 해시해서 저장하므로 시트만 봐서는 내용을 읽거나 기록을 받을 수 없습니다.
// backup2: 최신 한 벌 · history2: 이전 기록(하루에 한 벌, 최대 7벌, 30일)
const B2_MAX_LEN = 45000, H2_KEEP = 7, H2_GAP_MS = 24 * 60 * 60 * 1000, H2_TTL_MS = 30 * 24 * 60 * 60 * 1000;
function b2Sheet_(name, head) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.getRange('A:B').setNumberFormat('@'); sh.getRange('D:D').setNumberFormat(name === 'backup2' ? '@' : '0'); sh.appendRow(head); }
  return sh;
}
const b2Main_ = () => b2Sheet_('backup2', ['idHash', 'data', 'rev', 'dev', 'updatedAt']);
const b2Hist_ = () => b2Sheet_('history2', ['idHash', 'data', 'rev', 'at', 'savedAt']);
function b2Hash_(id) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, id).map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); }
function h2Rows_(sh, key) {   // 이 사람의 이전 기록이 있는 줄 번호들(오래된 것부터)
  const n = sh.getLastRow(); if (n < 2) return [];
  return sh.getRange(2, 1, n - 1, 1).getValues().map((v, i) => String(v[0]) === key ? i + 2 : 0).filter(Boolean);
}
function backup2_(req) {
  if (!/^[0-9a-f]{32}$/.test(String(req.id || ''))) return { ok: false, err: 'bad' };
  const key = b2Hash_(req.id), sh = b2Main_(), row = bkFind_(sh, key), cur = row ? sh.getRange(row, 1, 1, 5).getValues()[0] : null;
  if (req.kind === 'b2get') return cur ? { ok: true, data: String(cur[1]), rev: Number(cur[2]), at: Number(cur[4]) } : { ok: false, err: 'notfound' };
  const hs = b2Hist_();
  if (req.kind === 'b2hist') return { ok: true, list: h2Rows_(hs, key).map(i => hs.getRange(i, 1, 1, 5).getValues()[0]).map(v => ({ data: String(v[1]), rev: Number(v[2]), at: Number(v[3]) })) };
  const dev = String(req.dev || '').replace(/[^0-9a-f]/g, '').slice(0, 16), now = Date.now();
  const mine = !cur || (dev && String(cur[3]) === dev) || Number(cur[2]) === Number(req.rev);
  if (req.kind === 'b2del') { if (mine) { if (row) sh.deleteRow(row); for (const i of h2Rows_(hs, key).reverse()) hs.deleteRow(i); } return { ok: true }; }
  const data = String(req.data || '');
  if (!dev || data.length > B2_MAX_LEN || !/^CH2:[A-Za-z0-9+\/=]+$/.test(data)) return { ok: false, err: 'bad' };
  if (!mine) return { ok: false, err: 'conflict' };
  if (!row && sh.getLastRow() - 1 >= BK_MAX_ROWS) return { ok: false, err: 'full' };
  if (cur) {   // 덮어쓰기 전에 이전 기록 남기기: 하루에 한 번, 또는 다른 기기의 기록을 덮거나 게임이 요청(snap)할 때
    const h = h2Rows_(hs, key), last = h.length ? Number(hs.getRange(h[h.length - 1], 5, 1, 1).getValues()[0][0]) : 0;
    if (!last || now - last >= H2_GAP_MS || String(cur[3]) !== dev || req.snap) {
      hs.appendRow([key, String(cur[1]), Number(cur[2]), Number(cur[4]), now]);
      for (const i of h.slice(0, Math.max(0, h.length + 1 - H2_KEEP)).reverse()) hs.deleteRow(i);
    }
  }
  const rev = (cur ? Number(cur[2]) : Math.max(0, Math.floor(Number(req.rev)) || 0)) + 1, line = [key, data, rev, dev, now];
  if (row) sh.getRange(row, 1, 1, 5).setValues([line]); else sh.appendRow(line);
  return { ok: true, rev: rev };
}
// ---- 자동 백업 v1(1.1.36~1.1.38, 암호화 전): 새 게임이 v2 로 옮기면서 지웁니다.
// bput: 올리기 · bget: 되찾기 · bdel: 지우기.
// rev 는 올릴 때마다 1씩 늘어납니다. 다른 기기가 그 사이에 올렸으면(rev 도 dev 도 다르면) 덮어쓰지 않고 conflict 를 돌려줍니다.
function backup_(req) {
  const code = String(req.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== BK_LEN || code.split('').some(c => ALPHA.indexOf(c) < 0)) return { ok: false, err: 'notfound' };
  const sh = bkSheet_(), dev = String(req.dev || '').replace(/[^0-9a-f]/g, '').slice(0, 16);
  if (req.kind === 'bget') {
    const cache = CacheService.getScriptCache(), fails = Number(cache.get('bfails') || 0);
    if (fails >= BK_FAIL_LIMIT) return { ok: false, err: 'locked' };
    const row = bkFind_(sh, code);
    if (!row) { cache.put('bfails', String(fails + 1), FAIL_WINDOW_S); return { ok: false, err: 'notfound' }; }
    const v = sh.getRange(row, 1, 1, 5).getValues()[0];
    return { ok: true, data: String(v[1]), rev: Number(v[2]), at: Number(v[4]) };
  }
  const row = bkFind_(sh, code), cur = row ? sh.getRange(row, 1, 1, 5).getValues()[0] : null;
  const mine = !cur || (dev && String(cur[3]) === dev) || Number(cur[2]) === Number(req.rev);
  if (req.kind === 'bdel') { if (row && mine) sh.deleteRow(row); return { ok: true }; }
  const data = String(req.data || '');
  if (!dev || data.indexOf('CH1:') !== 0 || data.length > MAX_LEN) return { ok: false, err: 'bad' };
  if (!mine) return { ok: false, err: 'conflict' };
  if (!row && sh.getLastRow() - 1 >= BK_MAX_ROWS) return { ok: false, err: 'full' };
  const rev = (cur ? Number(cur[2]) : 0) + 1, line = [code, data, rev, dev, Date.now()];
  if (row) sh.getRange(row, 1, 1, 5).setValues([line]); else sh.appendRow(line);
  return { ok: true, rev: rev };
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (err) { return out_({ ok: false, err: 'busy' }); }
  try {
    let req; try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, err: 'bad' }); }
    if (/^b2(put|get|del|hist)$/.test(req.kind)) return out_(backup2_(req));
    if (req.kind === 'bput' || req.kind === 'bget' || req.kind === 'bdel') return out_(backup_(req));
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
function doGet() { return out_({ ok: true, what: 'canyonhold-xfer', backup: 2 }); }

// 한 번만 실행: 1시간마다 오래된 기록을 지우는 정리 작업을 만듭니다.
function setup() {
  for (const t of ScriptApp.getProjectTriggers()) if (t.getHandlerFunction() === 'cleanup') ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger('cleanup').timeBased().everyHours(1).create();
  sheet_();
}
function cleanup() { const lock = LockService.getScriptLock(); lock.waitLock(8000); try { purge_(sheet_()); bkPurge_(bkSheet_()); bkPurge_(b2Main_()); bkPurge_(b2Hist_(), H2_TTL_MS); } finally { lock.releaseLock(); } }
