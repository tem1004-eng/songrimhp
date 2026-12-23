/* 구미송림교회 게시판 (왼쪽 목록 · 오른쪽 보기 창)
 * auth.js 다음에 불러옵니다.  SRBoard.mount(상자, { board, type, title, ... })
 *  type: 'post'  = 글 + 사진 4장까지 (부서 게시판, 공지사항, 자유 게시판)
 *        'file'  = 주보처럼 파일을 올리고 첫 장을 미리보기로 보여 줌 (한글 hwp·hwpx, PDF, 사진)
 *        'album' = 사진을 여러 장 한꺼번에 올리는 앨범
 */
(function () {
  const SR = window.SR;
  const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt = t => { const d = new Date(t); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`; };
  const size = n => n > 1048576 ? (n / 1048576).toFixed(1) + 'MB' : Math.max(1, Math.round(n / 1024)) + 'KB';
  const me = () => SR.loginGet();
  const auth = () => SR.auth();
  /* 이모티콘: 글쓰기와 답글 칸 아래의 😊 단추를 누르면 고를 수 있습니다 */
  const EMOJI = ['😊','🙏','❤️','👍','🙌','👏','🎉','😂','🥰','😇','🤗','😢','✝️','📖','🕊️','⛪','🎵','🌿','🌸','💐','✨','🔥','💪','☀️','🌈','🍀','🎄','🎁'];
  const emoHTML = forWhat => `<div class="emo" data-for="${forWhat}"><button type="button" class="emo-btn" aria-label="이모티콘 넣기" aria-expanded="false">😊 이모티콘</button><div class="emo-list" hidden>${EMOJI.map(e => `<button type="button" data-emo="${e}">${e}</button>`).join('')}</div></div>`;
  function insertAt(ta, text) {
    if (!ta) return;
    const a = ta.selectionStart ?? ta.value.length, b = ta.selectionEnd ?? a;
    ta.value = ta.value.slice(0, a) + text + ta.value.slice(b);
    ta.focus(); ta.selectionStart = ta.selectionEnd = a + text.length;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const readURL = blob => new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); });

  /* 사진 줄이기: 큰 사진도 긴 쪽 1600px 정도로 줄여 jpg 로 */
  function shrink(blob, max = 1600, q = 0.82) {
    return new Promise((ok, no) => {
      const url = URL.createObjectURL(blob), im = new Image();
      im.onerror = () => { URL.revokeObjectURL(url); no(new Error('사진을 읽지 못했습니다.')); };
      im.onload = () => {
        const r = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(im.naturalWidth * r)); c.height = Math.max(1, Math.round(im.naturalHeight * r));
        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', q));
      };
      im.src = url;
    });
  }

  /* ───── 주보 첫 장 만들기 ───── */
  // 한글 hwpx: 압축 파일 안의 Preview/PrvImage.png
  async function hwpxCover(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf);
    let eocd = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) return null;
    let p = v.getUint32(eocd + 16, true);
    const n = v.getUint16(eocd + 10, true);
    for (let k = 0; k < n && v.getUint32(p, true) === 0x02014b50; k++) {
      const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true);
      const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl));
      if (/^Preview\/PrvImage\.(png|jpe?g|gif|bmp)$/i.test(name)) {
        const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
        let data = u8.slice(start, start + csize);
        if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
        else if (method !== 0) return null;
        return new Blob([data]);
      }
      p += 46 + nl + xl + cl;
    }
    return null;
  }
  // 한글 hwp(복합 문서): PrvImage 스트림
  function hwpCover(buf) {
    const v = new DataView(buf), u8 = new Uint8Array(buf);
    if (v.getUint32(0, true) !== 0xe011cfd0) return null;
    const ss = 1 << v.getUint16(30, true), mss = 1 << v.getUint16(32, true);
    const base = i => (i + 1) * ss;     // 첫 섹터는 머리말
    const difat = [];
    for (let i = 0; i < 109; i++) { const s = v.getUint32(76 + i * 4, true); if (s < 0xfffffffa) difat.push(s); }
    let ds = v.getUint32(68, true), dn = v.getUint32(72, true);
    while (dn-- > 0 && ds < 0xfffffffa) {
      const o = base(ds);
      for (let i = 0; i < ss / 4 - 1; i++) { const s = v.getUint32(o + i * 4, true); if (s < 0xfffffffa) difat.push(s); }
      ds = v.getUint32(o + ss - 4, true);
    }
    const fat = [];
    difat.forEach(s => { const o = base(s); for (let i = 0; i < ss / 4; i++) fat.push(v.getUint32(o + i * 4, true)); });
    const chain = (s, max = 1e6) => { const out = []; while (s < 0xfffffffa && out.length < max) { out.push(s); s = fat[s]; } return out; };
    const read = (s, len) => { const out = new Uint8Array(chain(s).length * ss); chain(s).forEach((x, i) => out.set(u8.subarray(base(x), base(x) + ss), i * ss)); return len == null ? out : out.subarray(0, len); };
    const dir = read(v.getUint32(48, true)), dv = new DataView(dir.buffer, dir.byteOffset, dir.byteLength);
    let root = null, hit = null;
    for (let o = 0; o + 128 <= dir.length; o += 128) {
      const nl = dv.getUint16(o + 64, true); if (!nl) continue;
      let name = ''; for (let i = 0; i < nl / 2 - 1; i++) name += String.fromCharCode(dv.getUint16(o + i * 2, true));
      const ent = { type: dir[o + 66], start: dv.getUint32(o + 116, true), size: dv.getUint32(o + 120, true) };
      if (ent.type === 5) root = ent;
      if (name === 'PrvImage' && ent.type === 2) hit = ent;
    }
    if (!hit || !hit.size) return null;
    if (hit.size >= v.getUint32(56, true)) return new Blob([read(hit.start, hit.size)]);
    const ms = read(root.start), mfat = [];
    const mf = read(v.getUint32(60, true)), mv = new DataView(mf.buffer, mf.byteOffset, mf.byteLength);
    for (let i = 0; i < mf.length / 4; i++) mfat.push(mv.getUint32(i * 4, true));
    const out = new Uint8Array(hit.size);
    let s = hit.start, w = 0;
    while (s < 0xfffffffa && w < hit.size) { const n = Math.min(mss, hit.size - w); out.set(ms.subarray(s * mss, s * mss + n), w); w += n; s = mfat[s]; }
    return new Blob([out]);
  }
  // PDF: 첫 쪽을 그림으로
  let pdfjs = null;
  async function pdfCover(buf) {
    const base = new URL('vendor/pdfjs/', document.baseURI).href;
    if (!pdfjs) { pdfjs = await import(base + 'pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs'; }
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), cMapUrl: base + 'cmaps/', cMapPacked: true }).promise;
    const page = await doc.getPage(1);
    const vp0 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: Math.min(3, 1400 / vp0.width) });
    const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: g, viewport: vp }).promise;
    doc.destroy();
    return await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
  }
  async function makeCover(file) {
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    try {
      if (file.type.startsWith('image/')) return await shrink(file, 1600);
      const buf = await file.arrayBuffer();
      let blob = null;
      if (ext === 'hwpx') blob = await hwpxCover(buf);
      else if (ext === 'hwp') blob = hwpCover(buf);
      else if (ext === 'pdf' || file.type === 'application/pdf') blob = await pdfCover(buf);
      return blob ? await shrink(blob, 1600, 0.85) : null;
    } catch (e) { return null; }
  }

  /* ───── 유튜브 링크 (찬양 게시판) ─────
     글 내용의 첫 줄에 유튜브 주소(https://youtu.be/영상번호)를 두고, 그 아래에 소개 글을 둡니다. */
  function ytId(u) {
    const t = String(u || '').trim();
    const m = /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/))([\w-]{11})/.exec(t) || /^([\w-]{11})$/.exec(t);
    return m ? m[1] : '';
  }
  const ytSplit = body => { const lines = String(body || '').split('\n'); const id = ytId(lines[0]); return { id, text: (id ? lines.slice(1) : lines).join('\n').trim() }; };
  const ytJoin = (id, text) => 'https://youtu.be/' + id + (text ? '\n\n' + text : '');
  const ytThumb = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

  /* ───── 게시판 하나 붙이기 ───── */
  function mount(root, opt) {
    const o = Object.assign({ type: 'post', admin: false, eyebrow: 'Board', title: '게시판', writeLabel: '글쓰기',
      empty: '아직 올라온 글이 없습니다.<br>첫 글을 남겨 주세요.', pageSize: 15, fileWord: '주보' }, opt);
    const T = o.type;
    let posts = [], shown = o.pageSize, sel = o.select || null, pics = [], cover = null, file = null, idx = 0, busy = false, editing = null;

    root.classList.add('t-' + T);   // 앨범은 사진 표지 모아보기 모양
    const titleHint = T === 'file' && o.fileWord === '주보' ? nextSundayTitle() : '';
    root.innerHTML = `
      <div class="sec-head">
        <div><div class="eyebrow">${esc(o.eyebrow)}</div><h2>${esc(o.title)}</h2></div>
        <button type="button" class="btn bd-wbtn"><svg><use href="#i-plus"/></svg>${esc(o.writeLabel)}</button>
      </div>
      <form class="bd-write">
        <label><input class="field" name="title" maxlength="100" placeholder="제목" value="${esc(titleHint)}" required></label>
        ${T === 'file' ? `
          <span class="lab f">${esc(o.fileWord)} 파일 <small>(한글 hwp·hwpx, PDF, 사진)</small></span>
          <div class="file-pick"><div class="ph bd-cov">미리보기</div><div class="info bd-finfo"><b>아직 고른 파일이 없습니다</b><small>파일을 고르면 첫 장이 미리보기로 만들어집니다.</small></div></div>
          <label class="pic-add"><svg><use href="#i-paper"/></svg>${esc(o.fileWord)} 파일 고르기<input type="file" class="bd-file" accept=".hwp,.hwpx,.pdf,.docx,.doc,image/*"></label>
          <label class="pic-add"><svg><use href="#i-photo"/></svg>미리보기 사진 직접 고르기 <small>(첫 장이 안 나올 때)</small><input type="file" class="bd-cfile" accept="image/*"></label>
          <label><span class="lab">메모 <small>(넣지 않아도 됩니다)</small></span><textarea class="field" name="body" rows="3" maxlength="2000"></textarea></label>`
        : T === 'video' ? `
          <label><span class="lab">유튜브 링크 <small>(유튜브에서 '공유' → '복사'한 주소를 붙여 넣으세요)</small></span><input class="field" name="link" inputmode="url" placeholder="https://youtu.be/..." required></label>
          <div class="yt-prev bd-ytprev"></div>
          <label><span class="lab">소개 글 <small>(어떤 찬양인지, 은혜받은 점 등 · 넣지 않아도 됩니다)</small></span><textarea class="field" name="body" rows="4" maxlength="3000"></textarea></label>`
        : `
          <label><textarea class="field" name="body" rows="${T === 'album' ? 3 : 6}" maxlength="10000" placeholder="${T === 'album' ? '사진 설명 (넣지 않아도 됩니다)' : '내용을 쓰세요'}" ${T === 'post' ? 'required' : ''}></textarea></label>
          <div class="pics bd-pics"></div>
          <label class="pic-add"><svg><use href="#i-photo"/></svg>${T === 'album' ? '사진 고르기 (여러 장 한꺼번에 고를 수 있습니다)' : '사진 넣기 (4장까지)'}<input type="file" class="bd-pic" accept="image/*" multiple></label>`}
        <div class="bar bd-bar" hidden><i></i></div>
        <div class="row-btns"><button type="button" class="btn line bd-cancel">취소</button><button type="submit" class="btn">올리기</button></div>
        <div class="msg bd-msg" role="status"></div>
      </form>
      <div class="board">
        <div class="list"><div class="list-items bd-list"></div><button type="button" class="more bd-more" hidden>더 보기</button><nav class="pager bd-pager" aria-label="목록 페이지" hidden></nav></div>
        <article class="viewer bd-view" aria-live="polite"></article>
      </div>`;
    const q = s => root.querySelector(s);
    const wf = q('.bd-write'), msg = q('.bd-msg'), bar = q('.bd-bar');
    if (wf.body) wf.body.closest('label').insertAdjacentHTML('afterend', emoHTML('body'));
    root.addEventListener('click', e => {
      const t = e.target.closest('.emo-btn');
      if (t) { const l = t.nextElementSibling; l.hidden = !l.hidden; t.setAttribute('aria-expanded', String(!l.hidden)); return; }
      const em = e.target.closest('[data-emo]');
      if (em) { const box = em.closest('.emo'); insertAt(box.dataset.for === 'body' ? wf.body : q('.c-in'), em.dataset.emo); }
    });
    root.addEventListener('keydown', e => { if (e.target.closest('.c-in') && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) sendComment(); });
    const canWrite = () => { const u = me(); return u && (!o.admin || u.kind === 'adm'); };
    const syncBtn = () => { q('.bd-wbtn').hidden = !SR.configured || (o.admin && me()?.kind !== 'adm'); };

    /* 목록 · 보기 창 */
    function render(note) {
      const list = q('.bd-list'), view = q('.bd-view');
      syncBtn();
      view.hidden = !!note;
      if (note || !posts.length) {
        list.innerHTML = `<div class="empty-note">${note || o.empty}</div>`;
        view.innerHTML = `<div class="empty-note">${note ? '' : '글을 고르면 이곳에 보입니다.'}</div>`;
        q('.bd-more').hidden = true; q('.bd-pager').hidden = true; return;
      }
      if (!posts.some(p => p.id === sel)) sel = posts[0].id;
      const i0 = posts.findIndex(p => p.id === sel);
      // paged: 한 페이지에 pageSize 개씩, 아래 번호로 넘깁니다 / 아니면 '더 보기'
      const pg = Math.floor(i0 / o.pageSize), pages = Math.ceil(posts.length / o.pageSize);
      if (!o.paged && i0 >= shown) shown = i0 + 1;
      const slice = o.paged ? posts.slice(pg * o.pageSize, (pg + 1) * o.pageSize) : posts.slice(0, shown);
      list.innerHTML = slice.map(p => {
        const im = T === 'video' ? (ytSplit(p.body).id ? ytThumb(ytSplit(p.body).id) : '') : (p.images || [])[0];
        const extra = T === 'album' ? ''
          : T === 'file' || T === 'video' ? '' : ((p.images || []).length ? ` · <span class="n">사진</span>` : '');
        return `<button type="button" class="li${p.id === sel ? ' on' : ''}" data-id="${esc(p.id)}" aria-pressed="${p.id === sel}">
          <span><h3>${esc(p.title)}</h3><div class="meta">${esc(p.author)} · ${fmt(p.createdAt)}${extra}${(p.comments || []).length ? ` · <span class="n">답글 ${p.comments.length}</span>` : ''}</div></span>
          ${im ? `<img class="th${T === 'file' ? ' doc' : T === 'video' ? ' yt' : ''}" src="${esc(im)}" alt="" loading="lazy">` : ''}${T === 'album' ? `<b class="badge">${(p.images || []).length}장</b>` : ''}</button>`;
      }).join('');
      q('.bd-more').hidden = o.paged || posts.length <= shown;
      const pager = q('.bd-pager');
      pager.hidden = !o.paged || pages < 2;
      if (o.paged && pages > 1) {
        const a = Math.max(0, Math.min(pg - 2, pages - 5)), b = Math.min(pages, a + 5);
        pager.innerHTML = `<button type="button" data-pg="${pg - 1}" ${pg ? '' : 'disabled'} aria-label="이전 페이지">‹</button>`
          + Array.from({ length: b - a }, (_, k) => a + k).map(n => `<button type="button" data-pg="${n}" class="${n === pg ? 'on' : ''}" ${n === pg ? 'aria-current="page"' : ''}>${n + 1}</button>`).join('')
          + `<button type="button" data-pg="${pg + 1}" ${pg < pages - 1 ? '' : 'disabled'} aria-label="다음 페이지">›</button>`;
      }
      renderView();
    }
    function renderView() {
      const i = posts.findIndex(p => p.id === sel), p = posts[i], u = me();
      if (!p) return;
      // 쓴 분, 관리자 · 중직자 · 이 게시판 담당자는 고치고 지울 수 있습니다 (최종 판단은 서버가 합니다)
      const canDel = SR.configured && u && (SR.canModerate(o.board) || (u.kind !== 'adm' && u.name && u.name === p.author));
      const imgs = p.images || [];
      let media = '';
      if (T === 'album' && imgs.length) {
        idx = Math.min(idx, imgs.length - 1);
        media = `<div class="alb">
          <div class="alb-stage"><img src="${esc(imgs[idx])}" alt="${esc(p.title)} 사진 ${idx + 1}">
            <button type="button" class="go prev" aria-label="앞 사진" ${idx ? '' : 'disabled'}>‹</button>
            <button type="button" class="go next" aria-label="다음 사진" ${idx < imgs.length - 1 ? '' : 'disabled'}>›</button>
            <span class="cnt">${idx + 1} / ${imgs.length}</span><button type="button" class="full" aria-label="크게 보기">⤢ 크게 보기</button></div>
          <div class="alb-strip">${imgs.map((s, k) => `<button type="button" data-k="${k}" class="${k === idx ? 'on' : ''}" aria-label="사진 ${k + 1}"><img src="${esc(s)}" alt="" loading="lazy"></button>`).join('')}</div>
        </div>`;
      } else if (T === 'video') {
        const v = ytSplit(p.body);
        media = v.id ? `<button type="button" class="yt-card" data-play="${esc(p.id)}" aria-label="${esc(p.title)} 위 창에서 듣기"><img src="${ytThumb(v.id)}" alt=""><span class="yt-btn">▶ 위 창에서 듣기</span></button>
          <div class="dl"><a href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener"><svg><use href="#i-arrow"/></svg>유튜브에서 보기</a></div>` : '';
      } else if (T === 'file') {
        const f = (p.files || [])[0];
        media = (imgs[0] ? imgs.map((s, k) => `<a class="doc-view" href="${esc(s)}" target="_blank" rel="noopener"><img src="${esc(s)}" alt="${esc(p.title)} ${k + 1}면" loading="lazy"></a>`).join('')
          : `<div class="doc-none"><svg><use href="#i-paper"/></svg>미리보기가 없습니다.<br>아래에서 파일을 받아 보세요.</div>`)
          + (p.files || []).map(f => `<div class="dl"><a href="${esc(f.url)}" target="_blank" rel="noopener"><svg><use href="#i-arrow"/></svg>파일 받기 <small>${esc(f.name)} · ${size(f.size)}</small></a></div>`).join('');
      } else if (imgs.length) {
        media = `<div class="imgs">${imgs.map(s => `<img src="${esc(s)}" alt="" loading="lazy">`).join('')}</div>`;
      }
      q('.bd-view').innerHTML = `
        <h3>${esc(p.title)}</h3>
        <div class="meta">${esc(p.author)} · ${fmt(p.createdAt)}${p.updatedAt ? ' (고침)' : ''}${T === 'album' ? ` · 사진 ${imgs.length}장` : ''}</div>
        ${media}
        ${(T === 'video' ? ytSplit(p.body).text : p.body) ? `<p>${esc(T === 'video' ? ytSplit(p.body).text : p.body)}</p>` : ''}
        ${commentsHTML(p)}
        <div class="nav-row">
          <button type="button" data-go="${i - 1}" ${i > 0 ? '' : 'disabled'}>← 최근 글</button>
          ${canDel ? `<span class="mod"><button type="button" class="edit">수정</button><button type="button" class="del">삭제</button></span>` : ''}
          <button type="button" data-go="${i + 1}" ${i < posts.length - 1 ? '' : 'disabled'}>지난 글 →</button>
        </div>`;
      const strip = q('.alb-strip .on');
      if (strip) strip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    /* 답글 */
    function commentsHTML(p) {
      const u = me(), list = p.comments || [];
      const canDelC = c => SR.configured && u && (SR.canModerate(o.board) || (u.kind !== 'adm' && u.name === c.author) || (u.kind === 'adm' && u.name === c.author));
      return `<section class="cmts">
        <h4>답글 <b>${list.length}</b></h4>
        ${list.length ? `<ul>${list.map(c => `<li><div class="c-meta"><b>${esc(c.author)}</b><time>${fmt(c.createdAt)}</time>${canDelC(c) ? `<button type="button" class="c-del" data-cdel="${esc(c.id)}">삭제</button>` : ''}</div><p>${esc(c.body)}</p></li>`).join('')}</ul>` : ''}
        ${!SR.configured ? '' : u ? `<div class="c-form"><textarea class="field c-in" rows="2" maxlength="1000" placeholder="답글을 남겨 주세요"></textarea><div class="c-row">${emoHTML('cmt')}<button type="button" class="btn c-send">답글 달기</button></div><div class="c-msg" role="status"></div></div>`
          : `<button type="button" class="btn line c-login">로그인하고 답글 달기</button>`}
      </section>`;
    }
    async function sendComment() {
      const p = posts.find(x => x.id === sel), ta = q('.c-in'), btn = q('.c-send'), m = q('.c-msg');
      if (!p || !ta) return;
      const body = ta.value.trim(); if (!body) { ta.focus(); return; }
      btn.disabled = true; m.textContent = '올리는 중…';
      try {
        const out = await SR.postJSON({ action: 'comment', board: o.board, postId: p.id, body, ...auth() });
        if (!out.ok) throw new Error(out.error);
        (p.comments = p.comments || []).push(out.comment);
        render(); o.onPosts && o.onPosts(posts);
        q('.cmts li:last-child')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch (err) { btn.disabled = false; m.textContent = err.message || '답글을 올리지 못했습니다.'; }
    }
    const choose = id => {
      sel = id; idx = 0; render();
      o.onSelect && o.onSelect(id);
      if (T === 'album' || matchMedia('(max-width:960px)').matches) q('.bd-view').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const showPic = k => { const p = posts.find(x => x.id === sel); if (!p) return; idx = Math.max(0, Math.min((p.images || []).length - 1, k)); renderView(); };

    q('.bd-list').addEventListener('click', e => { const b = e.target.closest('.li'); if (b) choose(b.dataset.id); });
    q('.bd-more').addEventListener('click', () => { shown += o.pageSize; render(); });
    q('.bd-pager').addEventListener('click', e => {   // 페이지를 넘기면 그 페이지 첫 글을 보여 줍니다
      const b = e.target.closest('[data-pg]'); if (!b || b.disabled) return;
      const p = posts[+b.dataset.pg * o.pageSize]; if (p) { sel = p.id; idx = 0; render(); }
    });
    q('.bd-view').addEventListener('click', async e => {
      const g = e.target.closest('[data-go]');
      if (g) { if (!g.disabled) { const p = posts[+g.dataset.go]; if (p) choose(p.id); } return; }
      if (e.target.closest('.alb-stage .full')) { const st = q('.alb-stage'); try { document.fullscreenElement ? document.exitFullscreen() : (st.requestFullscreen || st.webkitRequestFullscreen).call(st); } catch (err) {} return; }
      if (e.target.closest('.prev')) return showPic(idx - 1);
      if (e.target.closest('.next')) return showPic(idx + 1);
      const k = e.target.closest('[data-k]'); if (k) return showPic(+k.dataset.k);
      if (e.target.closest('.c-send')) return sendComment();
      if (e.target.closest('.c-login')) return SR.openLogin();
      const cd = e.target.closest('[data-cdel]');
      if (cd) {
        if (!confirm('이 답글을 삭제할까요?')) return;
        try {
          const out = await SR.postJSON({ action: 'delcomment', board: o.board, id: cd.dataset.cdel, ...auth() });
          if (!out.ok) throw new Error(out.error);
          const p = posts.find(x => x.id === sel); if (p) p.comments = (p.comments || []).filter(c => c.id !== cd.dataset.cdel);
          render(); o.onPosts && o.onPosts(posts);
        } catch (err) { alert(err.message || '삭제하지 못했습니다.'); }
        return;
      }
      if (e.target.closest('.emo')) return;
      const pl = e.target.closest('[data-play]'); if (pl) { const p = posts.find(x => x.id === pl.dataset.play); if (p && o.onPlay) o.onPlay(p); return; }
      if (e.target.closest('.edit')) {
        const p = posts.find(x => x.id === sel); if (!p) return;
        reset(); editing = p.id;
        wf.classList.add('show', 'editing'); wf.title.value = p.title; if (T === 'video') { const v = ytSplit(p.body); wf.link.value = v.id ? 'https://youtu.be/' + v.id : ''; wf.body.value = v.text; drawYt(); } else if (wf.body) wf.body.value = p.body || '';
        wf.querySelector('[type="submit"]').textContent = '고친 내용 저장';
        wf.scrollIntoView({ behavior: 'smooth', block: 'center' }); wf.title.focus({ preventScroll: true });
        return;
      }
      if (!e.target.closest('.del') || !confirm('이 글을 삭제할까요?')) return;
      try {
        const out = await SR.postJSON({ action: 'delete', board: o.board, id: sel, ...auth() });
        if (!out.ok) throw new Error(out.error);
        posts = posts.filter(p => p.id !== sel); sel = null; render(); o.onPosts && o.onPosts(posts);
      } catch (err) { alert(err.message || '삭제하지 못했습니다.'); }
    });
    // 앨범: 손가락으로 밀어서 넘기기
    let sx = null;
    q('.bd-view').addEventListener('pointerdown', e => { if (e.target.closest('.alb-stage')) sx = e.clientX; });
    q('.bd-view').addEventListener('pointerup', e => { if (sx == null) return; const dx = e.clientX - sx; sx = null; if (Math.abs(dx) > 40) showPic(idx + (dx < 0 ? 1 : -1)); });
    root.addEventListener('keydown', e => { if (T === 'album' && e.target.closest('.alb')) { if (e.key === 'ArrowLeft') showPic(idx - 1); if (e.key === 'ArrowRight') showPic(idx + 1); } });

    /* 글쓰기 */
    const bodyOut = () => T === 'video' ? ytJoin(ytId(wf.link.value), (wf.body?.value || '').trim()) : (wf.body?.value || '').trim();
    function drawYt() {
      const box = q('.bd-ytprev'); if (!box) return;
      const id = ytId(wf.link.value);
      box.innerHTML = id ? `<img src="${ytThumb(id)}" alt=""><span>링크 확인됨 ✔</span>` : (wf.link.value.trim() ? '<span class="bad">유튜브 주소가 아닌 것 같습니다.</span>' : '');
    }
    wf.link?.addEventListener('input', drawYt);
    const reset = () => { editing = null; wf.classList.remove('editing'); wf.querySelector('[type="submit"]').textContent = '올리기'; wf.reset(); if (titleHint) wf.title.value = nextSundayTitle(); pics = []; cover = null; file = null; drawPics(); drawFile(); drawYt(); msg.textContent = ''; bar.hidden = true; };
    function drawPics() {
      const box = q('.bd-pics'); if (!box) return;
      const show = T === 'album' ? pics.slice(0, 23) : pics;
      box.innerHTML = show.map((p, i) => `<div class="pic"><img src="${p.thumb || p}" alt=""><button type="button" data-i="${i}" aria-label="사진 빼기">×</button></div>`).join('')
        + (pics.length ? `<span class="cnt">${pics.length > show.length ? `외 ${pics.length - show.length}장 · ` : ''}모두 ${pics.length}장</span>` : '');
    }
    function drawFile() {
      if (T !== 'file') return;
      const cv = q('.bd-cov');
      cv.outerHTML = cover ? `<img class="cover bd-cov" src="${cover}" alt="첫 장 미리보기">` : `<div class="ph bd-cov">${file ? '미리보기를<br>만들지 못했습니다' : '미리보기'}</div>`;
      q('.bd-finfo').innerHTML = file ? `<b>${esc(file.name)}</b><small>${size(file.size)}${cover ? ' · 첫 장 미리보기 준비됨' : ' · 아래에서 미리보기 사진을 직접 골라 주세요'}</small>`
        : `<b>아직 고른 파일이 없습니다</b><small>파일을 고르면 첫 장이 미리보기로 만들어집니다.</small>`;
    }
    q('.bd-wbtn').addEventListener('click', () => {
      if (!SR.configured) { alert('게시판은 준비 중입니다.'); return; }
      if (!me()) { SR.openLogin(); return; }
      if (!canWrite()) { alert('이 게시판은 관리자만 글을 쓸 수 있습니다.'); return; }
      if (editing) reset();
      wf.classList.add('show'); wf.title.focus();
    });
    q('.bd-cancel').addEventListener('click', () => { if (!busy) { reset(); wf.classList.remove('show'); } });
    q('.bd-pics')?.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { pics.splice(+b.dataset.i, 1); drawPics(); } });
    q('.bd-pic')?.addEventListener('change', async e => {
      const max = T === 'album' ? 200 : 4;
      const files = [...e.target.files].slice(0, max - pics.length); e.target.value = '';
      msg.className = 'msg ok'; msg.textContent = files.length > 3 ? `사진 ${files.length}장을 준비하는 중…` : '';
      for (const f of files) { try { const d = await shrink(f); pics.push(T === 'album' ? { data: d, thumb: d } : d); } catch (err) {} if (T === 'album' && pics.length % 6 === 0) drawPics(); }
      drawPics(); msg.textContent = '';
    });
    q('.bd-file')?.addEventListener('change', async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      if (f.size > 25 * 1024 * 1024) { alert('25MB보다 큰 파일은 올릴 수 없습니다.'); return; }
      file = f; cover = null; drawFile();
      q('.bd-finfo small').textContent = '첫 장 미리보기를 만드는 중…';
      cover = await makeCover(f); drawFile();
    });
    q('.bd-cfile')?.addEventListener('change', async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try { cover = await shrink(f, 1600, 0.85); } catch (err) {} drawFile();
    });

    async function pool(items, n, fn) {   // 사진을 3장씩 동시에 올립니다
      const out = new Array(items.length); let k = 0;
      await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (k < items.length) { const i = k++; out[i] = await fn(items[i], i); } }));
      return out;
    }
    wf.addEventListener('submit', async e => {
      e.preventDefault();
      if (busy) return;
      if (!me()) { SR.openLogin(); return; }
      const btn = wf.querySelector('[type="submit"]'), A = auth();
      if (editing) {   // 글 고치기: 제목과 내용만
        busy = true; btn.disabled = true; msg.className = 'msg ok'; msg.textContent = '저장하는 중…';
        try {
          const out = await SR.postJSON({ action: 'edit', board: o.board, id: editing, title: wf.title.value.trim(), body: bodyOut(), ...A });
          if (!out.ok) throw new Error(out.error);
          const p = posts.find(x => x.id === editing);
          if (p) Object.assign(p, { title: out.title, body: out.body, updatedAt: out.updatedAt });
          sel = editing; reset(); wf.classList.remove('show'); render(); o.onPosts && o.onPosts(posts);
        } catch (err) { msg.className = 'msg'; msg.textContent = err.message || '저장하지 못했습니다.'; }
        finally { busy = false; btn.disabled = false; }
        return;
      }
      if (T === 'video' && !ytId(wf.link.value)) { msg.className = 'msg'; msg.textContent = '유튜브 링크를 확인해 주세요. (유튜브에서 공유 → 복사한 주소)'; return; }
      if (T === 'file' && !file) { msg.className = 'msg'; msg.textContent = o.fileWord + ' 파일을 골라 주세요.'; return; }
      if (T === 'album' && !pics.length) { msg.className = 'msg'; msg.textContent = '사진을 골라 주세요.'; return; }
      busy = true; btn.disabled = true; msg.className = 'msg ok';
      const step = (t, r) => { msg.textContent = t; if (r != null) { bar.hidden = false; bar.firstChild.style.width = Math.round(r * 100) + '%'; } };
      try {
        const body = { action: 'post', board: o.board, title: wf.title.value.trim(), body: bodyOut(), images: [], files: [], ...A };
        if (T === 'post') { step(pics.length ? '사진과 함께 올리는 중…' : '올리는 중…'); body.images = pics; }
        if (T === 'file') {
          step(o.fileWord + ' 파일을 올리는 중…', 0.15);
          const up = await SR.postJSON({ action: 'upload', board: o.board, kind: 'file', fileName: file.name, data: await readURL(file), ...A });
          if (!up.ok) throw new Error(up.error);
          body.files = [up.file]; if (cover) body.images = [cover];
          step('거의 다 되었습니다…', 0.8);
        }
        if (T === 'album') {
          let done = 0;
          body.images = await pool(pics, 3, async p => {
            const up = await SR.postJSON({ action: 'upload', board: o.board, kind: 'image', data: p.data, ...A });
            if (!up.ok) throw new Error(up.error);
            step(`사진 올리는 중… ${++done} / ${pics.length}`, done / pics.length * 0.95);
            return up.url;
          });
        }
        const out = await SR.postJSON(body);
        if (!out.ok) throw new Error(out.error);
        step('올렸습니다.', 1);
        posts.unshift(out.post); sel = out.post.id; idx = 0;
        reset(); wf.classList.remove('show'); render(); o.onPosts && o.onPosts(posts);
      } catch (err) { msg.className = 'msg'; msg.textContent = err.message || '올리지 못했습니다. 잠시 후 다시 시도해 주세요.'; }
      finally { busy = false; btn.disabled = false; }
    });

    async function load() {
      syncBtn();
      if (!SR.configured) return render(o.notReady || '게시판은 준비 중입니다.<br>곧 이곳에서 소식을 나눌 수 있습니다.');
      render('글을 불러오는 중…');
      try {
        const b = await SR.getJSON({ action: 'board', board: o.board });
        if (!b.ok) throw new Error();
        posts = b.posts || []; render(); o.onPosts && o.onPosts(posts);
      } catch (e) { render('글을 불러오지 못했습니다. 잠시 후 다시 열어 주세요.'); }
    }
    document.addEventListener('sr-login', () => (posts.length ? render() : syncBtn()));
    load();
    return { reload: load, get posts() { return posts; }, select: id => { sel = id; render(); } };
  }

  function nextSundayTitle() {
    const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
    return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 주보`;
  }

  window.SRBoard = { mount, makeCover, shrink, ytId, ytSplit };
})();
