/**
 * 구미송림교회 홈페이지 서버 (구글 Apps Script)
 *
 * 이 파일 하나로 홈페이지의 아래 기능이 모두 움직입니다.
 *  - 로그인: 휴대폰 뒷자리 4자리 + 처음 한 번 이름 등록 / 관리자 비밀번호
 *  - 회원 구분: 관리자(1·2·3관리자, 모두 같은 권한) · 중직자(사모·장로) · 담당자(기관·부서 회장·총무·서기) · 성도 · 방문자
 *      관리자·중직자 : 모든 게시판의 글을 고치고 지울 수 있음
 *      담당자       : 맡은 게시판의 글을 고치고 지울 수 있음 (부서 소개도 고칠 수 있음)
 *      성도         : 로그인한 모든 분. 글을 쓰고, 자기 글을 고치고 지울 수 있음
 *      방문자       : 로그인하지 않은 분. 읽기만
 *    중직자·담당자는 관리자가 홈페이지의 '회원 관리' 화면에서 정합니다.
 *  - 게시판: 다음세대 4개 부서, 제자양육 5개 과정, 공지사항, 주보, 교회 앨범, 자유 게시판, 찬양 나눔, 선교 소식, QT 은혜 나눔
 *  - 이달의 일정(목회 달력)
 *  - 부서 소개(목적·올해의 특징·담당)
 *  - 섬기는 사람들(교역자 · 장로 · 시무집사 · 권사): 관리자가 사진과 이름을 고치고 더할 수 있음
 *  - 답글(댓글): 모든 게시판의 글마다 로그인한 분이 답글을 달 수 있음 (이모티콘 포함)
 *  - 성경읽기 통독 기록 (bible.html: 읽은 장 · 이어읽기 자리를 회원별로 저장해 여러 기기에서 이어 읽기)
 * 자료는 구글 드라이브의 '구미송림교회 홈페이지 자료' 시트와
 * '구미송림교회 홈페이지 파일' 폴더(사진·주보 파일)에 저장됩니다.
 *
 * ───── 처음 한 번 설치하기 ─────
 *  1. 바로 아래 ADMINS 에 관리자 이름과 비밀번호를 적습니다. (비밀번호는 길고 맞히기 어렵게, 서로 다르게)
 *  2. 위쪽 함수 고르는 칸에서 setup 을 고르고 [실행] → 권한 검토 → 계정 선택
 *     → '고급' → '(안전하지 않음)으로 이동' → 허용
 *  3. [배포] → [새 배포] → 톱니바퀴에서 '웹 앱'
 *     → 실행 사용자: 나 / 액세스 권한: 모든 사용자 → [배포]
 *  4. 나온 '웹 앱 URL'(https://script.google.com/macros/s/.../exec)을 홈페이지 담당자에게 보내 주세요.
 *
 * 코드를 새로 바꿔 붙여 넣었을 때는 setup 을 한 번 더 실행한 뒤
 * [배포] → [배포 관리] → 연필 → 버전: 새 버전 → [배포] 하면 됩니다. (URL은 그대로)
 *
 * 비밀번호는 시트에 그대로 저장하지 않고, 비밀 소금값(SALT)을 섞은 해시로만 저장합니다.
 */

/* ───── 관리자 (2명) ─────
 * 이름과 비밀번호를 적고 setup 을 실행하면 등록됩니다. 글쓴이 자리에 이 이름이 나옵니다.
 *  - 이미 등록한 관리자는 password 를 '' 로 비워 두면 그대로 유지됩니다. (다시 적을 필요 없음)
 *  - 비밀번호를 바꾸려면 새 비밀번호를 적고 setup 실행
 *  - 관리자를 빼려면 password 에 '삭제' 라고 적고 setup 실행
 * 등록이 끝나면 보안을 위해 password 는 다시 '' 로 지우고 저장해 두세요. */
const ADMINS = [
  { name: 'admin',      password: '' },
  { name: '박상길목사', password: '' }   // 비밀번호: 휴대폰 뒷자리 4자리 + 1004 (예: 뒷자리가 5678이면 56781004)
];

/* 게시판별 글쓰기 권한: member = 로그인한 분, admin = 관리자만 */
const BOARDS = {
  infant: 'member', kids: 'member', youth: 'member', young: 'member',
  // 제자양육 과정 (course.html)
  newcomer: 'member', assurance: 'member', growth: 'member', disciple: 'member', minister: 'member',
  notice: 'admin', bulletin: 'admin', album: 'member', free: 'member',
  praise: 'member',   // 찬송가 듣기 (hymn.html): 유튜브 찬양 나눔
  mission: 'member',  // 국내·해외 선교 (mission.html): 선교소식지
  qt: 'member',       // 오늘의 QT (qt.html): 은혜 나눔
  newfam: 'member'    // 교회소식 → 새가족 앨범
};
const MAX_IMAGES = { album: 200, newfam: 200 };   // 그 밖의 게시판은 4장 (+ 주보 표지 1장)

