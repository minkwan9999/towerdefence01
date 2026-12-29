/**
 * 협곡 방어전 의견함: 게임이 보낸 의견을 이 스프레드시트에 한 줄씩 저장합니다.
 * 쓰기 전용입니다. 이 주소로는 저장된 의견을 읽을 수 없습니다.
 * @OnlyCurrentDoc
 */
var SHEET_NAME = '의견';
var HEAD = ['받은 시각', '종류', '내용', '접속한 곳', '게임 버전', '언어', '화면', '접속 주소', '번호', '처리 상태', '메모'];
var TYPES = { bug: '버그', complaint: '불편', request: '요청', etc: '기타' };
var PLATFORMS = { toss: '앱인토스', googleplay: '구글플레이', itch: 'itch.io', web: '웹(그 밖)' };
var STATS_SHEET = '통계';
var STATS_HEAD = ['받은 시각', '난이도', '모드', '접속한 곳', '게임 버전', '언어', '번호', '익명 번호'];
var FAIL_SHEET = '실패';
var FAIL_HEAD = ['받은 시각', '난이도', '모드', '맵', '도달 웨이브', '버틴 시간(초)', '접속한 곳', '게임 버전', '언어', '익명 번호', '번호'];
var MAPS = { canyon: '협곡', snake: '뱀길', stairs: '계단', hook: '갈고리', zigzag: '지그재그' };
var DIFFS = { easy: '이지', normal: '노멀', hard: '하드', hell: '헬', crazy: '크레이지' };
var MODES = { basic: '기본', special: '특수' };
// 도전·폭주는 난이도 대신 단계 이름을 받습니다. 여기 없는 값은 저장하지 않습니다.
var STAGES = {
  chal: { name: '도전', list: {
    'ch:twin:LL': '쌍둥이 협곡 1단계', 'ch:twin:LS': '쌍둥이 협곡 2단계', 'ch:twin:SS': '쌍둥이 협곡 3단계', 'ch:twin:SL': '쌍둥이 협곡(짧은 길+긴 길)',
    'ch:maze': '가시덤불 미로 1단계', 'ch:maze2': '가시덤불 미로 2단계', 'ch:maze3': '가시덤불 미로 3단계',
    'ch:sw1': '스위치 길', 'ch:rad1': '방사형 요새', 'ch:rad2': '갈림길 요새', 'ch:wall1': '성벽 겹겹이',
    'ch:fort': '검은 요새 1단계', 'ch:fort2': '검은 요새 2단계', 'ch:fort3': '검은 요새 3단계',
    'ch:easy': '예전 도전 이지', 'ch:normal': '예전 도전 노멀', 'ch:hard': '예전 도전 하드', 'ch:hell': '예전 도전 헬', 'ch:crazy': '예전 도전 크레이지' } },
  rush: { name: '폭주', list: { rush1: '폭주 1단계', rush2: '폭주 2단계', rush3: '폭주 3단계' } }
};
/** [난이도 칸, 모드 칸]. 모르는 값이면 null */
function label_(d) {
  if (DIFFS.hasOwnProperty(d.diff) && MODES.hasOwnProperty(d.mode)) return [DIFFS[d.diff], MODES[d.mode]];
  if (STAGES.hasOwnProperty(d.mode) && STAGES[d.mode].list.hasOwnProperty(d.diff)) return [STAGES[d.mode].list[d.diff], STAGES[d.mode].name];
  return null;
}
var STATS_PER_DAY = 5000;   // 클리어 통계를 모든 사람을 합쳐 하루에 받는 수
var MAX_TEXT = 1000;     // 글자 수 (게임의 제한과 같게)
var PER_MINUTE = 20;     // 모든 사람을 합쳐 1분에 받는 수 (도배 방지)
var PER_DAY = 500;       // 모든 사람을 합쳐 하루에 받는 수

/** 처음 한 번 직접 실행: 시트와 제목 줄을 만듭니다. */
function setup() { getSheet_(); }

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEAD);
    sh.setFrozenRows(1);
    sh.setColumnWidth(3, 480);
    sh.getRange('C:C').setWrap(true);
  }
  return sh;
}

function getStatsSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(STATS_SHEET) || ss.insertSheet(STATS_SHEET);
  if (sh.getLastRow() === 0) { sh.appendRow(STATS_HEAD); sh.setFrozenRows(1); }
  else if (!sh.getRange('H1').getValue()) sh.getRange('H1').setValue(STATS_HEAD[7]);   // 예전에 만든 탭에는 익명 번호 칸 제목을 덧붙임
  return sh;
}

function getFailSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(FAIL_SHEET) || ss.insertSheet(FAIL_SHEET);
  if (sh.getLastRow() === 0) { sh.appendRow(FAIL_HEAD); sh.setFrozenRows(1); }
  return sh;
}

/** 익명 번호: 무작위 16진수 24자만 받고, 모양이 다르면 비워 둡니다. */
function aid_(v) { v = String(v || ''); return /^[0-9a-f]{24}$/.test(v) ? v : ''; }

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** 앞에 ' 를 붙여 항상 글자로 저장합니다. (=, + 로 시작하는 글이 수식으로 실행되지 않게) */
function asText_(v, max) { return "'" + String(v == null ? '' : v).slice(0, max); }

function doGet() { return reply_({ ok: true, service: 'canyonhold-feedback' }); }

function doPost(e) {
  var lock = null;
  try {
    var raw = e && e.postData && e.postData.contents;
    if (!raw || raw.length > 8000) return reply_({ ok: false, reason: 'size' });
    var d = JSON.parse(raw);
    if (d.kind === 'clear') return saveClear_(d);   // 익명 클리어 통계
    if (d.kind === 'fail') return saveFail_(d);     // 익명 실패 통계
    var text = String(d.text || '').trim();
    var id = String(d.id || '');
    if (text.length < 2 || text.length > MAX_TEXT) return reply_({ ok: false, reason: 'text' });
    if (!/^[a-z0-9-]{8,40}$/i.test(id)) return reply_({ ok: false, reason: 'id' });

    lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) { lock = null; return reply_({ ok: false, reason: 'busy' }); }

    var cache = CacheService.getScriptCache();
    if (cache.get('id:' + id)) return reply_({ ok: true, dup: true });   // 같은 글을 다시 보낸 경우

    var now = new Date();
    var minuteKey = 'm:' + Math.floor(now.getTime() / 60000);
    var inMinute = Number(cache.get(minuteKey) || 0);
    var props = PropertiesService.getScriptProperties();
    var day = Utilities.formatDate(now, 'Asia/Seoul', 'yyyy-MM-dd');
    var saved = String(props.getProperty('day') || '').split('|');
    var inDay = saved[0] === day ? Number(saved[1]) : 0;
    if (inMinute >= PER_MINUTE || inDay >= PER_DAY) return reply_({ ok: false, reason: 'rate' });

    getSheet_().appendRow([
      now,
      TYPES.hasOwnProperty(d.type) ? TYPES[d.type] : TYPES.etc,
      asText_(text, MAX_TEXT),
      PLATFORMS.hasOwnProperty(d.platform) ? PLATFORMS[d.platform] : PLATFORMS.web,
      asText_(d.ver, 30),
      asText_(d.lang, 8),
      asText_(d.screen, 30),
      asText_(d.host, 100),
      asText_(id, 40),
      '', ''
    ]);

    cache.put('id:' + id, '1', 21600);
    cache.put(minuteKey, String(inMinute + 1), 120);
    props.setProperty('day', day + '|' + (inDay + 1));
    return reply_({ ok: true });
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, reason: 'error' });
  } finally {
    if (lock) lock.releaseLock();
  }
}

