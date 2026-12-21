# 구미송림교회 홈페이지

단일 HTML 파일(`index.html`)로 된 정적 홈페이지입니다. 서버 설치 없이 바로 올릴 수 있습니다.

## 올리는 방법 (GitHub Pages)
1. GitHub 저장소(예: songrimhp)에서 기존 파일을 지웁니다.
2. 이 폴더의 `index.html`, `.nojekyll`, `README.md`를 업로드합니다.
3. Settings → Pages → Source를 `Deploy from a branch`, 브랜치 `main`, 폴더 `/ (root)`로 저장합니다.
4. 몇 분 뒤 `https://<계정>.github.io/<저장소>/` 주소로 접속됩니다.

## 교회 호스팅이나 다른 서버에 올리는 방법
`index.html` 파일 하나만 웹 루트(public_html 등)에 올리면 됩니다.

## 나중에 고칠 곳
- 첫 화면 사진: `index.html`의 `.hero` 스타일에서 `var(--hero-photo,none)`을 `url('photo/church.jpg')`처럼 사진 경로로 바꿉니다.
- 교회 소개 사진: `.about-art` 안의 주석을 참고해 `<img src="photo/about.jpg" alt="교회 전경">`을 넣습니다.
- 지도: "네이버 지도", "카카오맵" 버튼이 주소 검색으로 연결되어 있습니다. 교회 장소 페이지 주소를 알면 그 링크로 바꾸면 더 정확합니다.
- 게시판(공지, 주보, 앨범, 설교): 현재 기존 구미송림교회 사이트 링크로 연결되어 있습니다. 새 사이트로 옮기면 링크를 바꿔야 합니다.