const MEMBERS = 'members', MEMBER_HEAD = ['key', 'name', 'createdAt', 'lastLogin', 'loginCount', 'role', 'position', 'boards'];
const ROLES = { member: '성도', elder: '중직자', manager: '담당자' };
const POSTS = 'posts', POST_HEAD = ['id', 'board', 'title', 'body', 'author', 'authorKey', 'images', 'createdAt', 'files', 'updatedAt'];
const INFO = 'deptinfo', INFO_HEAD = ['dept', 'purpose', 'features', 'staff', 'updatedAt', 'photo', 'theme', 'focus'];
const EVENTS = 'events', EVENT_HEAD = ['id', 'start', 'end', 'time', 'title', 'place', 'cat', 'memo', 'createdAt'];
const PEOPLE = 'people', PEOPLE_HEAD = ['key', 'data', 'updatedAt'];
const COMMENTS = 'comments', COMMENT_HEAD = ['id', 'board', 'postId', 'body', 'author', 'authorKey', 'createdAt'];
const BIBLE = 'bible', BIBLE_HEAD = ['key', 'name', 'updatedAt', 'data1', 'data2', 'data3', 'data4'];
const TZ = 'Asia/Seoul';
const YT_CHANNEL = 'UCmUaO671PLcRWQmWs-qhLdg';   // 구미송림교회 유튜브 채널

/* ───────── 설치 ───────── */
function setup() {
  const props = PropertiesService.getScriptProperties();
  const cur = props.getProperties();
  let ss = null;
  if (cur.SHEET_ID) try { ss = SpreadsheetApp.openById(cur.SHEET_ID); } catch (e) {}
  if (!ss) ss = SpreadsheetApp.create('구미송림교회 홈페이지 자료');
  [[MEMBERS, MEMBER_HEAD], [POSTS, POST_HEAD], [INFO, INFO_HEAD], [EVENTS, EVENT_HEAD], [BIBLE, BIBLE_HEAD], [COMMENTS, COMMENT_HEAD], [PEOPLE, PEOPLE_HEAD]].forEach(([name, head], i) => {
    let sh = ss.getSheetByName(name);
    if (!sh && i === 0 && ss.getSheets().length === 1 && ss.getSheets()[0].getLastRow() === 0) sh = ss.getSheets()[0].setName(name);
    if (!sh) sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    sh.setFrozenRows(1);
  });
  ss.getSheetByName(EVENTS).getRange('B:C').setNumberFormat('@');
  let folderId = cur.FOLDER_ID;
  if (folderId) try { DriveApp.getFolderById(folderId); } catch (e) { folderId = ''; }
  if (!folderId) folderId = DriveApp.createFolder('구미송림교회 홈페이지 파일').getId();
  // 관리자 목록: 예전 한 명짜리(ADMIN_PASSWORD)는 첫 번째 관리자로 옮깁니다.
  let admins = safeJSON_(cur.ADMINS);
  if (!admins.length && cur.ADMIN_PASSWORD && cur.ADMIN_PASSWORD.indexOf('CHANGE_ME_') !== 0) admins = [{ name: (ADMINS[0] && ADMINS[0].name) || '관리자', pw: cur.ADMIN_PASSWORD }];
  ADMINS.forEach(a => {
    const name = String(a.name || '').trim(), pw = String(a.password || '').trim();
    if (!name || !pw) return;
    admins = admins.filter(x => x.name !== name && x.pw !== pw);
    if (pw !== '삭제') admins.push({ name: name, pw: pw });
  });
  // 비밀번호 없이 이름만 바꾼 경우: 같은 순서에 있던 관리자의 이름을 바꿉니다.
  ADMINS.forEach((a, i) => {
    const name = String(a.name || '').trim();
    if (name && !String(a.password || '').trim() && admins[i] && !admins.some(x => x.name === name)) admins[i].name = name;
  });
  props.setProperties({
    SHEET_ID: ss.getId(),
    FOLDER_ID: folderId,
    SALT: cur.SALT || Utilities.getUuid(),
    ADMINS: JSON.stringify(admins)
  });
  props.deleteProperty('ADMIN_PASSWORD');
  Logger.log('자료 시트: ' + ss.getUrl());
  Logger.log(admins.length
    ? '관리자 ' + admins.length + '명: ' + admins.map(a => a.name).join(', ') + '  (보안을 위해 ADMINS 의 password 는 다시 \'\' 로 지우고 저장해 두세요)'
    : '⚠ 관리자가 아직 없습니다. 맨 위 ADMINS 에 이름과 비밀번호를 적고 setup 을 다시 실행하세요.');
  Logger.log('설치 완료! 처음이면 [배포] → [새 배포] → 웹 앱, 이미 배포했다면 [배포] → [배포 관리] → 연필 → 버전: 새 버전 → [배포]');
}
/* 예전 이름 호환 */
function setupBoards() { setup(); }

/* ───────── 요청 받기 ───────── */
function doGet(e) {
  const q = (e && e.parameter) || {};
  try {
    if (q.action === 'board') return json_(listPosts_(q.board));
    if (q.action === 'info') return json_(getInfo_(q.dept));
    if (q.action === 'people') return json_(getPeople_());
    if (q.action === 'events') return json_(listEvents_(q.from, q.to));
    if (q.action === 'live') return json_(live_(q.ch));
  } catch (err) {
    return json_({ ok: false, error: '불러오지 못했습니다.' });
  }
  return json_({ ok: true, service: 'songrim' });
}

