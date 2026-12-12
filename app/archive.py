"""Read-only HTTP projections and on-disk snapshots for the portal.

Only the collector writes. Browsers can retrieve a snapshot or search indexed
entry text, never trigger a scrape or an LLM request.
"""
import datetime as dt
import json
import re
import sqlite3
from contextlib import closing

CST = dt.timezone(dt.timedelta(hours=8))
FILE = 'archives.sqlite3'
SECTIONS = ('repos', 'news')
PERIODS = ('week', 'month')
KINDS = SECTIONS + PERIODS
ITEM_FIELDS = (
    'title', 'url', 'description', 'meta', 'rank', 'ai_related', 'language',
    'week_text', 'week_stars', 'stars', 'forks', 'topics', 'license', 'pushed_at',
    'teaser', 'excerpt', 'display_title', 'topic', 'analysis', 'analysis_at',
    'analysis_source', 'history', 'as_of', 'time', 'source', 'stale', 'change',
)
REPORT_FIELDS = ('text', 'headline', 'picks', 'generated', 'updated_at', 'count', 'start', 'end', 'samples')
SCHEMA = """
CREATE TABLE IF NOT EXISTS snapshots (
    kind TEXT NOT NULL, day TEXT NOT NULL, updated TEXT NOT NULL,
    count INTEGER NOT NULL, content TEXT NOT NULL,
    PRIMARY KEY (kind, day)
);
CREATE TABLE IF NOT EXISTS entries (
    kind TEXT NOT NULL, day TEXT NOT NULL, url TEXT NOT NULL,
    body TEXT NOT NULL, label TEXT NOT NULL, caption TEXT NOT NULL,
    PRIMARY KEY(kind, day, url)
);
CREATE INDEX IF NOT EXISTS url_lookup ON entries(kind, url, day DESC);
CREATE INDEX IF NOT EXISTS by_date ON entries(day DESC);
"""


def day_of(stamp):
    if not isinstance(stamp, str):
        return ''
    try:
        return dt.datetime.fromisoformat(stamp.replace('Z', '+00:00')).astimezone(CST).date().isoformat()
    except (ValueError, TypeError, OverflowError):
        return ''


def public_report(report):
    clean = {k: report[k] for k in REPORT_FIELDS if k in report}
    if 'picks' in clean:
        clean['picks'] = [
            pick if isinstance(pick, str) else {
                k: pick[k] for k in ('url', 'title', 'date', 'source', 'teaser') if k in pick
            } for pick in clean['picks'] if isinstance(pick, (str, dict))
        ]
    return clean


def public_section(section, interval=None):
    safe = {'items': [], 'updated_at': section.get('updated_at')}
    for item in section.get('items', []):
        clean = {k: item[k] for k in ITEM_FIELDS if k in item}
        if 'history' in clean:
            clean['history'] = [
                {k: point[k] for k in ('time', 'date', 'value') if k in point}
                for point in clean['history'] if isinstance(point, dict)
            ]
        safe['items'].append(clean)
    if section.get('error'):
        safe['error'] = '暂时无法更新'
    if isinstance(section.get('summary'), dict):
        safe['summary'] = {'text': section['summary'].get('text', '')}
    if isinstance(section.get('briefing'), dict):
        safe['briefing'] = public_report(section['briefing'])
    if interval:
        safe['interval_hours'] = interval // 3600
    return safe


def public_state(state, intervals):
    return {'sections': {
        k: public_section(v, intervals[k]) for k, v in state.get('sections', {}).items()
        if k in intervals
    }, 'updated_at': state.get('updated_at')}


def _connect(root, write=False):
    file = root / FILE
    if write:
        root.mkdir(parents=True, exist_ok=True)
        db = sqlite3.connect(file, timeout=5)
        db.executescript(SCHEMA)
        return db
    return sqlite3.connect(file.resolve().as_uri() + '?mode=ro', uri=True, timeout=3)


def _save(db, key, day, data, count):
    db.execute('INSERT OR REPLACE INTO snapshots VALUES (?,?,?,?,?)',
               (key, day, data['updated_at'], count,
                json.dumps(data, ensure_ascii=False, separators=(',', ':'))))


def _index_report(db, key, period, report):
    if not report.get('text'):
        db.execute('DELETE FROM entries WHERE kind=? AND day=? AND url=?',
                   (key, period, '@report/' + key + '/' + period))
        return
    title = report.get('headline') or {'news': 'AI 简报', 'week': 'AI 周报', 'month': 'AI 月报'}[key]
    db.execute('INSERT OR REPLACE INTO entries VALUES (?,?,?,?,?,?)',
               (key, period, '@report/' + key + '/' + period,
                (title + ' ' + report['text']).casefold()[:12000], title, '简报正文'))