/** 난이도를 처음 클리어했다는 익명 통계 한 줄을 '통계' 탭에 저장합니다. 이름·기기 번호·접속 주소는 받지 않습니다. */
function saveClear_(d) {
  var id = String(d.id || '');
  if (!/^[a-z0-9-]{8,40}$/i.test(id)) return reply_({ ok: false, reason: 'id' });
  var lab = label_(d); if (!lab) return reply_({ ok: false, reason: 'type' });
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reply_({ ok: false, reason: 'busy' });
  try {
    var cache = CacheService.getScriptCache();
    if (cache.get('id:' + id)) return reply_({ ok: true, dup: true });
    var props = PropertiesService.getScriptProperties();
    var now = new Date();
    var day = Utilities.formatDate(now, 'Asia/Seoul', 'yyyy-MM-dd');
    var saved = String(props.getProperty('sday') || '').split('|');
    var inDay = saved[0] === day ? Number(saved[1]) : 0;
    if (inDay >= STATS_PER_DAY) return reply_({ ok: false, reason: 'rate' });
    getStatsSheet_().appendRow([now, lab[0], lab[1], PLATFORMS.hasOwnProperty(d.platform) ? PLATFORMS[d.platform] : PLATFORMS.web, asText_(d.ver, 30), asText_(d.lang, 8), asText_(id, 40), asText_(aid_(d.aid), 24)]);
    cache.put('id:' + id, '1', 21600);
    props.setProperty('sday', day + '|' + (inDay + 1));
    return reply_({ ok: true });
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, reason: 'error' });
  } finally {
    lock.releaseLock();
  }
}

/** 한 판을 실패했다는 익명 기록 한 줄을 '실패' 탭에 저장합니다. 클리어와 같은 하루 한도(STATS_PER_DAY)를 함께 씁니다. */
function saveFail_(d) {
  var id = String(d.id || '');
  if (!/^[a-z0-9-]{8,40}$/i.test(id)) return reply_({ ok: false, reason: 'id' });
  var lab = label_(d), known = MAPS.hasOwnProperty(d.map);
  if (!lab || (!known && MODES.hasOwnProperty(d.mode))) return reply_({ ok: false, reason: 'type' });
  var wave = Math.max(0, Math.min(20, Math.floor(Number(d.wave) || 0)));
  var secs = Math.max(0, Math.min(36000, Math.floor(Number(d.time) || 0)));
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return reply_({ ok: false, reason: 'busy' });
  try {
    var cache = CacheService.getScriptCache();
    if (cache.get('id:' + id)) return reply_({ ok: true, dup: true });
    var props = PropertiesService.getScriptProperties();
    var now = new Date();
    var day = Utilities.formatDate(now, 'Asia/Seoul', 'yyyy-MM-dd');
    var saved = String(props.getProperty('sday') || '').split('|');
    var inDay = saved[0] === day ? Number(saved[1]) : 0;
    if (inDay >= STATS_PER_DAY) return reply_({ ok: false, reason: 'rate' });
    getFailSheet_().appendRow([now, lab[0], lab[1], known ? MAPS[d.map] : '-', wave, secs, PLATFORMS.hasOwnProperty(d.platform) ? PLATFORMS[d.platform] : PLATFORMS.web, asText_(d.ver, 30), asText_(d.lang, 8), asText_(aid_(d.aid), 24), asText_(id, 40)]);
    cache.put('id:' + id, '1', 21600);
    props.setProperty('sday', day + '|' + (inDay + 1));
    return reply_({ ok: true });
  } catch (err) {
    console.error(err);
    return reply_({ ok: false, reason: 'error' });
  } finally {
    lock.releaseLock();
  }
}

/**
 * 개발자용 통계 요약: Apps Script 편집기에서 이 함수(setupSummary)를 한 번 직접 실행하면
 * '요약' 탭에 표와 그래프가 만들어집니다. 수식이라 '통계' 탭에 줄이 쌓이면 저절로 갱신됩니다.
 * 시트를 열 수 있는 사람만 볼 수 있고, 게임이나 인터넷에는 아무것도 공개하지 않습니다.
 * 클리어 통계는 '기기마다 난이도·모드별 처음 한 번'만 쌓이므로, 줄 수 = 그 난이도를 클리어한 기기 수에 가깝습니다.
 */