function doPost(e) {
  let d;
  try { d = JSON.parse(e.postData.contents || '{}'); } catch (err) { return json_({ ok: false, error: '잘못된 요청입니다.' }); }
  try {
    switch (d.action) {
      case 'check': return json_(check_(d));
      case 'login': return json_(login_(d));
      case 'upload': return json_(upload_(d));
      case 'post': return json_(createPost_(d));
      case 'delete': return json_(deletePost_(d));
      case 'edit': return json_(editPost_(d));
      case 'me': return json_(me_(d));
      case 'members': return json_(listMembers_(d));
      case 'setrole': return json_(setRole_(d));
      case 'setinfo': return json_(setInfo_(d));
      case 'setevent': return json_(setEvent_(d));
      case 'delevent': return json_(delEvent_(d));
      case 'setpeople': return json_(setPeople_(d));
      case 'comment': return json_(addComment_(d));
      case 'delcomment': return json_(delComment_(d));
      case 'bibleSave': return json_(bibleSave_(d));
      case 'bibleGet': return json_(bibleGet_(d));
    }
    return json_({ ok: false, error: '알 수 없는 요청입니다.' });
  } catch (err) {
    return json_({ ok: false, error: '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' });
  }
}

/* ───────── 로그인 ───────── */
/** 관리자 비밀번호 확인: { adminPassword } → { ok, admin } */
function check_(d) {
  if (tooMany_('adm')) return { ok: false, error: '잠시 후 다시 시도해 주세요.' };
  const name = adminName_(d.adminPassword);
  const rank = name ? adminNames_().indexOf(name) + 1 : 0;
  return { ok: true, admin: !!name, name: name || '', rank: rank };
}

/**
 * 일반 로그인
 *  - { password }        → { ok, status: 'exists' | 'new' }
 *  - { password, name }  → { ok, name }   (등록돼 있으면 로그인, 없으면 새로 등록)
 * 휴대폰 뒷자리는 여러 분이 같을 수 있으므로 비밀번호+이름을 한 사람으로 봅니다.
 */
function login_(d) {
  const pw = String(d.password || '').trim();
  if (pw.length < 4 || pw.length > 30) return { ok: false, error: '비밀번호는 4자 이상 입력해 주세요.' };
  const key = hash_(pw);
  const name = String(d.name || '').trim().slice(0, 40);
  const sh = tab_(MEMBERS);
  if (!name) {
    const exists = rows_(sh, 1).some(r => r[0] === key);
    return { ok: true, status: exists ? 'exists' : 'new' };
  }
  return locked_(() => {
    const now = new Date();
    const rows = rows_(sh, MEMBER_HEAD.length);
    for (let i = 0; i < rows.length; i++) {
      if (rows[i][0] === key && norm_(rows[i][1]) === norm_(name)) {
        sh.getRange(i + 2, 4, 1, 2).setValues([[now, Number(rows[i][4] || 0) + 1]]);
        return Object.assign({ ok: true, name: rows[i][1] }, roleOf_(rows[i]));
      }
    }
    sh.appendRow([key, name, now, now, 1, 'member', '', '[]']);
    return { ok: true, name: name, role: 'member', position: '', boards: [] };
  });
}

/* 누가 보냈는지 확인: 관리자 비밀번호 또는 등록된 (비밀번호+이름) */
function whoIs_(d) {
  const an = d.adminPassword ? adminName_(d.adminPassword) : '';
  if (an) return { admin: true, name: an, key: 'admin' };
  const pw = String(d.password || '').trim(), name = String(d.name || '').trim();
  if (pw.length < 4 || !name) return null;
  const key = hash_(pw);
  const hit = rows_(tab_(MEMBERS), MEMBER_HEAD.length).find(r => r[0] === key && norm_(r[1]) === norm_(name));
  return hit ? Object.assign({ admin: false, name: hit[1], key: key + ':' + norm_(hit[1]) }, roleOf_(hit)) : null;
}
function roleOf_(r) {
  const role = ROLES[r[5]] ? String(r[5]) : 'member';
  return { role: role, position: String(r[6] || ''), boards: role === 'manager' ? safeJSON_(r[7]) : [] };
}
/* 다른 분의 글을 고치고 지울 수 있는지: 관리자 · 중직자 · 그 게시판의 담당자 */
function canModerate_(who, board) {
  return !!who && (who.admin || who.role === 'elder' || (who.role === 'manager' && who.boards.indexOf(board) >= 0));
}
/* 지금 로그인한 분의 등급 다시 확인 */
function me_(d) {
  const who = whoIs_(d);
  if (!who) return { ok: false, error: '다시 로그인해 주세요.' };
  return { ok: true, name: who.name, role: who.admin ? 'admin' : who.role, position: who.position || '', boards: who.boards || [] };
}

