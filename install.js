/* 스마트폰 홈 화면에 '송림교회' 앱으로 설치하기
   - 안드로이드(크롬·삼성 인터넷): [설치] 단추를 누르면 바로 설치 창이 뜹니다.
   - 아이폰(사파리): 공유 단추 → '홈 화면에 추가' 방법을 그림으로 알려 줍니다.
   - 카카오톡 안에서 열었을 때: 크롬/사파리로 열어 달라고 알려 줍니다.
   첫 화면에서 안내 띠를 한 번 보여 주고, 닫으면 2주 동안 다시 띄우지 않습니다.
   [data-app-install] 이 붙은 단추(첫 화면 맨 아래)는 언제든 누를 수 있습니다. */
(() => {
  if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
  const ua = navigator.userAgent;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const inapp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line\//i.test(ua);
  const mobile = ios || /Android/i.test(ua);
  let deferred = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; banner(); });
  addEventListener('appinstalled', () => { close(); deferred = null; });

  const css = `
  .app-ban{position:fixed;left:12px;right:12px;bottom:calc(84px + env(safe-area-inset-bottom));z-index:70;display:flex;align-items:center;gap:12px;padding:12px 12px 12px 14px;border-radius:18px;background:#fffdf8;color:#1d2a22;box-shadow:0 18px 40px -12px rgba(16,41,31,.45),0 0 0 1px rgba(16,41,31,.08);font:14px/1.4 'Noto Sans KR',sans-serif;transform:translateY(140%);opacity:0;transition:transform .5s cubic-bezier(.2,.8,.2,1),opacity .4s}
  .app-ban.on{transform:none;opacity:1}
  .app-ban img{width:46px;height:46px;border-radius:12px;flex:none;box-shadow:0 2px 8px rgba(0,0,0,.12)}
  .app-ban div{flex:1;min-width:0}.app-ban b{display:block;font-size:15px}.app-ban small{color:#6b6152;font-size:12.5px}
  .app-ban .go{flex:none;border:0;border-radius:20px;padding:9px 16px;background:#10291f;color:#f4e6c4;font:700 14px 'Noto Sans KR',sans-serif}
  .app-ban .x{flex:none;border:0;background:none;color:#9a8f7c;font-size:22px;line-height:1;padding:4px 2px}
  .app-dlg{position:fixed;inset:0;z-index:90;display:grid;place-items:end center;background:rgba(10,20,15,.55);padding:16px;opacity:0;transition:opacity .3s}
  .app-dlg.on{opacity:1}
  .app-dlg section{width:100%;max-width:420px;border-radius:22px;background:#fffdf8;color:#1d2a22;padding:24px 22px calc(20px + env(safe-area-inset-bottom));font:15px/1.6 'Noto Sans KR',sans-serif;box-shadow:0 20px 50px rgba(0,0,0,.35)}
  .app-dlg h3{display:flex;align-items:center;gap:10px;font-size:18px;margin:0 0 14px}.app-dlg h3 img{width:38px;height:38px;border-radius:10px}
  .app-dlg ol{margin:0;padding-left:22px}.app-dlg li{margin:8px 0}.app-dlg .k{display:inline-flex;align-items:center;gap:4px;padding:1px 8px;border-radius:7px;background:#efe8d8;font-weight:700}
  .app-dlg .k svg{width:16px;height:16px}
  .app-dlg button{display:block;width:100%;margin-top:18px;border:0;border-radius:14px;padding:13px;background:#10291f;color:#f4e6c4;font:700 15px 'Noto Sans KR',sans-serif}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const share = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M5 11v9h14v-9"/></svg>';

  function guide() {
    let body;
    if (inapp) body = `<p>지금은 카카오톡(또는 다른 앱) 안의 화면이라 설치할 수 없습니다.</p><ol><li>오른쪽 위나 아래의 <span class="k">⋮</span> 또는 <span class="k">공유</span> 단추를 누르고</li><li><b>${ios ? '사파리로 열기' : '다른 브라우저로 열기(크롬)'}</b>를 고른 뒤</li><li>다시 <b>앱 설치</b>를 눌러 주세요.</li></ol>`;
    else if (ios) body = `<ol><li>사파리 아래쪽(또는 위쪽)의 <span class="k">${share}공유</span> 단추를 누릅니다.</li><li>목록을 올려서 <span class="k">＋ 홈 화면에 추가</span>를 누릅니다.</li><li>오른쪽 위 <b>추가</b>를 누르면 홈 화면에 <b>송림교회</b> 아이콘이 생깁니다.</li></ol>`;
    else body = `<ol><li>브라우저 오른쪽 위 <span class="k">⋮</span> 메뉴를 누릅니다.</li><li><span class="k">앱 설치</span> 또는 <span class="k">홈 화면에 추가</span>를 누릅니다.</li><li>홈 화면에 <b>송림교회</b> 아이콘이 생깁니다.</li></ol>`;
    const d = document.createElement('div'); d.className = 'app-dlg';
    d.innerHTML = `<section role="dialog" aria-label="앱 설치 방법"><h3><img src="/img/icon-192.png" alt="">송림교회 앱 설치하기</h3>${body}<button type="button">확인</button></section>`;
    d.addEventListener('click', e => { if (e.target === d || e.target.tagName === 'BUTTON') { d.classList.remove('on'); setTimeout(() => d.remove(), 300); } });
    document.body.appendChild(d); requestAnimationFrame(() => d.classList.add('on'));
  }
  function install() {
    if (standalone) return alert('이미 앱으로 열려 있습니다.');
    if (deferred) { deferred.prompt(); deferred.userChoice.finally(() => { deferred = null; close(); }); return; }
    guide();
  }
  window.SRinstall = install;
  document.addEventListener('click', e => { const b = e.target.closest('[data-app-install]'); if (b) { e.preventDefault(); install(); } });

  let ban = null;
  function close() { if (ban) { ban.classList.remove('on'); const b = ban; ban = null; setTimeout(() => b.remove(), 500); } }
  function banner() {
    if (ban || standalone || !mobile || !document.body.hasAttribute('data-app-banner')) return;
    if (+localStorage.getItem('srAppHide') > Date.now()) return;
    if (!deferred && !ios && !inapp) return;   // 안드로이드는 설치 준비가 된 뒤에만 띄웁니다
    ban = document.createElement('div'); ban.className = 'app-ban';
    ban.innerHTML = `<img src="/img/icon-192.png" alt=""><div><b>송림교회 앱 설치</b><small>홈 화면에서 바로 열 수 있어요</small></div><button type="button" class="go">설치</button><button type="button" class="x" aria-label="닫기">×</button>`;
    ban.querySelector('.go').onclick = install;
    ban.querySelector('.x').onclick = () => { localStorage.setItem('srAppHide', Date.now() + 14 * 864e5); close(); };
    document.body.appendChild(ban); setTimeout(() => ban && ban.classList.add('on'), 50);
  }
  addEventListener('load', () => setTimeout(banner, 4000));
})();
