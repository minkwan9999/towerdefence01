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
const BK_END = Date.UTC(2027, 0, 25, 15);   // 복구 코드 방식 종료(한국 시각 2027-01-26 0시). 지나면 코드 백업을 받지 않고, 정리 작업이 시트의 코드 백업을 모두 지웁니다.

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
  if (!sh) { sh = ss.insertSheet(name); sh.getRange('A:B').setNumberFormat('@'); sh.getRange('D:D').setNumberFormat(/^history2$|^acctHist$/.test(name) ? '0' : '@'); sh.appendRow(head); }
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
  if (Date.now() > BK_END) return { ok: false, err: 'ended' };
  if (!/^[0-9a-f]{32}$/.test(String(req.id || ''))) return { ok: false, err: 'bad' };
  return store_(req.kind.slice(2), req, b2Hash_(req.id), b2Main_(), b2Hist_(), /^CH2:[A-Za-z0-9+\/=]+$/, false);
}
// 저장소 공통 처리. op: get · hist · put · del, key: 누구 기록인지, owner: 로그인한 본인이라 어느 기기에서든 지울 수 있음
function store_(op, req, key, sh, hs, form, owner) {
  const row = bkFind_(sh, key), cur = row ? sh.getRange(row, 1, 1, 5).getValues()[0] : null;
  if (op === 'get') return cur ? { ok: true, data: String(cur[1]), rev: Number(cur[2]), at: Number(cur[4]) } : { ok: false, err: 'notfound' };
  if (op === 'hist') return { ok: true, list: h2Rows_(hs, key).map(i => hs.getRange(i, 1, 1, 5).getValues()[0]).map(v => ({ data: String(v[1]), rev: Number(v[2]), at: Number(v[3]) })) };
  const dev = String(req.dev || '').replace(/[^0-9a-f]/g, '').slice(0, 16), now = Date.now();
  const mine = !cur || (dev && String(cur[3]) === dev) || Number(cur[2]) === Number(req.rev);
  if (op === 'del') { if (mine || owner) { if (row) sh.deleteRow(row); for (const i of h2Rows_(hs, key).reverse()) hs.deleteRow(i); } return { ok: true }; }
  const data = String(req.data || '');
  if (!dev || data.length > B2_MAX_LEN || !form.test(data)) return { ok: false, err: 'bad' };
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
// ---- 계정 저장(itch.io 로그인). 로그인 창(itch-login.html)이 받은 확인 번호를 여기서 itch.io 에 직접 확인해 유저 번호를 알아냅니다.
// 유저 번호는 이 스크립트만 아는 비밀값으로 변환(HMAC)해서 저장하고, itch.io 가 준 열쇠는 번호를 확인한 뒤 바로 취소하고 버립니다.
// acct: 최신 한 벌(1년) · acctHist: 이전 기록(하루 한 벌, 최대 7벌, 30일) · session: 로그인한 기기 표(해시, 계정마다 최근 10대, 1년)
const ITCH_CLIENT = 'ea39c0b88b8ea7fb1353389048db7bc7', ITCH_BACK = 'https://minkwan9999.github.io/towerdefence01/itch-login.html';
const LOGIN_LIMIT = 300, SES_KEEP = 10;
const acMain_ = () => b2Sheet_('acct', ['acctHash', 'data', 'rev', 'dev', 'updatedAt']);
const acHist_ = () => b2Sheet_('acctHist', ['acctHash', 'data', 'rev', 'at', 'savedAt']);
const acSes_ = () => b2Sheet_('session', ['tokenHash', 'acctHash', '-', '-', 'usedAt']);
const hex_ = bytes => bytes.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
function pepper_() {   // 처음 한 번 만들어 스크립트 속성에 보관. 바뀌면 모든 계정 기록을 못 찾게 되니 지우지 마세요
  const ps = PropertiesService.getScriptProperties(); let v = ps.getProperty('ACCT_PEPPER');
  if (!v) { v = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); ps.setProperty('ACCT_PEPPER', v); }
  return v;
}
function itchUser_(req) {   // 확인 번호 → itch.io 유저 번호. 잠금을 잡기 전에 부릅니다(바깥 접속이라 느림)
  const code = String(req.code || ''), ver = String(req.verifier || '');
  if (!code || code.length > 300 || !/^[A-Za-z0-9_-]{43,128}$/.test(ver)) return { err: 'bad' };
  const cache = CacheService.getScriptCache(), n = Number(cache.get('logins') || 0);
  if (n >= LOGIN_LIMIT) return { err: 'busy' };
  cache.put('logins', String(n + 1), FAIL_WINDOW_S);
  const call = (path, opt) => { const r = UrlFetchApp.fetch('https://api.itch.io' + path, Object.assign({ muteHttpExceptions: true }, opt)); return r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null; };
  try {
    const t = call('/oauth/token', { method: 'post', payload: { grant_type: 'authorization_code', code: code, code_verifier: ver, redirect_uri: ITCH_BACK, client_id: ITCH_CLIENT } });
    if (!t || !t.access_token) return { err: 'login' };
    const p = call('/profile', { headers: { Authorization: 'Bearer ' + t.access_token } });
    try { call('/oauth/revoke', { method: 'post', payload: { token: t.access_token, client_id: ITCH_CLIENT } }); } catch (err) { /* 취소 실패해도 열쇠는 어디에도 저장하지 않음 */ }
    const id = p && p.user && Number(p.user.id);
    return id > 0 ? { id: id } : { err: 'login' };
  } catch (err) { return { err: 'login' }; }
}
function acLogin_(id) {
  const key = hex_(Utilities.computeHmacSha256Signature('itch:' + id, pepper_())), tok = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''), sh = acSes_();
  if (sh.getLastRow() - 1 >= BK_MAX_ROWS * SES_KEEP) return { ok: false, err: 'full' };
  sh.appendRow([b2Hash_(tok), key, '', '', Date.now()]);
  const mine = acRows_(sh, key); for (const i of mine.slice(0, Math.max(0, mine.length - SES_KEEP)).reverse()) sh.deleteRow(i);
  return { ok: true, tok: tok };
}
function acRows_(sh, key) {
  const n = sh.getLastRow(); if (n < 2) return [];
  return sh.getRange(2, 2, n - 1, 1).getValues().map((v, i) => String(v[0]) === key ? i + 2 : 0).filter(Boolean);
}
function acct_(req) {
  const tok = String(req.tok || ''); if (!/^[0-9a-f]{64}$/.test(tok)) return { ok: false, err: 'auth' };
  const ses = acSes_(), row = bkFind_(ses, b2Hash_(tok)); if (!row) return { ok: false, err: 'auth' };
  const v = ses.getRange(row, 1, 1, 5).getValues()[0], key = String(v[1]);
  if (req.kind === 'aout') { ses.deleteRow(row); return { ok: true }; }   // 이 기기만 로그아웃(기록은 남음)
  if (Date.now() - Number(v[4]) > 24 * 60 * 60 * 1000) ses.getRange(row, 5, 1, 1).setValues([[Date.now()]]);
  const r = store_(req.kind.slice(1), req, key, acMain_(), acHist_(), /^CH1:[A-Za-z0-9+\/=]+$/, true);
  if (req.kind === 'adel') for (const i of acRows_(ses, key).reverse()) ses.deleteRow(i);   // 기록을 지우면 모든 기기에서 로그아웃
  return r;
}
// ---- 자동 백업 v1(1.1.36~1.1.38, 암호화 전): 새 게임이 v2 로 옮기면서 지웁니다.
// bput: 올리기 · bget: 되찾기 · bdel: 지우기.
// rev 는 올릴 때마다 1씩 늘어납니다. 다른 기기가 그 사이에 올렸으면(rev 도 dev 도 다르면) 덮어쓰지 않고 conflict 를 돌려줍니다.
function backup_(req) {
  if (Date.now() > BK_END) return { ok: false, err: 'ended' };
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
  let req; try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, err: 'bad' }); }
  if (!req || typeof req !== 'object') return out_({ ok: false, err: 'bad' });
  let who = null; if (req.kind === 'alogin') { who = itchUser_(req); if (who.err) return out_({ ok: false, err: who.err }); }
  const lock = LockService.getScriptLock();
  try { lock.waitLock(8000); } catch (err) { return out_({ ok: false, err: 'busy' }); }
  try {
    if (who) return out_(acLogin_(who.id));
    if (/^a(put|get|del|hist|out)$/.test(req.kind)) return out_(acct_(req));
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
function doGet() { return out_({ ok: true, what: 'canyonhold-xfer', backup: 2, acct: 1 }); }

// 한 번만 실행: 1시간마다 오래된 기록을 지우는 정리 작업을 만듭니다.
function setup() {
  for (const t of ScriptApp.getProjectTriggers()) if (t.getHandlerFunction() === 'cleanup') ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger('cleanup').timeBased().everyHours(1).create();
  sheet_();
}
function cleanup() {
  const lock = LockService.getScriptLock(); lock.waitLock(8000);
  try {
    purge_(sheet_());
    const ttl = Date.now() > BK_END ? -1 : 0;   // 코드 방식이 끝나면 코드 백업을 모두 지움
    bkPurge_(bkSheet_(), ttl); bkPurge_(b2Main_(), ttl); bkPurge_(b2Hist_(), ttl || H2_TTL_MS);
    bkPurge_(acMain_()); bkPurge_(acHist_(), H2_TTL_MS); bkPurge_(acSes_());
  } finally { lock.releaseLock(); }
}
// 새 권한(itch.io 접속)을 허용할 때 한 번 실행: 실행 기록에 401 이 나오면 정상입니다.
function allow() { pepper_(); console.log(UrlFetchApp.fetch('https://api.itch.io/profile', { muteHttpExceptions: true }).getResponseCode()); }