/* ───────── 회원 관리 (관리자만) ───────── */
function listMembers_(d) {
  if (!isAdmin_(d.adminPassword)) return { ok: false, error: '관리자만 볼 수 있습니다.' };
  const t = v => v instanceof Date ? v.getTime() : (v ? new Date(v).getTime() : 0);
  const members = rows_(tab_(MEMBERS), MEMBER_HEAD.length).map((r, i) => Object.assign({
    id: i + 2, name: r[1], createdAt: t(r[2]), lastLogin: t(r[3]), loginCount: Number(r[4] || 0)
  }, roleOf_(r), { boards: safeJSON_(r[7]) }));
  // 성경통독 현황을 회원마다 붙입니다 (관리자 기록은 따로)
  const bible = bibleSummaries_();
  const rows = rows_(tab_(MEMBERS), MEMBER_HEAD.length);
  members.forEach((m, i) => { m.bible = bible[rows[i][0] + ':' + norm_(rows[i][1])] || null; });
  const admins = Object.keys(bible).filter(k => k.indexOf('adm:') === 0).map(k => Object.assign({ name: bible[k].name }, bible[k]));
  return { ok: true, members: members, boards: Object.keys(BOARDS), adminBible: admins };
}
function setRole_(d) {
  if (!isAdmin_(d.adminPassword)) return { ok: false, error: '관리자만 바꿀 수 있습니다.' };
  if (!ROLES[d.role]) return { ok: false, error: '없는 회원 구분입니다.' };
  const sh = tab_(MEMBERS), r = Number(d.id);
  return locked_(() => {
    if (!(r >= 2 && r <= sh.getLastRow())) return { ok: false, error: '회원을 찾지 못했습니다.' };
    const row = sh.getRange(r, 1, 1, MEMBER_HEAD.length).getValues()[0];
    if (norm_(row[1]) !== norm_(d.memberName)) return { ok: false, error: '회원 목록이 바뀌었습니다. 새로 고침 해 주세요.' };
    const boards = d.role === 'manager' ? (Array.isArray(d.boards) ? d.boards : []).filter(b => BOARDS[b]) : [];
    sh.getRange(r, 6, 1, 3).setValues([[d.role, clip_(d.position, 20), JSON.stringify(boards)]]);
    return { ok: true, member: { id: r, name: row[1], role: d.role, position: clip_(d.position, 20), boards: boards } };
  });
}

function isAdmin_(pw) { return !!adminName_(pw); }
/* 관리자 목록: 스크립트 속성에 직접 넣은 관리자 + setup 으로 등록한 관리자(ADMINS)
 *  - 1관리자: 속성 SUPER_NAME / SUPER_PASSWORD
 *  - 2관리자: 속성 ADMIN2_NAME / ADMIN2_PASSWORD
 *  - 3관리자: 속성 ADMIN3_NAME / ADMIN3_PASSWORD   (더 필요하면 ADMIN4_… ADMIN9_… 까지 같은 방법)
 *  관리자는 몇 번이든 모두 같은 권한입니다. (번호는 화면에 'N관리자'로 보이는 순서일 뿐)
 * (프로젝트 설정 → 스크립트 속성 → 속성 추가 에서 넣으면 바로 적용됩니다. 다시 배포하지 않아도 됩니다.) */
function adminList_() {
  const p = props_(), out = [];
  [['SUPER_NAME', 'SUPER_PASSWORD']].concat([2, 3, 4, 5, 6, 7, 8, 9].map(i => ['ADMIN' + i + '_NAME', 'ADMIN' + i + '_PASSWORD'])).forEach(([n, w]) => {
    const name = String(p[n] || '').trim(), pw = String(p[w] || '').trim();
    if (name && pw) out.push({ name: name, pw: pw });
  });
  return out.concat(safeJSON_(p.ADMINS));
}
/* 관리자 이름 순서(1관리자, 2관리자 …) */
function adminNames_() {
  const names = [];
  adminList_().forEach(a => { if (names.indexOf(a.name) < 0) names.push(a.name); });
  return names;
}
/* 관리자 비밀번호가 맞으면 그 관리자 이름, 아니면 '' */
function adminName_(pw) {
  if (!pw || tooMany_('adm')) return '';
  const hit = adminList_().find(a => a.pw && String(pw) === a.pw);
  if (!hit) countFail_('adm');
  return hit ? hit.name : '';
}

function canWrite_(board, d) {
  if (!BOARDS[board]) return { error: '없는 게시판입니다.' };
  const who = whoIs_(d);
  if (!who) return { error: '로그인한 분만 글을 쓸 수 있습니다. 다시 로그인해 주세요.' };
  if (BOARDS[board] === 'admin' && !who.admin) return { error: '이 게시판은 관리자만 글을 쓸 수 있습니다.' };
  return { who: who };
}

/* ───────── 파일 올리기 ─────────
 * { board, kind:'image'|'file', data:'data:...;base64,...', fileName } → { ok, url } 또는 { ok, file }
 * 사진이 많은 앨범은 한 장씩 먼저 올리고, 마지막에 post 로 글을 만듭니다. */
function upload_(d) {
  // 섬기는 사람들 사진은 관리자만 올립니다
  const c = d.board === 'people' ? (isAdmin_(d.adminPassword) ? {} : { error: '관리자만 올릴 수 있습니다.' }) : canWrite_(d.board, d);
  if (c.error) return { ok: false, error: c.error };
  if (d.kind === 'file') {
    const f = saveFile_(d.data, d.fileName);
    return f ? { ok: true, file: f } : { ok: false, error: '파일을 올리지 못했습니다. (25MB까지)' };
  }
  const url = saveImage_(d.data);
  return url ? { ok: true, url: url } : { ok: false, error: '사진을 올리지 못했습니다.' };
}

/* ───────── 게시판 ───────── */
function listPosts_(board) {
  if (!BOARDS[board]) return { ok: false, error: '없는 게시판입니다.' };
  const posts = rows_(tab_(POSTS), POST_HEAD.length).filter(r => r[1] === board).map(r => ({
    id: String(r[0]), title: r[2], body: r[3], author: r[4],
    images: safeJSON_(r[6]), files: safeJSON_(r[8]), createdAt: new Date(r[7]).getTime(),
    updatedAt: r[9] ? new Date(r[9]).getTime() : 0
  })).sort((a, b) => b.createdAt - a.createdAt);
  // 글마다 답글을 붙여 보냅니다 (오래된 답글부터)
  const byPost = {};
  rows_(tab_(COMMENTS), COMMENT_HEAD.length).filter(r => r[1] === board).forEach(r => {
    (byPost[r[2]] = byPost[r[2]] || []).push({ id: String(r[0]), body: r[3], author: r[4], createdAt: new Date(r[6]).getTime() });
  });
  posts.forEach(p => { p.comments = (byPost[p.id] || []).sort((a, b) => a.createdAt - b.createdAt); });
  return { ok: true, posts: posts };
}

