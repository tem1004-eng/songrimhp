"""videos.json(최근 설교 영상)과 plan.json으로 rss.xml을 만듭니다.
네이버 서치어드바이저 '요청 → RSS 제출'에 https://gmsrc.kr/rss.xml 을 넣으면
새 설교 영상이 올라올 때마다 네이버가 홈페이지 소식을 빨리 알아챕니다."""
import json, datetime, html, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
B = 'https://gmsrc.kr/'
vids = json.loads((ROOT / 'videos.json').read_text(encoding='utf-8')).get('videos', [])[:20]
def rfc(d):
    try: t = datetime.datetime.strptime(d, '%Y-%m-%d').replace(hour=12, tzinfo=datetime.timezone(datetime.timedelta(hours=9)))
    except Exception: t = datetime.datetime.now(datetime.timezone.utc)
    return t.strftime('%a, %d %b %Y %H:%M:%S %z')
items = []
for v in vids:
    if not v.get('id'): continue
    title = f"[설교] {v.get('title','')} ({v.get('date','')})"
    link = f"{B}news.html?t=sermon"
    desc = f"구미송림교회 주일 설교 영상: {v.get('full') or v.get('title','')}. 유튜브 https://www.youtube.com/watch?v={v['id']}"
    items.append(f"""  <item>
    <title>{html.escape(title)}</title>
    <link>{html.escape(link)}</link>
    <guid isPermaLink="false">yt-{html.escape(v['id'])}</guid>
    <pubDate>{rfc(v.get('date',''))}</pubDate>
    <description>{html.escape(desc)}</description>
  </item>""")
last = rfc(vids[0]['date']) if vids and vids[0].get('date') else rfc('')
rss = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>구미송림교회</title>
  <link>{B}</link>
  <description>구미송림교회(경북 구미시 고아읍 들성로 9길 4-53) 공식 홈페이지 - 설교 영상과 교회 소식</description>
  <language>ko</language>
  <lastBuildDate>{last}</lastBuildDate>
{chr(10).join(items)}
</channel>
</rss>
"""
(ROOT / 'rss.xml').write_text(rss, encoding='utf-8')
print('rss.xml', len(items), 'items')
