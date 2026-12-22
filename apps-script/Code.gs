/**
 * 구미송림교회 홈페이지 백엔드 (구글 Apps Script)
 *
 * 1) 로그인 — 구미은혜로교회(gmgc.kr)와 같은 방식
 *  - 일반: 휴대폰 뒷자리 4자리 + 처음 한 번 이름 등록
 *  - 관리자: 스크립트 속성 ADMIN_PASSWORD 에 넣은 비밀번호
 * 2) 다음세대 부서 게시판 (영아부·주일학교·중고등부·청년부)
 *  - 읽기: 누구나 / 쓰기: 로그인한 분 / 삭제: 쓴 분 또는 관리자
 *  - 사진은 구글 드라이브 '구미송림교회 게시판 사진' 폴더에 저장됩니다.
 * 3) 부서 소개(목적·올해의 특징·담당) — 관리자만 고칠 수 있습니다.
 *
 * 설치
 *  1. script.google.com 에서 새 프로젝트를 만들고 이 파일 내용을 붙여 넣습니다.
 *  2. 함수 목록에서 setup 을 골라 실행합니다(권한 허용).
 *     구글 드라이브에 '구미송림교회 회원 데이터' 시트와 '구미송림교회 게시판 사진' 폴더가 생깁니다.
 *     (예전에 setup 을 실행했다면, 코드를 바꾼 뒤 setupBoards 만 한 번 실행하세요.)
 *  3. 프로젝트 설정 → 스크립트 속성에서 ADMIN_PASSWORD 값을 원하는 관리자 비밀번호로 바꿉니다.
 *     (4자리가 아니라 길고 맞히기 어려운 비밀번호를 쓰세요.)
 *  4. 배포 → 새 배포 → 유형: 웹 앱, 실행 사용자: 나, 액세스 권한: 모든 사용자
 *  5. 나온 웹 앱 URL 을 index.html 의 API_URL 에 넣습니다.
 *
 * 비밀번호는 시트에 그대로 저장하지 않고, 비밀 소금값(SALT)을 섞은 해시로만 저장합니다.
 */

const SHEET_NAME = 'members';
const HEAD = ['key', 'name', 'createdAt', 'lastLogin', 'loginCount'];
const POSTS = 'posts', POST_HEAD = ['id', 'board', 'title', 'body', 'author', 'authorKey', 'images', 'createdAt'];
const INFO = 'deptinfo', INFO_HEAD = ['dept', 'purpose', 'features', 'staff', 'updatedAt'];
const BOARDS = ['infant', 'kids', 'youth', 'young'];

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
  setupBoards();
  Logger.log('시트: ' + ss.getUrl());
  Logger.log('스크립트 속성 ADMIN_PASSWORD 를 꼭 바꿔 주세요.');
}

/** 게시판 탭과 사진 폴더를 만듭니다. (이미 있으면 그대로 둡니다) */
function setupBoards() {
  const ss = SpreadsheetApp.openById(props_().SHEET_ID);
  [[POSTS, POST_HEAD], [INFO, INFO_HEAD]].forEach(([name, head]) => {
    if (ss.getSheetByName(name)) return;
    const sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    sh.setFrozenRows(1);
  });
  if (!props_().FOLDER_ID) {
    const f = DriveApp.createFolder('구미송림교회 게시판 사진');
    PropertiesService.getScriptProperties().setProperty('FOLDER_ID', f.getId());
  }
}

function doGet(e) {
  const q = (e && e.parameter) || {};
  try {
    if (q.action === 'board') return json_(listPosts_(q.board));
    if (q.action === 'info') return json_(getInfo_(q.dept));
  } catch (err) {
    return json_({ ok: false, error: '불러오지 못했습니다.' });
  }
  return json_({ ok: true, service: 'songrim' });
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents || '{}'); } catch (err) { return json_({ ok: false, error: '잘못된 요청입니다.' }); }
  try {
    if (d.action === 'check') return json_(check_(d));
    if (d.action === 'login') return json_(login_(d));
    if (d.action === 'post') return json_(createPost_(d));
    if (d.action === 'delete') return json_(deletePost_(d));
    if (d.action === 'setinfo') return json_(setInfo_(d));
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

/* ───── 부서 게시판 ───── */
function listPosts_(board) {
  if (BOARDS.indexOf(board) < 0) return { ok: false, error: '없는 게시판입니다.' };
  const sh = tab_(POSTS);
  const n = sh.getLastRow() - 1;
  const rows = n > 0 ? sh.getRange(2, 1, n, POST_HEAD.length).getValues() : [];
  const posts = rows.filter(r => r[1] === board).map(r => ({
    id: String(r[0]), title: r[2], body: r[3], author: r[4],
    images: safeJSON_(r[6]), createdAt: new Date(r[7]).getTime()
  })).sort((a, b) => b.createdAt - a.createdAt);
  return { ok: true, posts: posts };
}

function createPost_(d) {
  if (BOARDS.indexOf(d.board) < 0) return { ok: false, error: '없는 게시판입니다.' };
  const who = whoIs_(d);
  if (!who) return { ok: false, error: '로그인한 분만 글을 쓸 수 있습니다. 다시 로그인해 주세요.' };
  const title = clip_(d.title, 100).trim(), body = clip_(d.body, 5000).trim();
  if (!title || !body) return { ok: false, error: '제목과 내용을 써 주세요.' };
  const images = (Array.isArray(d.images) ? d.images : []).slice(0, 4).map(saveImage_).filter(Boolean);
  const post = { id: Utilities.getUuid(), title: title, body: body, author: who.name, images: images, createdAt: Date.now() };
  tab_(POSTS).appendRow([post.id, d.board, title, body, who.name, who.key, JSON.stringify(images), new Date(post.createdAt)]);
  return { ok: true, post: post };
}

function deletePost_(d) {
  const who = whoIs_(d);
  if (!who) return { ok: false, error: '다시 로그인해 주세요.' };
  const sh = tab_(POSTS);
  const n = sh.getLastRow() - 1;
  const rows = n > 0 ? sh.getRange(2, 1, n, POST_HEAD.length).getValues() : [];
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0]) !== String(d.id) || rows[i][1] !== d.board) continue;
    if (!who.admin && rows[i][5] !== who.key) return { ok: false, error: '쓴 분이나 관리자만 지울 수 있습니다.' };
    safeJSON_(rows[i][6]).forEach(url => {
      const m = /id=([\w-]+)/.exec(url);
      if (m) try { DriveApp.getFileById(m[1]).setTrashed(true); } catch (e) {}
    });
    sh.deleteRow(i + 2);
    return { ok: true };
  }
  return { ok: false, error: '글을 찾지 못했습니다.' };
}