function createPost_(d) {
  const c = canWrite_(d.board, d);
  if (c.error) return { ok: false, error: c.error };
  const title = clip_(d.title, 100).trim(), body = clip_(d.body, 10000).trim();
  if (!title) return { ok: false, error: '제목을 써 주세요.' };
  const max = MAX_IMAGES[d.board] || 5;
  const images = (Array.isArray(d.images) ? d.images : []).slice(0, max)
    .map(x => isOurImage_(x) ? x : saveImage_(x)).filter(Boolean);
  const files = (Array.isArray(d.files) ? d.files : []).slice(0, 5)
    .filter(f => f && /^[\w-]{10,}$/.test(String(f.id)))
    .map(f => ({ id: String(f.id), name: clip_(f.name, 120), size: Number(f.size) || 0, url: fileUrl_(f.id) }));
  if (!body && !images.length && !files.length) return { ok: false, error: '내용을 써 주세요.' };
  const post = { id: Utilities.getUuid(), title: title, body: body, author: c.who.name, images: images, files: files, createdAt: Date.now() };
  tab_(POSTS).appendRow([post.id, d.board, title, body, c.who.name, c.who.key, JSON.stringify(images), new Date(post.createdAt), JSON.stringify(files)]);
  return { ok: true, post: post };
}

function deletePost_(d) {
  const who = whoIs_(d);
  if (!who) return { ok: false, error: '다시 로그인해 주세요.' };
  const sh = tab_(POSTS);
  return locked_(() => {
    const rows = rows_(sh, POST_HEAD.length);
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) !== String(d.id) || rows[i][1] !== d.board) continue;
      if (rows[i][5] !== who.key && !canModerate_(who, d.board)) return { ok: false, error: '쓴 분이나 관리자·중직자·담당자만 지울 수 있습니다.' };
      const ids = safeJSON_(rows[i][6]).map(u => (/id=([\w-]+)/.exec(u) || [])[1])
        .concat(safeJSON_(rows[i][8]).map(f => f.id));
      ids.filter(Boolean).forEach(id => { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) {} });
      sh.deleteRow(i + 2);
      return { ok: true };
    }
    return { ok: false, error: '글을 찾지 못했습니다.' };
  });
}

/* ───────── 답글 ─────────
 * 로그인한 분은 누구나 모든 게시판의 글에 답글을 달 수 있습니다. (관리자만 글을 쓰는 공지·주보에도)
 * 지우기: 쓴 분 · 관리자 · 중직자 · 그 게시판 담당자 */
function addComment_(d) {
  const who = whoIs_(d);
  if (!who) return { ok: false, error: '로그인한 뒤에 답글을 달 수 있습니다.' };
  if (!BOARDS[d.board]) return { ok: false, error: '없는 게시판입니다.' };
  const body = clip_(d.body, 1000).trim();
  if (!body) return { ok: false, error: '답글을 써 주세요.' };
  const post = findRow_(tab_(POSTS), 2, d.postId);
  if (!post || post.v[1] !== d.board) return { ok: false, error: '글을 찾지 못했습니다.' };
  const c = { id: Utilities.getUuid(), body: body, author: who.name, createdAt: Date.now() };
  tab_(COMMENTS).appendRow([c.id, d.board, String(d.postId), body, who.name, who.key, new Date(c.createdAt)]);
  return { ok: true, comment: c };
}
function delComment_(d) {
  const who = whoIs_(d);
  if (!who) return { ok: false, error: '다시 로그인해 주세요.' };
  const sh = tab_(COMMENTS);
  return locked_(() => {
    const hit = findRow_(sh, COMMENT_HEAD.length, d.id);
    if (!hit || hit.v[1] !== d.board) return { ok: false, error: '답글을 찾지 못했습니다.' };
    if (hit.v[5] !== who.key && !canModerate_(who, d.board)) return { ok: false, error: '쓴 분이나 관리자·중직자·담당자만 지울 수 있습니다.' };
    sh.deleteRow(hit.r);
    return { ok: true };
  });
}

/* 글 고치기: 제목과 내용 (쓴 분 · 관리자 · 중직자 · 그 게시판 담당자) */
function editPost_(d) {
  const who = whoIs_(d);
  if (!who) return { ok: false, error: '다시 로그인해 주세요.' };
  const title = clip_(d.title, 100).trim(), body = clip_(d.body, 10000).trim();
  if (!title) return { ok: false, error: '제목을 써 주세요.' };
  const sh = tab_(POSTS);
  return locked_(() => {
    const rows = rows_(sh, POST_HEAD.length);
    for (let i = 0; i < rows.length; i++) {
      if (String(rows[i][0]) !== String(d.id) || rows[i][1] !== d.board) continue;
      if (rows[i][5] !== who.key && !canModerate_(who, d.board)) return { ok: false, error: '쓴 분이나 관리자·중직자·담당자만 고칠 수 있습니다.' };
      const now = new Date();
      sh.getRange(i + 2, 3, 1, 2).setValues([[title, body]]);
      sh.getRange(i + 2, 10).setValue(now);
      return { ok: true, title: title, body: body, updatedAt: now.getTime() };
    }
    return { ok: false, error: '글을 찾지 못했습니다.' };
  });
}

