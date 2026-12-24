/* 선교·말씀 안의 네 페이지(국내·해외 선교 · 오늘의 QT · 성경 읽기 · 찬송가와 찬양 듣기)를
 * 위쪽 메뉴 바로 아래 줄에 늘 보여 주어, 어디서든 한 번에 옮겨 갈 수 있게 합니다.
 * 각 페이지의 </header> 바로 뒤에서 불러 씁니다. */
(() => {
  const PAGES = [['mission.html', '국내·해외 선교'], ['qt.html', '오늘의 QT'], ['bible.html', '성경 읽기'], ['hymn.html', '찬송가와 찬양 듣기']];
  const here = (location.pathname.split('/').pop() || '').toLowerCase();
  const header = document.getElementById('header');
  if (!header) return;
  const st = document.createElement('style');
  st.textContent = `
  .mw-sub{display:flex;align-items:center;gap:2px;overflow-x:auto;scrollbar-width:none;height:42px;padding:0 max(16px,calc((100% - 1100px)/2 + 22px));background:rgba(5,16,11,.32);border-top:1px solid rgba(255,255,255,.1);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}
  .mw-sub::-webkit-scrollbar{display:none}
  .mw-sub .mw-lab{flex:none;display:inline-flex;align-items:center;gap:8px;margin-right:12px;padding-right:14px;border-right:1px solid rgba(255,255,255,.2);font-size:12.5px;font-weight:700;letter-spacing:.04em;color:var(--gold2,#e6cf9b);white-space:nowrap}
  .mw-sub .mw-lab::before{content:"";width:7px;height:7px;border-left:1.5px solid currentColor;border-bottom:1.5px solid currentColor;margin-top:-4px}
  .mw-sub a{position:relative;flex:none;display:inline-flex;align-items:center;height:42px;padding:0 13px;color:rgba(255,255,255,.72);font-size:13.5px;font-weight:500;text-decoration:none;transition:color .2s}
  .mw-sub a:hover{color:#fff}
  .mw-sub a::after{content:"";position:absolute;left:13px;right:13px;bottom:0;height:2px;border-radius:2px;background:var(--gold2,#e6cf9b);transform:scaleX(0);transition:transform .25s}
  .mw-sub a:hover::after{transform:scaleX(.5)}
  .mw-sub a.on{color:#fff;font-weight:700}
  .mw-sub a.on::after{transform:none}
  header.solid .mw-sub{background:#f3efe4;border-top-color:var(--line,#e3ddd0)}
  header.solid .mw-sub .mw-lab{color:var(--gold,#b48a3c);border-right-color:var(--line,#e3ddd0)}
  header.solid .mw-sub a{color:var(--sub,#5b5b5b)}
  header.solid .mw-sub a:hover,header.solid .mw-sub a.on{color:var(--ink,#1b1b1b)}
  header.solid .mw-sub a::after{background:var(--pine,#10291f)}
  body.mw .p-top,body.mw .hy-top{padding-top:150px}
  /* 제목 부분 배경: 십자가 · 성경 · 세계 지도 (메뉴 아래에서 시작해 위쪽은 부드럽게 스며들고, 글씨가 잘 보이게 어두운 막을 덮습니다) */
  body.mw .p-top,body.mw .hy-top{isolation:isolate;overflow:hidden}
  body.mw .p-top::before,body.mw .hy-top::before{content:"";position:absolute;left:0;right:0;top:var(--mw-hh,106px);height:max(340px,calc(100vw / 2.21));z-index:-2;pointer-events:none;
    background:url(img/mission-hero.jpg) 22% 50%/cover no-repeat;background-image:image-set(url(img/mission-hero.webp) type("image/webp"),url(img/mission-hero.jpg) type("image/jpeg"));
    -webkit-mask-image:linear-gradient(180deg,transparent 0,rgba(0,0,0,.5) 40px,#000 110px,#000 72%,transparent 100%);mask-image:linear-gradient(180deg,transparent 0,rgba(0,0,0,.5) 40px,#000 110px,#000 72%,transparent 100%)}
  body.mw .p-top::after,body.mw .hy-top::after{content:"";position:absolute;inset:0;z-index:-1;pointer-events:none;
    background:linear-gradient(90deg,rgba(8,30,22,.45) 0%,rgba(8,30,22,.28) 45%,rgba(8,30,22,.05) 100%)}
  body.mw .hy-top::after{background:linear-gradient(90deg,rgba(8,30,22,.45) 0%,rgba(8,30,22,.28) 45%,rgba(8,30,22,.05) 100%)}
  body.mw .p-top .wrap,body.mw .hy-top .wrap{position:relative}
  body.mw .p-top h1,body.mw .hy-top h1,body.mw .p-top .lead,body.mw .hy-top .lead{text-shadow:0 2px 14px rgba(0,20,12,.55)}
  @media (max-width:640px){
    .mw-sub{height:38px;padding:0 12px}
    .mw-sub .mw-lab{margin-right:6px;padding-right:10px;font-size:12px}
    .mw-sub a{height:38px;padding:0 10px;font-size:13px}
    .mw-sub a::after{left:10px;right:10px}
    body.mw .p-top,body.mw .hy-top{padding-top:134px}
  }`;
  document.head.appendChild(st);
  const fitHH = () => document.documentElement.style.setProperty('--mw-hh', Math.round(header.getBoundingClientRect().height) + 'px');
  addEventListener('resize', fitHH); if (window.ResizeObserver) new ResizeObserver(fitHH).observe(header);
  requestAnimationFrame(fitHH);
  const nav = document.createElement('nav');
  nav.className = 'mw-sub'; nav.setAttribute('aria-label', '선교·말씀 메뉴');
  nav.innerHTML = '<span class="mw-lab">선교·말씀</span>' + PAGES.map(([f, t]) => `<a href="${f}"${f === here ? ' class="on" aria-current="page"' : ''}>${t}</a>`).join('');
  header.appendChild(nav);
  document.body.classList.add('mw');
  nav.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
})();