def record(root, key, section):
    day = day_of(section.get('updated_at'))
    if key not in SECTIONS or not day or not section.get('items'):
        return
    clean = public_section(section)
    clean.pop('error', None)
    with closing(_connect(root, True)) as db, db:
        # Refreshes in the same local day can add or finish analysis. Keep
        # original shared URLs resolvable if a feed reorders or drops a story.
        prev = db.execute('SELECT content FROM snapshots WHERE kind=? AND day=?', (key, day)).fetchone()
        urls = {i.get('url') for i in clean['items']}
        if prev:
            for i in json.loads(prev[0])['items']:
                if i.get('url') and i['url'] not in urls:
                    clean['items'].append(i)
        _save(db, key, day, clean, len(clean['items']))
        if key == 'news':
            _index_report(db, key, day, clean.get('briefing', {}))
        for i in clean['items']:
            if not i.get('url') or not i.get('title'):
                continue
            text = ' '.join(str(i.get(k) or '') for k in (
                'title','display_title','description','teaser','excerpt','analysis','language','topic','topics','url','license'
            ))
            db.execute('INSERT OR REPLACE INTO entries VALUES (?,?,?,?,?,?)',
                       (key, day, i['url'], text[:12000].casefold(), i.get('display_title') or i['title'],
                        i.get('description', '')[:120]))


def save_report(root, kind, period, report):
    if kind not in PERIODS:
        raise ValueError('invalid report period')
    data = public_report(report)
    with closing(_connect(root, True)) as db, db:
        _save(db, kind, period, data, report['count'])
        _index_report(db, kind, period, data)


def catalog(root):
    result = {key: [] for key in KINDS}
    if (root / FILE).is_file():
        with closing(_connect(root)) as db:
            for kind, day, count in db.execute('SELECT kind,day,count FROM snapshots ORDER BY day DESC'):
                if kind in result:
                    result[kind].append({'date':day, 'count':count})
    return result


def get(root, key, day):
    if not (root / FILE).is_file() or key not in KINDS:
        return None
    with closing(_connect(root)) as db:
        row = db.execute('SELECT content FROM snapshots WHERE kind=? AND day=?', (key,day)).fetchone()
        return json.loads(row[0]) if row else None


def find(root, key, url):
    if key not in SECTIONS or not (root / FILE).is_file() or not 0 < len(url) <= 4096:
        return None
    with closing(_connect(root)) as db:
        row = db.execute(
            'SELECT day FROM entries WHERE kind=? AND url=? ORDER BY day DESC LIMIT 1', (key,url)
        ).fetchone()
        if row:
            return {'date':row[0], 'section':get(root, key, row[0])}


def search(root, query):
    q = query.strip().casefold()
    if not 1 <= len(q) <= 100 or not (root / FILE).is_file():
        return []
    results = []
    with closing(_connect(root)) as db:
        # Bound scanning time even with several years of snapshots on disk.
        steps = iter(range(3500))
        db.set_progress_handler(lambda: next(steps,None) is None, 1000)
        seen = set()
        try:
            cursor = db.execute('''SELECT kind, day, url, label, caption FROM entries
                                   WHERE instr(body, ?) > 0 ORDER BY day DESC''', (q,))
            for kind,day,url,title,desc in cursor:
                if url in seen:
                    continue
                seen.add(url)
                result = {'key': kind, 'date': day, 'url': url, 'title': title, 'description': desc}
                if url.startswith('@report/'):
                    result['report'] = True
                results.append(result)
                if len(results) >= 40:
                    break
        except sqlite3.OperationalError as exc:
            if 'interrupt' not in str(exc):
                raise
    return results


def periods(day):
    date=dt.date.fromisoformat(day)
    year,week,_=date.isocalendar()
    yield 'week', f'{year}-W{week:02d}', (date-dt.timedelta(days=date.weekday())).isoformat()
    yield 'month', day[:7], day[:7]+'-01'


def range_news(root, start, end):
    by_url = {}
    if not (root / FILE).is_file():
        return []
    with closing(_connect(root)) as db:
        rows=db.execute('''SELECT day, content FROM snapshots
                           WHERE kind='news' AND day BETWEEN ? AND ? ORDER BY day DESC''',(start,end))
        for day,content in rows:
            for item in json.loads(content)['items']:
                url=item.get('url')
                if url and (url not in by_url or (item.get('analysis') and not by_url[url].get('analysis'))):
                    by_url[url]={**item,'date':day}
    return list(by_url.values())


def api(root, path, params):
    if path == '/api/archive':
        return catalog(root)
    match = re.fullmatch(r'/api/archive/(news|repos|week|month)/(\d{4}-(?:W\d{2}|\d{2}(?:-\d{2})?))', path)
    if match:
        return get(root, *match.groups())
    if path == '/api/lookup':
        return find(root, params.get('key',''), params.get('url',''))
    if path == '/api/search':
        return {'results':search(root,params.get('q',''))}
    return None