/* ───────── 부서 소개 ───────── */
function getInfo_(dept) {
  if (!BOARDS[dept]) return { ok: false };
  const row = findRow_(tab_(INFO), INFO_HEAD.length, dept);
  if (!row) return { ok: true, info: null };
  return { ok: true, info: infoOf_(row.v) };
}
// 소개 한 줄 → { 목적, 특징, 담당, 대표 사진(비우면 게시판 최근 사진), 분위기, 사진 위치 }
function infoOf_(v) {
  return { purpose: v[1], features: safeJSON_(v[2]), staff: v[3], photo: String(v[5] || ''), theme: String(v[6] || ''), focus: v[7] === '' || v[7] == null ? 50 : Number(v[7]) };
}

function setInfo_(d) {
  if (!BOARDS[d.dept]) return { ok: false, error: '없는 부서입니다.' };
  const who = whoIs_(d);
  // 관리자 · 중직자 · 이 게시판 담당자 (= 담당자 이상)
  if (!canModerate_(who, d.dept)) return { ok: false, error: '이 게시판 담당자 이상만 고칠 수 있습니다.' };
  const sh = tab_(INFO), row = findRow_(sh, INFO_HEAD.length, d.dept);
  const cur = row ? infoOf_(row.v) : { purpose: '', features: [], staff: '', photo: '', theme: '', focus: 50 };
  if (d.purpose != null) cur.purpose = clip_(d.purpose, 2000);
  if (Array.isArray(d.features)) cur.features = d.features.slice(0, 20).map(x => clip_(x, 200));
  if (d.staff != null) cur.staff = clip_(d.staff, 120);
  if (d.photo != null) { if (d.photo && !isOurImage_(d.photo)) return { ok: false, error: '사진 주소가 잘못되었습니다.' }; cur.photo = String(d.photo); }
  if (d.theme != null) cur.theme = /^[a-z]{0,12}$/.test(String(d.theme)) ? String(d.theme) : '';
  if (d.focus != null) cur.focus = Math.max(0, Math.min(100, Math.round(Number(d.focus) || 0)));
  const vals = [d.dept, cur.purpose, JSON.stringify(cur.features), cur.staff, new Date(), cur.photo, cur.theme, cur.focus];
  if (row) sh.getRange(row.r, 1, 1, vals.length).setValues([vals]); else sh.appendRow(vals);
  return { ok: true, info: cur };
}

/* ───────── 섬기는 사람들 ─────────
 * 항목: staff(교역자) · elder(장로) · deacon(시무집사) · kwonsa(권사)
 * 내용: [{ title: '시무장로', people: [{ name, note, photo }] }]  — 저장한 적 없는 항목은 홈페이지의 people.json 을 씁니다 */
const PEOPLE_KEYS = ['staff', 'elder', 'deacon', 'kwonsa'];
function getPeople_() {
  const out = {};
  rows_(tab_(PEOPLE), PEOPLE_HEAD.length).forEach(r => { if (PEOPLE_KEYS.indexOf(r[0]) >= 0) out[r[0]] = safeJSON_(r[1]); });
  return { ok: true, people: out };
}
function setPeople_(d) {
  if (!isAdmin_(d.adminPassword)) return { ok: false, error: '관리자만 고칠 수 있습니다.' };
  if (PEOPLE_KEYS.indexOf(d.key) < 0) return { ok: false, error: '없는 항목입니다.' };
  const okPhoto = u => !u || isOurImage_(u) || /^img\/people\/[\w.-]+$/.test(String(u));
  const groups = (Array.isArray(d.groups) ? d.groups : []).slice(0, 12).map(g => ({
    title: clip_(g && g.title, 30).trim(),
    people: (Array.isArray(g && g.people) ? g.people : []).slice(0, 80).map(p => ({
      name: clip_(p && p.name, 40).trim(), note: clip_(p && p.note, 120).trim(), photo: okPhoto(p && p.photo) ? String((p && p.photo) || '') : ''
    })).filter(p => p.name)
  })).filter(g => g.title || g.people.length);
  const sh = tab_(PEOPLE);
  return locked_(() => {
    const row = findRow_(sh, PEOPLE_HEAD.length, d.key), vals = [d.key, JSON.stringify(groups), new Date()];
    if (row) sh.getRange(row.r, 1, 1, 3).setValues([vals]); else sh.appendRow(vals);
    return { ok: true, groups: groups };
  });
}

/* ───────── 이달의 일정 (목회 달력) ───────── */
function listEvents_(from, to) {
  const ok = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  if (!ok(from) || !ok(to)) return { ok: false, error: '날짜가 잘못되었습니다.' };
  const events = rows_(tab_(EVENTS), EVENT_HEAD.length).map(r => ({
    id: String(r[0]), start: day_(r[1]), end: day_(r[2]) || day_(r[1]), time: String(r[3] || ''),
    title: r[4], place: r[5], cat: r[6], memo: r[7]
  })).filter(e => e.start && e.start <= to && e.end >= from)
    .sort((a, b) => (a.start + a.time).localeCompare(b.start + b.time));
  return { ok: true, events: events };
}