/* ───── 부서 소개 ───── */
function getInfo_(dept) {
  if (BOARDS.indexOf(dept) < 0) return { ok: false };
  const row = findInfo_(dept);
  if (!row) return { ok: true, info: null };
  return { ok: true, info: { purpose: row.v[1], features: safeJSON_(row.v[2]), staff: row.v[3] } };
}

function setInfo_(d) {
  if (BOARDS.indexOf(d.dept) < 0) return { ok: false, error: '없는 부서입니다.' };
  if (!isAdmin_(d.adminPassword)) return { ok: false, error: '관리자만 고칠 수 있습니다.' };
  const sh = tab_(INFO), row = findInfo_(d.dept);
  const cur = row ? { purpose: row.v[1], features: safeJSON_(row.v[2]), staff: row.v[3] } : { purpose: '', features: [], staff: '' };
  if (d.purpose != null) cur.purpose = clip_(d.purpose, 2000);
  if (Array.isArray(d.features)) cur.features = d.features.slice(0, 20).map(x => clip_(x, 200));
  if (d.staff != null) cur.staff = clip_(d.staff, 120);
  const vals = [d.dept, cur.purpose, JSON.stringify(cur.features), cur.staff, new Date()];
  if (row) sh.getRange(row.r, 1, 1, vals.length).setValues([vals]); else sh.appendRow(vals);
  return { ok: true, info: cur };
}

function findInfo_(dept) {
  const sh = tab_(INFO);
  const n = sh.getLastRow() - 1;
  const rows = n > 0 ? sh.getRange(2, 1, n, INFO_HEAD.length).getValues() : [];
  for (let i = 0; i < rows.length; i++) if (rows[i][0] === dept) return { r: i + 2, v: rows[i] };
  return null;
}

/* 누가 썼는지 확인: 관리자 비밀번호 또는 등록된 (비밀번호+이름) */
function whoIs_(d) {
  if (d.adminPassword && isAdmin_(d.adminPassword)) return { admin: true, name: '관리자', key: 'admin' };
  const pw = String(d.password || '').trim(), name = String(d.name || '').trim();
  if (pw.length < 4 || !name) return null;
  const key = hash_(pw);
  const sh = sheet_();
  const n = sh.getLastRow() - 1;
  const rows = n > 0 ? sh.getRange(2, 1, n, 2).getValues() : [];
  const hit = rows.find(r => r[0] === key && norm_(r[1]) === norm_(name));
  return hit ? { admin: false, name: hit[1], key: key + ':' + norm_(hit[1]) } : null;
}

function isAdmin_(pw) {
  if (tooMany_('adm')) return false;
  const admin = props_().ADMIN_PASSWORD;
  const ok = !!admin && admin.indexOf('CHANGE_ME_') !== 0 && String(pw || '') === admin;
  if (!ok && pw) countFail_('adm');
  return ok;
}

/* 사진(data:image/jpeg;base64,...)을 드라이브에 저장하고 볼 수 있는 주소를 돌려줍니다 */
function saveImage_(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 5 * 1024 * 1024) return null;
  if (!props_().FOLDER_ID) setupBoards();
  const file = DriveApp.getFolderById(props_().FOLDER_ID)
    .createFile(Utilities.newBlob(bytes, m[1], 'board-' + Date.now() + '.jpg'));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?sz=w1600&id=' + file.getId();
}

function tab_(name) {
  let sh = SpreadsheetApp.openById(props_().SHEET_ID).getSheetByName(name);
  if (!sh) { setupBoards(); sh = SpreadsheetApp.openById(props_().SHEET_ID).getSheetByName(name); }
  return sh;
}
function safeJSON_(s) { try { const v = JSON.parse(s || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function clip_(s, n) { return String(s == null ? '' : s).slice(0, n); }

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
