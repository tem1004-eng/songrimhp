/**
 * 구미송림교회 홈페이지 로그인 백엔드 (구글 Apps Script)
 *
 * 구미은혜로교회(gmgc.kr)와 같은 로그인 방식입니다.
 *  - 일반: 휴대폰 뒷자리 4자리 + 처음 한 번 이름 등록
 *  - 관리자: 스크립트 속성 ADMIN_PASSWORD 에 넣은 비밀번호
 *
 * 설치
 *  1. script.google.com 에서 새 프로젝트를 만들고 이 파일 내용을 붙여 넣습니다.
 *  2. 함수 목록에서 setup 을 골라 실행합니다(권한 허용).
 *     구글 드라이브에 '구미송림교회 회원 데이터' 시트가 생깁니다.
 *  3. 프로젝트 설정 → 스크립트 속성에서 ADMIN_PASSWORD 값을 원하는 관리자 비밀번호로 바꿉니다.
 *     (4자리가 아니라 길고 맞히기 어려운 비밀번호를 쓰세요.)
 *  4. 배포 → 새 배포 → 유형: 웹 앱, 실행 사용자: 나, 액세스 권한: 모든 사용자
 *  5. 나온 웹 앱 URL 을 index.html 의 API_URL 에 넣습니다.
 *
 * 비밀번호는 시트에 그대로 저장하지 않고, 비밀 소금값(SALT)을 섞은 해시로만 저장합니다.
 */

const SHEET_NAME = 'members';
const HEAD = ['key', 'name', 'createdAt', 'lastLogin', 'loginCount'];

function setup() {
  const ss = SpreadsheetApp.create('구미송림교회 회원 데이터');
  const sh = ss.getSheets()[0];
  sh.setName(SHEET_NAME);
  sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]);
  sh.setFrozenRows(1);
  const props = PropertiesService.getScriptProperties();
  const cur = props.getProperties();
  props.setProperties({
    SHEET_ID: ss.getId(),
    SALT: cur.SALT || Utilities.getUuid(),
    ADMIN_PASSWORD: cur.ADMIN_PASSWORD || 'CHANGE_ME_' + Utilities.getUuid().slice(0, 8)
  });
  Logger.log('시트: ' + ss.getUrl());
  Logger.log('스크립트 속성 ADMIN_PASSWORD 를 꼭 바꿔 주세요.');
}

function doGet() {
  return json_({ ok: true, service: 'songrim-login' });
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents || '{}'); } catch (err) { return json_({ ok: false, error: '잘못된 요청입니다.' }); }
  try {
    if (d.action === 'check') return json_(check_(d));
    if (d.action === 'login') return json_(login_(d));
    return json_({ ok: false, error: '알 수 없는 요청입니다.' });
  } catch (err) {
    return json_({ ok: false, error: '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' });
  }
}

/** 관리자 비밀번호 확인: { adminPassword } → { ok, admin } */
function check_(d) {
  if (tooMany_('adm')) return { ok: false, error: '잠시 후 다시 시도해 주세요.' };
  const admin = props_().ADMIN_PASSWORD;
  const ok = !!admin && admin.indexOf('CHANGE_ME_') !== 0 && String(d.adminPassword || '') === admin;
  if (!ok) countFail_('adm');
  return { ok: true, admin: ok };
}

/**
 * 일반 로그인
 *  - { password }        → { ok, status: 'exists' | 'new' }   (이 비밀번호로 등록한 분이 있는지)
 *  - { password, name }  → { ok, name }                        (이름이 등록돼 있으면 로그인, 없으면 새로 등록)
 * 휴대폰 뒷자리는 여러 분이 같을 수 있으므로 비밀번호+이름을 한 사람으로 봅니다.
 */
function login_(d) {
  const pw = String(d.password || '').trim();
  if (pw.length < 4 || pw.length > 30) return { ok: false, error: '비밀번호는 4자 이상 입력해 주세요.' };
  const key = hash_(pw);
  const name = String(d.name || '').trim().slice(0, 40);
  const sh = sheet_();

  if (!name) {
    const exists = sh.getLastRow() > 1 &&
      sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().some(r => r[0] === key);
    return { ok: true, status: exists ? 'exists' : 'new' };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const now = new Date();
    const n = sh.getLastRow() - 1;
    const rows = n > 0 ? sh.getRange(2, 1, n, HEAD.length).getValues() : [];
    for (let i = 0; i < rows.length; i++) {
      if (rows[i][0] === key && norm_(rows[i][1]) === norm_(name)) {
        sh.getRange(i + 2, 4, 1, 2).setValues([[now, Number(rows[i][4] || 0) + 1]]);
        return { ok: true, name: rows[i][1] };
      }
    }
    sh.appendRow([key, name, now, now, 1]);
    return { ok: true, name: name };
  } finally {
    lock.releaseLock();
  }
}

/* 관리자 비밀번호를 계속 틀리면 10분 동안 막습니다. */
function tooMany_(k) {
  return Number(CacheService.getScriptCache().get('fail:' + k) || 0) >= 10;
}
function countFail_(k) {
  const c = CacheService.getScriptCache();
  c.put('fail:' + k, String(Number(c.get('fail:' + k) || 0) + 1), 600);
}

function norm_(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }

function hash_(pw) {
  const raw = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, props_().SALT + ':' + pw, Utilities.Charset.UTF_8);
  return Utilities.base64EncodeWebSafe(raw);
}

function props_() { return PropertiesService.getScriptProperties().getProperties(); }

function sheet_() {
  const sh = SpreadsheetApp.openById(props_().SHEET_ID).getSheetByName(SHEET_NAME);
  if (!sh) throw new Error('setup 을 먼저 실행해 주세요.');
  return sh;
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