function setEvent_(d) {
  if (!isAdmin_(d.adminPassword)) return { ok: false, error: '관리자만 일정을 올릴 수 있습니다.' };
  const e = d.event || {};
  const start = day_(e.start), end = day_(e.end) || start;
  if (!start || !String(e.title || '').trim()) return { ok: false, error: '날짜와 일정 이름을 써 주세요.' };
  if (end < start) return { ok: false, error: '끝나는 날이 시작하는 날보다 빠릅니다.' };
  const ev = { id: e.id ? String(e.id) : Utilities.getUuid(), start: start, end: end, time: clip_(e.time, 40),
    title: clip_(e.title, 80).trim(), place: clip_(e.place, 60), cat: clip_(e.cat, 20), memo: clip_(e.memo, 500) };
  const sh = tab_(EVENTS);
  return locked_(() => {
    const vals = [ev.id, ev.start, ev.end, ev.time, ev.title, ev.place, ev.cat, ev.memo, new Date()];
    const row = e.id && findRow_(sh, EVENT_HEAD.length, ev.id);
    if (row) sh.getRange(row.r, 1, 1, vals.length).setValues([vals]); else sh.appendRow(vals);
    return { ok: true, event: ev };
  });
}

function delEvent_(d) {
  if (!isAdmin_(d.adminPassword)) return { ok: false, error: '관리자만 지울 수 있습니다.' };
  const sh = tab_(EVENTS);
  return locked_(() => {
    const row = findRow_(sh, EVENT_HEAD.length, String(d.id));
    if (!row) return { ok: false, error: '일정을 찾지 못했습니다.' };
    sh.deleteRow(row.r);
    return { ok: true };
  });
}

/* ───────── 드라이브 저장 ───────── */
function folder_() {
  if (!props_().FOLDER_ID) setup();
  return DriveApp.getFolderById(props_().FOLDER_ID);
}

/* 사진(data:image/jpeg;base64,...) → 볼 수 있는 주소 */
function saveImage_(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 8 * 1024 * 1024) return null;
  const file = folder_().createFile(Utilities.newBlob(bytes, m[1], 'photo-' + Date.now() + '.' + m[1].split('/')[1]));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return 'https://drive.google.com/thumbnail?sz=w1600&id=' + file.getId();
}
function isOurImage_(u) { return /^https:\/\/drive\.google\.com\/thumbnail\?sz=w1600&id=[\w-]+$/.test(String(u || '')); }

