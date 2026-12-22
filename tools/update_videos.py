"""구미송림교회 유튜브 채널의 최근 설교 영상 목록을 videos.json 으로 저장합니다.
GitHub Actions(.github/workflows/videos.yml)가 몇 시간마다 실행합니다.
직접 실행: python3 tools/update_videos.py
"""
import json, re, sys, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta

CHANNEL = 'UCmUaO671PLcRWQmWs-qhLdg'
UPLOADS = 'UU' + CHANNEL[2:]
COUNT = 20
OUT = 'videos.json'
HEAD = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
        'Accept-Language': 'ko-KR,ko;q=0.9'}


def get(url):
    req = urllib.request.Request(url, headers=HEAD)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode('utf-8')


def from_playlist():
    """재생목록 페이지에서 최근 영상 (보통 100개까지 들어 있음)"""
    html = get(f'https://www.youtube.com/playlist?list={UPLOADS}')
    m = re.search(r'var ytInitialData = (\{.*?\});</script>', html, re.S)
    data = json.loads(m.group(1))
    found = []

    def walk(o):
        if isinstance(o, dict):
            l = o.get('lockupViewModel')
            if l and l.get('contentType') == 'LOCKUP_CONTENT_TYPE_VIDEO':
                t = l['metadata']['lockupMetadataViewModel']['title']['content']
                found.append({'id': l['contentId'], 'title': t})
            r = o.get('playlistVideoRenderer')
            if r and r.get('videoId'):
                t = ''.join(x.get('text', '') for x in r.get('title', {}).get('runs', []))
                found.append({'id': r['videoId'], 'title': t})
            for v in o.values():
                walk(v)
        elif isinstance(o, list):
            for v in o:
                walk(v)
    walk(data)
    seen, out = set(), []
    for v in found:
        if v['id'] not in seen:
            seen.add(v['id']); out.append(v)
    return out


def from_rss():
    """RSS: 최근 15개와 올린 날짜"""
    ns = {'a': 'http://www.w3.org/2005/Atom', 'yt': 'http://www.youtube.com/xml/schemas/2015'}
    root = ET.fromstring(get(f'https://www.youtube.com/feeds/videos.xml?playlist_id={UPLOADS}'))
    return [{'id': e.find('yt:videoId', ns).text, 'title': e.find('a:title', ns).text,
             'published': e.find('a:published', ns).text} for e in root.findall('a:entry', ns)]


def main():
    vids, rss = [], []
    try:
        rss = from_rss()
    except Exception as e:
        print('RSS 실패:', e, file=sys.stderr)
    try:
        vids = from_playlist()
    except Exception as e:
        print('재생목록 페이지 실패:', e, file=sys.stderr)
    if len(vids) < len(rss):
        vids = rss
    if not vids:
        print('영상 목록을 가져오지 못했습니다. 기존 파일을 그대로 둡니다.')
        return
    pub = {v['id']: v.get('published', '') for v in rss}
    out = []
    for v in vids[:COUNT]:
        title = v['title'].strip()
        date = ''
        m = re.match(r'^\[\s*(\d{4})[\s.\-/]+(\d{1,2})[\s.\-/]+(\d{1,2})\s*\]\s*', title)
        if m:
            date = f'{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}'
            title = title[m.end():]
        elif pub.get(v['id']):
            date = datetime.fromisoformat(pub[v['id']]).astimezone(timezone(timedelta(hours=9))).strftime('%Y-%m-%d')
        title = title.strip().strip('"“”').strip() or v['title']
        out.append({'id': v['id'], 'title': title, 'date': date, 'full': v['title'].strip()})
    old = None
    try:
        old = json.load(open(OUT, encoding='utf-8')).get('videos')
    except Exception:
        pass
    if old == out:
        print('바뀐 영상이 없습니다.')
        return
    json.dump({'channel': CHANNEL, 'updated': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'videos': out},
              open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(f'{len(out)}개 저장:', out[0]['date'], out[0]['title'])


if __name__ == '__main__':
    main()
