/* 구미송림교회 — 소개 페이지 꾸미기 (dept.html, course.html 공통)
   · 대표 사진 바꾸기 (올리기 / 게시판 최근 사진으로 되돌리기 / 사진 위치)
   · 페이지 분위기(색) 바꾸기
   고칠 수 있는 분: 관리자 · 중직자 · 그 게시판 담당자 (서버 Code.gs 가 다시 확인합니다) */
(() => {
  // 분위기: [이름, 진한색, 중간색, 밝은 진한색, 포인트, 밝은 포인트, 바탕(연한), 바탕, 선]
  const THEMES = {
    pine:   ['송림',   '#10291f', '#1b4234', '#2c5e4b', '#c9a45c', '#e6cf9b', '#f7f4ed', '#fbfaf6', '#e6e1d6'],
    dawn:   ['새벽',   '#141f3a', '#22335c', '#3b5487', '#d4a373', '#f1d3a8', '#f3f1f5', '#faf9fc', '#e3e0ea'],
    sky:    ['하늘',   '#10304f', '#1d4a73', '#356f9f', '#62a8d4', '#c2e2f4', '#eef4f8', '#f8fbfd', '#dbe6ee'],
    ocean:  ['바다',   '#0c3538', '#124d51', '#1d7479', '#6cc6bb', '#c6ece6', '#edf6f5', '#f8fcfb', '#d8e9e7'],
    spring: ['봄꽃',   '#45192f', '#682a48', '#9c4469', '#e595b0', '#f7d1dd', '#fbf1f4', '#fdf9fa', '#efdfe5'],
    sun:    ['햇살',   '#3a2810', '#583c16', '#8a5d22', '#e0a030', '#f5d48c', '#fbf4e6', '#fdfaf3', '#ece2cd'],
    grape:  ['포도',   '#271839', '#3b265b', '#5f478c', '#bf9de4', '#e4d5f6', '#f5f1f9', '#fbf9fd', '#e6dfee'],
    earth:  ['나무',   '#2b231d', '#43372d', '#6a5846', '#c79f76', '#e8d2b6', '#f5f0ea', '#fbf8f4', '#e6ddd2']
  };
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
  function apply(key) {
    const t = THEMES[key] || THEMES.pine, st = document.documentElement.style;
    [['--pine', 1], ['--pine2', 2], ['--pine3', 3], ['--gold', 4], ['--gold2', 5], ['--cream', 6], ['--paper', 7], ['--line', 8]].forEach(([v, i]) => st.setProperty(v, t[i]));
    st.setProperty('--shade', rgb(t[1])); st.setProperty('--paper-rgb', rgb(t[7]));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t[1]);
  }

  /* 꾸미기 창
     o = { root, board, getInfo(), getAuto(), preview(patch), save(patch) → Promise<boolean> } */
  function mountEditor(o) {
    const esc = SR.esc;
    o.root.innerHTML = `
      <div class="st-row">
        <div class="st-lab">대표 사진</div>
        <div class="st-photo">
          <div class="st-thumb"><img alt="대표 사진 미리보기" hidden><span>사진 없음</span></div>
          <div class="st-btns">
            <label class="btn line st-pick">사진 바꾸기<input type="file" accept="image/*" hidden></label>
            <button type="button" class="btn line st-auto">게시판 최근 사진 쓰기</button>
            <small class="st-note"></small>
          </div>
        </div>
        <label class="st-focus">사진 위치 <small>(위 ↔ 아래)</small><input type="range" min="0" max="100" step="1"></label>
      </div>
      <div class="st-row">
        <div class="st-lab">페이지 분위기</div>
        <div class="st-themes">${Object.entries(THEMES).map(([k, t]) =>
          `<button type="button" data-t="${k}" aria-pressed="false"><i style="background:radial-gradient(120% 120% at 80% 0%,${t[3]},${t[2]} 50%,${t[1]})"><b style="background:${t[4]}"></b></i>${esc(t[0])}</button>`).join('')}</div>
      </div>
      <div class="row-btns"><button type="button" class="btn line st-cancel">취소</button><button type="button" class="btn st-save">저장하기</button></div>
      <div class="msg st-msg" role="status"></div>`;
    const q = s => o.root.querySelector(s), msg = q('.st-msg');
    let draft = null, before = null, busy = false;
    const draw = () => {
      const src = draft.photo || o.getAuto(), img = q('.st-thumb img');
      img.hidden = !src; if (src) { img.src = src; img.style.objectPosition = `50% ${draft.focus}%`; }
      q('.st-thumb span').hidden = !!src;
      q('.st-note').textContent = draft.photo ? '직접 올린 사진을 쓰는 중입니다.' : (o.getAuto() ? '게시판에 올라온 가장 최근 사진을 쓰는 중입니다.' : '사진을 올리면 맨 위에 크게 보입니다.');
      q('.st-auto').hidden = !draft.photo;
      q('.st-focus input').value = draft.focus; q('.st-focus').hidden = !src;
      o.root.querySelectorAll('[data-t]').forEach(b => { const on = b.dataset.t === (draft.theme || 'pine'); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      o.preview(draft);
    };
    const open = () => {
      const i = o.getInfo();
      before = { photo: i.photo || '', theme: i.theme || '', focus: i.focus ?? 50 }; draft = { ...before };
      msg.textContent = ''; o.root.classList.add('show'); draw();
      o.root.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };
    const close = () => { o.root.classList.remove('show'); };
    q('.st-cancel').onclick = () => { if (busy) return; o.preview(before); close(); };
    q('.st-auto').onclick = () => { draft.photo = ''; draft.focus = 50; draw(); };
    q('.st-focus input').oninput = e => { draft.focus = +e.target.value; draw(); };
    o.root.querySelector('.st-themes').onclick = e => { const b = e.target.closest('[data-t]'); if (b) { draft.theme = b.dataset.t === 'pine' ? '' : b.dataset.t; draw(); } };
    q('.st-pick input').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f || busy) return;
      busy = true; msg.className = 'msg ok'; msg.textContent = '사진을 올리는 중…';
      try {
        const data = await SRBoard.shrink(f, 1600, 0.85);
        const up = await SR.postJSON({ action: 'upload', board: o.board, kind: 'image', data, ...SR.auth() });
        if (!up.ok) throw new Error(up.error);
        draft.photo = up.url; draft.focus = 50; draw();
        msg.textContent = '사진을 올렸습니다. 저장하기를 누르면 적용됩니다.';
      } catch (err) { msg.className = 'msg'; msg.textContent = err.message || '사진을 올리지 못했습니다.'; }
      busy = false;
    };
    q('.st-save').onclick = async () => {
      if (busy) return; busy = true;
      const ok = await o.save({ photo: draft.photo, theme: draft.theme, focus: draft.focus }, msg);
      busy = false; if (ok) setTimeout(close, 700);
    };
    return { open };
  }

  window.SRStyle = { THEMES, apply, mountEditor };
})();