/* 주보 같은 파일(한글·PDF 등) → { id, name, size, url } */
function saveFile_(dataUrl, name) {
  const m = /^data:([\w.+\/-]*);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!m) return null;
  const bytes = Utilities.base64Decode(m[2]);
  if (bytes.length > 25 * 1024 * 1024) return null;
  const safe = clip_(String(name || 'file').replace(/[\\\/:*?"<>|]/g, '_'), 120) || 'file';
  const file = folder_().createFile(Utilities.newBlob(bytes, m[1] || 'application/octet-stream', safe));
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return { id: file.getId(), name: safe, size: bytes.length, url: fileUrl_(file.getId()) };
}
function fileUrl_(id) { return 'https://drive.google.com/uc?export=download&id=' + id; }

/* ───────── 성경읽기 통독 기록 ─────────
 * 로그인한 분(관리자 포함)마다 한 줄: 읽은 장(read), 안 읽음 표시(off), 이어읽기 자리(resume), 권별 위치(pos)
 * 시트 한 칸에는 5만 글자까지만 들어가므로 4칸(data1~data4)에 나누어 저장합니다. */
const BIBLE_CHUNK = 45000;
function bibleKey_(who) { return who.admin ? 'adm:' + norm_(who.name) : who.key; }
/* 성경통독 요약(관리자 회원 목록용): 읽은 장 수 · 구약/신약 · 마지막으로 읽은 장 */
function bibleSummaries_() {
  const out = {};
  rows_(tab_(BIBLE), BIBLE_HEAD.length).forEach(r => {
    let v = null;
    try { v = JSON.parse(r.slice(3).join('')); } catch (e) {}
    if (!v || typeof v.read !== 'object') return;
    const old = (Number(v.v) || 1) < 2;   // 옛 책 순서 기록은 새 순서로 맞춥니다
    let n = 0, ot = 0, nt = 0, last = null;
    Object.keys(v.read || {}).forEach(k => {
      const m = /^(\d+)-(\d+)$/.exec(k); if (!m) return;
      let bi = Number(m[1]); if (old) bi = bi === 1 ? 12 : (bi >= 2 && bi <= 12 ? bi - 1 : bi);
      const t = Number(v.read[k]) || 0;
      n++; if (bi < 39) ot++; else nt++;
      if (!last || t > last.t) last = { bi: bi, c: Number(m[2]), t: t };
    });
    const u = r[2] instanceof Date ? r[2].getTime() : (r[2] ? new Date(r[2]).getTime() : 0);
    out[String(r[0])] = { name: String(r[1] || ''), n: n, ot: ot, nt: nt, last: last, updated: u };
  });
  return out;
}
function bibleGet_(d) {
  const who = whoIs_(d);
  if (!who) return { ok: false, error: '다시 로그인해 주세요.' };
  const hit = findRow_(tab_(BIBLE), BIBLE_HEAD.length, bibleKey_(who));
  if (!hit) return { ok: true, data: null };
  let data = null;
  try { data = JSON.parse(hit.v.slice(3).join('')); } catch (e) {}
  return { ok: true, data: data };
}
function bibleSave_(d) {
  const who = whoIs_(d);
  if (!who) return { ok: false, error: '다시 로그인해 주세요.' };
  const v = d.data;
  if (!v || typeof v !== 'object' || Array.isArray(v) || typeof v.read !== 'object') return { ok: false, error: '기록 형식이 맞지 않습니다.' };
  const keep = { read: v.read || {}, resume: v.resume || null, off: v.off || {}, pos: v.pos || {}, v: Number(v.v) || 0, rv: Number(v.rv) || 0 };
  const text = JSON.stringify(keep);
  if (text.length > BIBLE_CHUNK * 4) return { ok: false, error: '기록이 너무 큽니다.' };
  const parts = [0, 1, 2, 3].map(i => text.slice(i * BIBLE_CHUNK, (i + 1) * BIBLE_CHUNK));
  const sh = tab_(BIBLE), key = bibleKey_(who);
  return locked_(() => {
    const hit = findRow_(sh, BIBLE_HEAD.length, key);
    const row = [key, who.name, new Date()].concat(parts);
    // 숫자처럼 보이는 글이 바뀌지 않도록 글자 형식으로 저장합니다
    if (hit) { sh.getRange(hit.r, 4, 1, 4).setNumberFormat('@'); sh.getRange(hit.r, 1, 1, row.length).setValues([row]); }
    else { sh.appendRow(row); sh.getRange(sh.getLastRow(), 4, 1, 4).setNumberFormat('@'); sh.getRange(sh.getLastRow(), 4, 1, 4).setValues([parts]); }
    return { ok: true };
  });
}

/* ───────── 도우미 ───────── */
function tab_(name) {
  const ss = SpreadsheetApp.openById(props_().SHEET_ID);
  let sh = ss.getSheetByName(name);
  if (!sh) { setup(); sh = SpreadsheetApp.openById(props_().SHEET_ID).getSheetByName(name); }
  return sh;
}
function rows_(sh, cols) {
  const n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, cols).getValues() : [];
}
function findRow_(sh, cols, id) {
  const rows = rows_(sh, cols);
  for (let i = 0; i < rows.length; i++) if (String(rows[i][0]) === String(id)) return { r: i + 2, v: rows[i] };
  return null;
}
function locked_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try { return fn(); } finally { lock.releaseLock(); }
}
function day_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  const s = String(v || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '';
}
function safeJSON_(s) { try { const v = JSON.parse(s || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
function clip_(s, n) { return String(s == null ? '' : s).slice(0, n); }

/* 관리자 비밀번호를 계속 틀리면 10분 동안 막습니다. */
function tooMany_(k) { return Number(CacheService.getScriptCache().get('fail:' + k) || 0) >= 10; }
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
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* ───────── 유튜브 실시간 방송 확인 ─────────
   홈페이지가 예배 시간에 1분마다 물어봅니다. 유튜브 채널의 /live 주소를 열어 지금 방송 중인지 봅니다.
   여러 사람이 동시에 열어도 유튜브에는 45초에 한 번만 물어보도록 결과를 잠깐 기억해 둡니다.
   시험용: 웹앱주소?action=live&ch=다른채널ID 로 다른 채널(예: 방송 중인 뉴스 채널)도 확인해 볼 수 있습니다. */
function live_(ch) {
  const id = /^UC[\w-]{22}$/.test(ch || '') ? ch : YT_CHANNEL;
  const cache = CacheService.getScriptCache(), key = 'live:' + id, hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  let out;
  try {
    const r = UrlFetchApp.fetch('https://www.youtube.com/channel/' + id + '/live', {
      muteHttpExceptions: true, followRedirects: true,
      headers: { 'Accept-Language': 'ko-KR,ko;q=0.9', 'Cookie': 'CONSENT=YES+cb; SOCS=CAI' }
    });
    out = r.getResponseCode() === 200 ? Object.assign({ ok: true }, liveParse_(r.getContentText())) : { ok: false, live: false, error: 'youtube ' + r.getResponseCode() };
  } catch (err) {
    out = { ok: false, live: false, error: '확인하지 못했습니다.' };
  }
  out.checked = new Date().toISOString();
  cache.put(key, JSON.stringify(out), 45);
  return out;
}

function liveParse_(h) {
  // ① 방송 화면 자체가 열린 경우: 대표 주소가 watch?v=영상번호
  const can = (h.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/) || [])[1];
  if (can) {
    if (/"isLiveNow":true/.test(h)) return { live: true, id: can };
    if (/"isUpcoming":true|"upcomingEventData"/.test(h)) {
      const st = (h.match(/"scheduledStartTime":"(\d+)"/) || [])[1];
      return { live: false, upcoming: true, id: can, start: st ? Number(st) * 1000 : 0 };
    }
    return { live: false };
  }
  // ② 채널 첫 화면이 열린 경우: '실시간' 표시가 붙은 영상을 찾습니다
  const m = h.search(/"isLive":true|"style":"LIVE"|"BADGE_STYLE_TYPE_LIVE_NOW"/);
  if (m < 0) return { live: false };
  const ids = h.slice(Math.max(0, m - 6000), m).match(/"videoId":"([\w-]{11})"/g);
  return ids ? { live: true, id: ids[ids.length - 1].slice(11, 22) } : { live: false };
}
