/* 구미송림교회 로그인 (index.html, dept.html 공통)
   API_URL 한 곳만 고치면 홈페이지 전체(로그인 · 부서 게시판)에 적용됩니다. */
(() => {
  /* ───── 로그인 ─────
     구미은혜로교회(gmgc.kr)와 같은 방식입니다.
     - 비밀번호: 휴대폰 뒷자리 4자리 (일반) / 관리자 비밀번호 (관리자)
     - 처음 쓰는 비밀번호면 이름을 한 번 묻고, 이 기기에서는 다음부터 바로 로그인됩니다.
     - 일반 로그인과 관리자 로그인 모두 이 기기에 계속 기억됩니다(로그아웃을 누르기 전까지). 창을 닫았다 다시 와도 로그인된 채로 열립니다.
     회원 정보는 구글 Apps Script(apps-script/Code.gs)에 저장됩니다. 설치 후 아래 API_URL에 웹 앱 주소를 넣으세요.
     주소를 넣기 전에는 로그인 기능이 화면에 나타나지 않습니다. */
  const API_URL = 'https://script.google.com/macros/s/AKfycbw94zdpj2XY98gYdoW3PL6uZfnMFoXICI4ZyF6krzqfQtMnjrsdx61swnPohiFAmgg/exec';
  const configured = !!API_URL && !API_URL.startsWith('PASTE_');
  const LOGIN_KEY = 'srLogin', DEVICE_KEY = 'srDevice', BROWSE_KEY = 'srBrowse';
  const readLS = (st, k) => { try { return JSON.parse(st.getItem(k) || 'null'); } catch (e) { return null; } };
  const loginGet = () => readLS(sessionStorage, LOGIN_KEY) || readLS(localStorage, LOGIN_KEY);
  const loginSet = (v, remember) => {
    try {
      sessionStorage.removeItem(LOGIN_KEY); localStorage.removeItem(LOGIN_KEY);
      if (v) (remember ? localStorage : sessionStorage).setItem(LOGIN_KEY, JSON.stringify(v));
    } catch (e) {}
  };
  const hashStr = str => { let h = 5381; for (const ch of str) h = ((h << 5) + h + ch.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
  const esc = t => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const postJSON = payload => fetch(API_URL, {
    method: 'POST', headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(payload)
  }).then(r => r.json());

  const autoGate = (document.currentScript && document.currentScript.dataset.gate) === 'auto';
  // 로그인 창 (처음 들어온 분께 한 번 보여 주고, 상단 '로그인' 버튼으로 다시 열 수 있습니다)
  const gate = document.createElement('div');
  gate.id = 'login-gate'; gate.setAttribute('aria-hidden', 'true');
  gate.innerHTML = `<div class="lg-card" role="dialog" aria-modal="true" aria-labelledby="lgTitle">
    <button type="button" class="lg-x" data-login="close" aria-label="닫기">×</button>
    <svg class="mark" aria-hidden="true"><use href="#i-pine"/></svg>
    <p class="lg-title" id="lgTitle">구미송림교회에 오신 것을<br>환영합니다</p>
    <div id="lgBody"></div>
    <button type="button" class="lg-browse" data-login="browse">그냥 둘러보겠습니다</button>
  </div>`;
  document.body.appendChild(gate);
  const lgBody = gate.querySelector('#lgBody');
  let slot = document.getElementById('loginSlot') || document.createElement('span');
  // 로그인 칸은 메뉴 줄 끝에서 떼어 내 오른쪽에 따로 둡니다. (메뉴가 길어져도 로그아웃 단추가 밀려 가려지지 않게)
  if (slot.tagName === 'LI' && slot.closest('.nav')) {
    const box = document.createElement('div');
    box.id = 'loginSlot'; box.className = 'login-li login-out'; box.hidden = slot.hidden;
    slot.closest('.nav').appendChild(box); slot.remove(); slot = box;
  }
  const changed = () => document.dispatchEvent(new CustomEvent('sr-login', {detail: loginGet()}));
  let loginKind = 'gen', loginPending = null;   // loginPending: 비밀번호 확인 후 이름을 기다리는 중 {pw, status}

  function renderSlot() {
    const cur = loginGet();
    slot.hidden = !configured;
    if (!configured) return;
    slot.innerHTML = cur
      ? `<span class="login-state">${cur.kind === 'adm' ? esc(cur.name || '관리자') + ` <small>${cur.rank ? cur.rank : ''}관리자</small>` : esc(cur.name || '일반') + '님' + (roleTag(cur) ? ` <small>${esc(roleTag(cur))}</small>` : '')}</span>`
        + (cur.kind === 'adm' ? `<button type="button" class="login-pill" data-login="members">회원 관리</button>` : '')
        + `<button type="button" class="login-pill out" data-login="out">로그아웃</button>`
      : `<button type="button" class="login-pill" data-login="open">로그인</button>`;
  }
  // 회원 구분: admin(관리자) · elder(중직자) · manager(담당자) · member(성도) · 로그인 안 함(방문자)
  const ROLE_NAMES = { admin: '관리자', elder: '중직자', manager: '담당자', member: '성도' };
  const role = (u = loginGet()) => !u ? null : u.kind === 'adm' ? 'admin' : (ROLE_NAMES[u.role] ? u.role : 'member');
  const roleTag = u => { const r = role(u); return r === 'elder' || r === 'manager' ? (u.position || ROLE_NAMES[r]) : ''; };
  // 다른 분의 글을 고치고 지울 수 있는지 (관리자 · 중직자 · 그 게시판 담당자)
  const canModerate = board => { const u = loginGet(), r = role(u); return r === 'admin' || r === 'elder' || (r === 'manager' && (u.boards || []).includes(board)); };
  // 서버에 보낼 로그인 정보
  const auth = () => { const u = loginGet() || {}; return { password: u.pw || '', name: u.name || '', adminPassword: u.kind === 'adm' ? u.pw : '' }; };

  function renderGate() {
    if (loginPending) {
      lgBody.innerHTML = `
        <div class="lg-guide">✍️ <b>이름을 쓰세요</b><br>${loginPending.status === 'new' ? '처음 쓰시는 비밀번호입니다.' : '처음 등록하신 이름을 써 주세요.'}</div>
        <input class="lg-field" data-role="name" placeholder="이름" maxlength="40" aria-label="이름" autocomplete="name">
        <button type="button" class="lg-go" data-login="name">확인</button>
        <button type="button" class="lg-browse" data-login="cancel">이전으로</button>
        <div class="lg-err" data-role="err" role="status"></div>`;
      return;
    }
    const adm = loginKind === 'adm';
    lgBody.innerHTML = `
      <div class="lg-guide">🔐 비밀번호: ${adm ? '<b>관리자 비밀번호</b>를 넣으세요' : '<b>휴대폰 뒷자리 네 자리</b>를 넣으세요<br>처음 오신 분도 네 자리를 넣고 로그인하시면 됩니다'}</div>
      <div class="lg-kind" role="group" aria-label="로그인 종류">
        <button type="button" data-kind="gen" class="${adm ? '' : 'on'}" aria-pressed="${!adm}">일반</button>
        <button type="button" data-kind="adm" class="${adm ? 'on' : ''}" aria-pressed="${adm}">관리자</button>
      </div>
      <input class="lg-field" data-role="pw" type="password" ${adm ? '' : 'inputmode="numeric"'} maxlength="30" placeholder="${adm ? '관리자 비밀번호' : '휴대폰 뒷자리 4자리'}" aria-label="비밀번호" autocomplete="off">
      <button type="button" class="lg-go" data-login="in">로그인</button>
      <div class="lg-err" data-role="err" role="status"></div>`;
  }
  function openGate() {
    if (!configured) return;
    loginPending = null; loginKind = 'gen'; renderGate();
    gate.classList.add('show'); gate.setAttribute('aria-hidden', 'false');
    setTimeout(() => lgBody.querySelector('input')?.focus({preventScroll: true}), 350);
  }
  function closeGate(browse) {
    gate.classList.remove('show'); gate.setAttribute('aria-hidden', 'true');
    if (browse) try { sessionStorage.setItem(BROWSE_KEY, '1'); } catch (e) {}
  }
  const errBox = () => lgBody.querySelector('[data-role="err"]');
  const busy = on => lgBody.querySelectorAll('.lg-go').forEach(b => b.disabled = on);

  async function doLogin() {
    const pw = lgBody.querySelector('[data-role="pw"]').value.trim(), err = errBox();
    if (pw.length < 4) { err.textContent = '비밀번호는 4자 이상 입력해 주세요.'; return; }
    err.className = 'lg-err ok'; err.textContent = '확인 중…'; busy(true);
    try {
      if (loginKind === 'adm') {
        const out = await postJSON({action: 'check', adminPassword: pw});
        if (!(out.ok && out.admin)) { err.className = 'lg-err'; err.textContent = '관리자 비밀번호가 맞지 않습니다.'; return; }
        loginSet({kind: 'adm', pw, name: out.name || '관리자', rank: out.rank || 0}, true);
        return finish();
      }
      const out = await postJSON({action: 'login', password: pw});
      if (!out.ok) { err.className = 'lg-err'; err.textContent = out.error || '확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'; return; }
      // 이 기기에서 등록했던 비밀번호라면 이름을 다시 묻지 않습니다.
      const dev = readLS(localStorage, DEVICE_KEY);
      if (out.status === 'exists' && dev && dev.k === hashStr(pw) && dev.name) {
        loginSet({kind: 'gen', pw, name: dev.name}, true);
        finish(); return refreshRole();
      }
      loginPending = {pw, status: out.status};
      renderGate();
      lgBody.querySelector('input')?.focus();
    } catch (e) { err.className = 'lg-err'; err.textContent = '확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'; }
    finally { busy(false); }
  }
  async function doName() {
    const name = lgBody.querySelector('[data-role="name"]').value.trim(), err = errBox();
    if (!name) { err.className = 'lg-err'; err.textContent = '이름을 넣어 주세요.'; return; }
    err.className = 'lg-err ok'; err.textContent = '확인 중…'; busy(true);
    try {
      const out = await postJSON({action: 'login', password: loginPending.pw, name});
      if (!out.ok) { err.className = 'lg-err'; err.textContent = out.error || '확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'; return; }
      const n = out.name || name;
      loginSet({kind: 'gen', pw: loginPending.pw, name: n, role: out.role || 'member', position: out.position || '', boards: out.boards || []}, true);
      try { localStorage.setItem(DEVICE_KEY, JSON.stringify({k: hashStr(loginPending.pw), name: n})); } catch (e) {}
      loginPending = null;
      finish();
    } catch (e) { err.className = 'lg-err'; err.textContent = '확인하지 못했습니다. 잠시 후 다시 시도해 주세요.'; }
    finally { busy(false); }
  }
  function finish() { closeGate(false); renderSlot(); changed(); }

  slot.addEventListener('click', e => {
    const a = e.target.closest('[data-login]')?.dataset.login;
    if (a === 'open') openGate();
    else if (a === 'out') { loginSet(null); renderSlot(); changed(); }
    else if (a === 'members') location.href = 'members.html';
  });
  gate.addEventListener('click', e => {
    if (e.target === gate) return closeGate(true);
    const k = e.target.closest('[data-kind]');
    if (k) { loginKind = k.dataset.kind; renderGate(); lgBody.querySelector('input')?.focus(); return; }
    const a = e.target.closest('[data-login]')?.dataset.login;
    if (a === 'in') doLogin();
    else if (a === 'name') doName();
    else if (a === 'cancel') { loginPending = null; renderGate(); }
    else if (a === 'browse' || a === 'close') closeGate(true);
  });
  gate.addEventListener('keydown', e => {
    if (e.key === 'Escape') return closeGate(true);
    if (e.key !== 'Enter') return;
    if (e.target.matches('[data-role="pw"]')) doLogin();
    else if (e.target.matches('[data-role="name"]')) doName();
  });

  // 관리자가 등급을 바꿨을 수 있으니, 성도로 로그인돼 있으면 들어올 때마다 등급을 다시 확인합니다.
  async function refreshRole() {
    const u = loginGet();
    if (!configured || !u || u.kind === 'adm') return;
    try {
      const out = await postJSON({ action: 'me', password: u.pw, name: u.name });
      if (!out.ok) return;
      const next = Object.assign({}, u, { role: out.role, position: out.position || '', boards: out.boards || [] });
      if (JSON.stringify(next) !== JSON.stringify(u)) { loginSet(next, true); renderSlot(); changed(); }
    } catch (e) {}
  }

  renderSlot();
  refreshRole();
  // 처음 들어온 분께 로그인 창을 한 번 보여 줍니다 ('그냥 둘러보겠습니다'를 누르면 이번 방문 동안은 다시 뜨지 않습니다).
  const isBot = /bot|crawl|spider|slurp|Yeti|Daum|Daumoa|bingpreview|facebookexternalhit|kakaotalk-scrap|Lighthouse/i.test(navigator.userAgent || '');
  if (autoGate && configured && !loginGet() && !isBot) {
    let browsed = false; try { browsed = sessionStorage.getItem(BROWSE_KEY) === '1'; } catch (e) {}
    if (!browsed) setTimeout(openGate, 600);
  }

  // 다른 화면(부서 게시판 등)에서 쓰는 공통 기능
  const getJSON = params => fetch(API_URL + '?' + new URLSearchParams(params)).then(r => r.json());
  window.SR = { configured, loginGet, postJSON, getJSON, openLogin: openGate, esc, role, canModerate, auth, ROLE_NAMES };
})();
