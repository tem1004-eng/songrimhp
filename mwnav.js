/* 선교·말씀 안의 네 페이지(국내·해외 선교 · 오늘의 QT · 성경 읽기 · 찬송가 듣기)를
 * 위쪽 메뉴 바로 아래 줄에 늘 보여 주어, 어디서든 한 번에 옮겨 갈 수 있게 합니다.
 * 각 페이지의 </header> 바로 뒤에서 불러 씁니다. */
(() => {
  const PAGES = [['mission.html', '국내·해외 선교'], ['qt.html', '오늘의 QT'], ['bible.html', '성경 읽기'], ['hymn.html', '찬송가 듣기']];
  const here = (location.pathname.split('/').pop() || '').toLowerCase();
  const header = document.getElementById('header');
  if (!header) return;
  const st = document.createElement('style');
  st.textContent = `
  .mw-sub{display:flex;gap:6px;justify-content:center;overflow-x:auto;scrollbar-width:none;padding:2px 16px 10px}
  .mw-sub::-webkit-scrollbar{display:none}
  .mw-sub a{flex:none;display:inline-flex;align-items:center;height:34px;padding:0 16px;border-radius:999px;border:1px solid rgba(255,255,255,.28);background:rgba(255,255,255,.06);color:rgba(255,255,255,.88);font-size:13.5px;font-weight:500;text-decoration:none;transition:background .25s,color .25s,border-color .25s}
  .mw-sub a:hover{background:rgba(255,255,255,.16);color:#fff}
  .mw-sub a.on{background:var(--gold2,#e6cf9b);border-color:var(--gold2,#e6cf9b);color:var(--pine,#10291f);font-weight:700}
  header.solid .mw-sub a{background:#fff;border-color:var(--line,#e3ddd0);color:var(--ink,#1b1b1b)}
  header.solid .mw-sub a:hover{border-color:var(--gold,#c9a45c)}
  header.solid .mw-sub a.on{background:var(--pine,#10291f);border-color:var(--pine,#10291f);color:#fff}
  body.mw .p-top,body.mw .hy-top{padding-top:150px}
  @media (max-width:640px){
    .mw-sub{justify-content:flex-start;padding:0 12px 8px;gap:5px}
    .mw-sub a{height:32px;padding:0 13px;font-size:13px}
    body.mw .p-top,body.mw .hy-top{padding-top:134px}
  }`;
  document.head.appendChild(st);
  const nav = document.createElement('nav');
  nav.className = 'mw-sub'; nav.setAttribute('aria-label', '선교·말씀 메뉴');
  nav.innerHTML = PAGES.map(([f, t]) => `<a href="${f}"${f === here ? ' class="on" aria-current="page"' : ''}>${t}</a>`).join('');
  header.appendChild(nav);
  document.body.classList.add('mw');
  nav.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
})();