function setupSummary() {
  getStatsSheet_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var old = ss.getSheetByName('요약');
  if (old) ss.deleteSheet(old);
  var sh = ss.insertSheet('요약', 0);
  var S = "'" + STATS_SHEET + "'!";
  sh.setColumnWidths(1, 1, 130); sh.setColumnWidths(2, 6, 90); sh.setColumnWidths(9, 1, 130); sh.setColumnWidths(10, 3, 90);

  sh.getRange('A1').setValue('협곡 방어전 클리어 통계').setFontSize(16).setFontWeight('bold');
  sh.getRange('A2').setValue('기기마다 난이도·모드별 처음 한 번만 쌓입니다. 숫자 ≈ 그 난이도를 클리어한 기기 수.').setFontColor('#666666');

  // 난이도별 (A4:E9)
  sh.getRange('A4:E4').setValues([['난이도', '기본 모드', '특수 모드', '합계', '이지 대비']]).setFontWeight('bold').setBackground('#eeeeee');
  var diffs = ['이지', '노멀', '하드', '헬', '크레이지'];
  for (var i = 0; i < diffs.length; i++) {
    var r = 5 + i;
    sh.getRange(r, 1).setValue(diffs[i]);
    sh.getRange(r, 2).setFormula('=COUNTIFS(' + S + '$B:$B,$A' + r + ',' + S + '$C:$C,"기본")');
    sh.getRange(r, 3).setFormula('=COUNTIFS(' + S + '$B:$B,$A' + r + ',' + S + '$C:$C,"특수")');
    sh.getRange(r, 4).setFormula('=B' + r + '+C' + r);
    sh.getRange(r, 5).setFormula('=IF($D$5=0,"",D' + r + '/$D$5)').setNumberFormat('0%');
  }
  sh.getRange('A10').setValue('전체 기록 수'); sh.getRange('D10').setFormula('=COUNTA(' + S + '$G$2:$G)').setFontWeight('bold');

  // 접속한 곳별 (A13:D17) : 합계와 크레이지
  sh.getRange('A12:D12').setValues([['접속한 곳', '클리어 기록', '크레이지 클리어', '크레이지 비율']]).setFontWeight('bold').setBackground('#eeeeee');
  var plats = ['앱인토스', '구글플레이', 'itch.io', '웹(그 밖)'];
  for (var p = 0; p < plats.length; p++) {
    var q = 13 + p;
    sh.getRange(q, 1).setValue(plats[p]);
    sh.getRange(q, 2).setFormula('=COUNTIFS(' + S + '$D:$D,$A' + q + ')');
    sh.getRange(q, 3).setFormula('=COUNTIFS(' + S + '$D:$D,$A' + q + ',' + S + '$B:$B,"크레이지")');
    sh.getRange(q, 4).setFormula('=IF(B' + q + '=0,"",C' + q + '/B' + q + ')').setNumberFormat('0%');
  }

  // 날짜별 최근 30일, 버전별
  sh.getRange('I4').setValue('날짜별 새 클리어 (최근 30일)').setFontWeight('bold');
  sh.getRange('I5').setFormula('=IFERROR(QUERY(' + S + '$A:$G,"select toDate(A), count(G) where G is not null group by toDate(A) order by toDate(A) desc limit 30 label toDate(A) \'날짜\', count(G) \'새 클리어\'",1),"아직 데이터가 없어요")');
  sh.getRange('I:I').setNumberFormat('yyyy-mm-dd');
  sh.getRange('A20').setValue('버전별 기록').setFontWeight('bold');
  sh.getRange('A21').setFormula('=IFERROR(QUERY(' + S + '$A:$G,"select E, count(G) where G is not null group by E order by count(G) desc label E \'게임 버전\', count(G) \'기록\'",1),"아직 데이터가 없어요")');

  // 그래프
  sh.insertChart(sh.newChart().setChartType(Charts.ChartType.COLUMN).addRange(sh.getRange('A4:C9')).setOption('title', '난이도별 클리어 (기본·특수)').setOption('isStacked', true).setOption('legend', { position: 'bottom' }).setPosition(4, 12, 0, 0).build());
  sh.insertChart(sh.newChart().setChartType(Charts.ChartType.BAR).addRange(sh.getRange('A12:C16')).setOption('title', '접속한 곳별 (전체 · 크레이지)').setOption('legend', { position: 'bottom' }).setPosition(24, 12, 0, 0).build());

  // 실패 통계(A40부터): 난이도별 도전·클리어율(익명 번호 기준), 실패 횟수, 평균 도달 웨이브
  getFailSheet_();
  var F = "'" + FAIL_SHEET + "'!";
  sh.setColumnWidths(2, 6, 100);
  sh.getRange('A40').setValue('난이도별 도전 · 실패 (익명 번호 기준)').setFontWeight('bold');
  sh.getRange('A41:G41').setValues([['난이도', '도전한 사람', '클리어한 사람', '클리어율', '실패 판 수', '평균 도달 웨이브', '실패 판 평균 버틴 시간(초)']]).setFontWeight('bold').setBackground('#eeeeee').setWrap(true);
  for (var j = 0; j < diffs.length; j++) {
    var u = 42 + j;
    sh.getRange(u, 1).setValue(diffs[j]);
    sh.getRange(u, 2).setFormula('=IFERROR(ROWS(UNIQUE(FILTER({' + F + '$J$2:$J;' + S + '$H$2:$H},{' + F + '$B$2:$B;' + S + '$B$2:$B}=$A' + u + ',{' + F + '$J$2:$J;' + S + '$H$2:$H}<>""))),0)');
    sh.getRange(u, 3).setFormula('=IFERROR(ROWS(UNIQUE(FILTER(' + S + '$H$2:$H,' + S + '$B$2:$B=$A' + u + ',' + S + '$H$2:$H<>""))),0)');
    sh.getRange(u, 4).setFormula('=IF(B' + u + '=0,"",C' + u + '/B' + u + ')').setNumberFormat('0%');
    sh.getRange(u, 5).setFormula('=COUNTIFS(' + F + '$B:$B,$A' + u + ')');
    sh.getRange(u, 6).setFormula('=IFERROR(AVERAGEIFS(' + F + '$E:$E,' + F + '$B:$B,$A' + u + '),"")').setNumberFormat('0.0');
    sh.getRange(u, 7).setFormula('=IFERROR(AVERAGEIFS(' + F + '$F:$F,' + F + '$B:$B,$A' + u + '),"")').setNumberFormat('0');
  }
  sh.getRange('A47').setValue('전체 유저(익명 번호)'); sh.getRange('B47').setFormula('=IFERROR(ROWS(UNIQUE(FILTER({' + F + '$J$2:$J;' + S + '$H$2:$H},{' + F + '$J$2:$J;' + S + '$H$2:$H}<>""))),0)').setFontWeight('bold');
  sh.getRange('A49').setValue('웨이브별 실패 판 수 (어디서 무너지나)').setFontWeight('bold');
  sh.getRange('A50:F50').setValues([['웨이브', '이지', '노멀', '하드', '헬', '크레이지']]).setFontWeight('bold').setBackground('#eeeeee');
  for (var w = 1; w <= 20; w++) {
    var y = 50 + w;
    sh.getRange(y, 1).setValue(w);
    for (var c = 0; c < 5; c++) sh.getRange(y, 2 + c).setFormula('=COUNTIFS(' + F + '$B:$B,"' + diffs[c] + '",' + F + '$E:$E,$A' + y + ')');
  }
  sh.insertChart(sh.newChart().setChartType(Charts.ChartType.COLUMN).addRange(sh.getRange('A50:F70')).setOption('title', '웨이브별 실패 (난이도별)').setOption('legend', { position: 'bottom' }).setPosition(44, 12, 0, 0).build());
  SpreadsheetApp.flush();
}
