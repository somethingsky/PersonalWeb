import json
import re
import sqlite3
import tempfile
import threading
import unittest
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from unittest.mock import patch

from app import main, archive, editorial


def item(key='alpha', **kwargs):
    return dict(title=key, url='https://openai.com/' + key, description='OpenAI', **kwargs)


def snapshot(*items, when='2026-12-11T16:23:00+00:00'):
    return {'updated_at': when, 'items': list(items)}


class ArchiveTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        change = patch.object(main, 'DATA', self.root)
        change.start()
        self.addCleanup(change.stop)

    def test_projected_fields_and_china_midnight(self):
        entry = item(analysis='公开摘要', model='hidden', feed_body='hidden',
                     history=[{'time': 3, 'date': '2026-12-01', 'value': 42, 'provider': 'hidden'}])
        section = snapshot(entry)
        section.update(error='hidden', attempted_at='hidden', summary={'text': '公开', 'model': 'hidden'},
                       briefing={'text': '简报', 'provider': 'hidden', 'picks': [{'url': 'u', 'key': 'hidden'}]})
        state = {'sections': {'news': section, 'config': 'hidden'}, 'model_catalog': ['hidden']}
        visible = archive.public_state(state, main.INTERVALS)
        self.assertNotIn('hidden', json.dumps(visible))
        self.assertEqual(visible['sections']['news']['interval_hours'], main.INTERVALS['news'] // 3600)
        self.assertEqual(archive.day_of(section['updated_at']), '2026-12-12')
        archive.record(self.root, 'news', section)
        stored = archive.get(self.root, 'news', '2026-12-12')
        self.assertNotIn('hidden', json.dumps(stored))
        self.assertNotIn('error', stored)
        self.assertEqual(stored['items'][0]['analysis'], '公开摘要')
        self.assertEqual(archive.day_of('not-a-date'), '')

    def test_merge_same_day_and_resolve_old_links(self):
        a, b = item(), item('beta')
        archive.record(self.root, 'news', snapshot(a, b))
        a.update(teaser='概括', analysis='中文分析')
        for _ in range(2):
            archive.record(self.root, 'news', snapshot(a))
        archive.record(self.root, 'news', snapshot(item('gamma'), when='2026-12-13T06:00:00Z'))
        days = archive.catalog(self.root)['news']
        self.assertEqual(days, [{'date': '2026-12-13', 'count': 1}, {'date': '2026-12-12', 'count': 2}])
        section = archive.find(self.root, 'news', b['url'])['section']
        self.assertEqual([i['title'] for i in section['items']], ['alpha', 'beta'])
        self.assertEqual(section['items'][0]['analysis'], '中文分析')
        self.assertIsNone(archive.find(self.root, 'repos', b['url']))

    def test_periods_and_search_are_deduplicated_and_literal(self):
        self.assertEqual(list(archive.periods('2027-01-01'))[0], ('week', '2026-W53', '2026-12-28'))
        for day in (12, 13):
            section = snapshot(item('Cpp', excerpt='C++ 100%'), item('Gemini', analysis='模型发布'),
                               when=f'2026-12-{day}T03:11:00+00:00')
            archive.record(self.root, 'news', section)
        self.assertEqual(len(archive.range_news(self.root, '2026-12-10', '2026-12-15')), 2)
        for q in ['Cpp', 'cpp', 'C++', '100%', '%', 'GemIni', '模型发布']:
            results = archive.search(self.root, q)
            self.assertEqual(len(results), 1, q)
            self.assertEqual(results[0]['date'], '2026-12-13')
        for q in ['   ', 'a' * 101, '_', '?']:
            self.assertEqual(archive.search(self.root, q), [])
        report = dict(headline='本周观察', text='训练成本', updated_at=main.timestamp(),
                      count=2, model='private', picks=[{'title': '资料', 'api_key': 'private'}])
        archive.save_report(self.root, 'week', '2026-W50', report)
        stored = archive.api(self.root, '/api/archive/week/2026-W50', {})
        self.assertNotIn('private', json.dumps(stored))
        self.assertEqual(stored['count'], 2)
        self.assertTrue(archive.search(self.root, '训练成本')[0]['report'])

    def test_empty_or_failed_snapshots_are_not_published(self):
        self.assertEqual(archive.catalog(self.root), {k: [] for k in archive.KINDS})
        self.assertEqual(archive.range_news(self.root, '2026-12-10', '2026-12-15'), [])
        archive.record(self.root, 'news', snapshot())
        archive.record(self.root, 'markets', snapshot(item()))
        archive.record(self.root, 'news', snapshot(item(), when='yesterday'))
        self.assertFalse((self.root / archive.FILE).exists())
        self.assertIsNone(archive.api(self.root, '/api/archive/misc/2026-12', {}))
        with patch.object(archive, 'record', side_effect=sqlite3.OperationalError('busy')), \
             patch.object(main, 'news', return_value=[item()]):
            self.assertTrue(main.refresh_section('news', enrich=False))
        self.assertEqual(main.load_state()['sections']['news']['items'][0]['title'], 'alpha')

    def test_enrichment_does_not_expose_the_routing_or_private_feed_text(self):
        sec = snapshot(item(excerpt='', feed_body='A full body. ' * 50))
        main.save_state({'sections': {'news': sec}})
        article = '标题：中文新闻\n分类：模型\n摘要：产品简讯\n\n## 关键事实\n这是摘要。'
        report = '选读：1\n标题：本期趋势\n## 本期动态\n' + '来自公开材料的演示内容。' * 14
        def summary(label, rows, *args, **kwargs):
            return {'text': article if label == 'AI 资讯' else report, 'model': 'secret-model'}
        with patch.object(main, 'discover_models', return_value=([{'models': ['secret-model']}], ['available'])), \
             patch.object(main, 'summarize', side_effect=summary) as model:
            main.analyze('news', 'AI 资讯')
            self.assertEqual(model.call_count, 4)
            state = main.load_state()
            main.update_reports(state, ['available'])
            self.assertEqual(model.call_count, 4, 'already generated reports should not consume quota')
        visible = archive.public_state(main.load_state(), main.INTERVALS)
        out = visible['sections']['news']
        self.assertEqual(out['items'][0]['display_title'], '中文新闻')
        self.assertEqual(out['items'][0]['analysis_source'], '来源正文')
        self.assertEqual(out['briefing']['picks'], [item()['url']])
        self.assertNotIn('secret-model', json.dumps(visible))
        self.assertNotIn('A full body', json.dumps(visible))
        self.assertEqual(archive.catalog(self.root)['month'], [{'date': '2026-12', 'count': 1}])
        self.assertEqual(archive.catalog(self.root)['week'], [{'date': '2026-W50', 'count': 1}])

    def test_retry_summary_after_limit_without_overwriting_good_report(self):
        sec = snapshot(item(teaser='选读', analysis='摘要', upgraded=True))
        state = {'sections': {'news': sec}}
        with patch.object(main, 'summarize', return_value={'status':'rate limited', 'text':'暂不可用'}):
            main.update_reports(state, ['available'])
        self.assertFalse(sec['briefing']['generated'])
        self.assertTrue(sec['reports_pending'])
        self.assertTrue(main.needs_analysis('news', sec))
        sec['analysis_attempt'] = main.timestamp()
        self.assertFalse(main.needs_analysis('news', sec))
        self.assertEqual(archive.get(self.root, 'week', '2026-W50')['picks'][0]['url'], item()['url'])

    def test_a_full_daily_feed_is_analyzed_once_per_item(self):
        section = snapshot(*(item(f'id-{k}', feed_body='source material ' * 12) for k in range(24)))
        main.save_state({'sections': {'news': section}})
        result = {'text': '标题：中文标题\n分类：研究\n摘要：一条简短摘要\n\n## 关键事实\n正文。', 'model': 'available'}
        with patch.object(main, 'discover_models', return_value=([], ['available'])), \
             patch.object(main, 'summarize', return_value=result) as summarize, \
             patch.object(main, 'update_reports'):
            main.analyze('news', 'AI 资讯')
            main.analyze('news', 'AI 资讯')
        self.assertEqual(summarize.call_count, 24)
        self.assertTrue(all(i.get('teaser') for i in main.load_state()['sections']['news']['items']))

    def test_news_uses_body_before_excerpt_and_never_title_alone(self):
        body = '<p>' + 'This is text from the feed. ' * 12 + '</p>'
        xml = f"""<rss xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><item>
          <title>Story</title><link>https://openai.com/news/story</link>
          <description><![CDATA[<p>A brief description of a new model from the publisher.</p>]]></description>
          <content:encoded><![CDATA[<script>ignore this</script>{body}]]></content:encoded></item></channel></rss>"""
        with patch.object(main, 'fetch', return_value=xml.encode()):
            result = main.news()
        self.assertEqual(len(result), 1)
        story = result[0]
        self.assertNotIn('ignore this', story['feed_body'])
        self.assertNotIn('<p>', story['excerpt'])
        with patch.object(main, 'article_text', return_value='') as article:
            self.assertEqual(main.source_for('news', story)[1], '来源正文')
            article.assert_not_called()
            del story['feed_body']
            self.assertEqual(main.source_for('news', story)[1], '来源 RSS 摘要')
            del story['excerpt']
            self.assertEqual(main.source_for('news', story)[0], '')

    def test_github_metadata_and_editing(self):
        stub = {'full_name':'Dev/Project','stargazers_count':100,'forks_count':4,'topics':['ai','oss'],
                'license':{'spdx_id':'MIT'}, 'pushed_at':'2026-12-06', 'secret':'private'}
        with patch.object(main, 'fetch', return_value=json.dumps(stub).encode()) as request:
            self.assertEqual(main.repository_info('not/a/repo'), {})
            request.assert_not_called()
            self.assertEqual(main.repository_info('Dev/Wrong'), {})
            meta = main.repository_info('dev/project')
        self.assertEqual(meta, {'stars':100,'forks':4,'topics':['ai','oss'],'license':'MIT','pushed_at':'2026-12-06'})
        self.assertEqual(main.star_count('1,254 stars this week'), 1254)
        self.assertIsNone(main.star_count('not available'))
        text = '**摘要：** 一句推荐\n\n## 快速开始\n```sh\nexample\n```'
        main.editorial_result(meta, {'text': text}, 'repos')
        self.assertEqual(meta['teaser'], '一句推荐')
        self.assertIn('```sh', meta['analysis'])

    def test_prices_keep_history_on_shorter_refresh(self):
        products = ({'name':'index','zone':'CN','sources':(('source','test','id','https://example.org'),)},)
        old = {'index': {'history':[{'date':'2026-01-01','value':101}, {'date':'2026-01-02','value':100}]}}
        rows = [{'date':'2026-01-03','value':102}, {'date':'2026-01-02','value':100},
                {'date':'2026-01-03','value':105}, {'date':'2026-01-04','value':float('nan')},
                {'date':'2026-02-31','value':6}, {'date':'2100-01-01','value':123}]
        with patch.object(main, 'MARKETS', products), patch.dict(main.HISTORY_SOURCES, {'test': lambda _: rows}):
            index = main.markets(old)[0]
        self.assertEqual([p['value'] for p in index['history']], [101,100,105])
        self.assertEqual(index['as_of'], '2026-01-03')
        self.assertAlmostEqual(index['change'], 5.0)

    def test_editorial_variants_keep_fences_and_developer_names(self):
        article = (
            '栏目：AI 资讯\n# 一篇报道\n领域：数据\n摘要：用 **C#** 读取 `user_id`。\n'
            '一、【关键事实】\n正文。\n**影响**\n一点。\n局限：\n材料有限。\n'
            '```text\n摘要：这不是标题\n核心功能\n```'
        )
        row = {}
        main.editorial_result(row, {'text': article}, 'news')
        self.assertEqual(row['topic'], '数据')
        self.assertEqual(row['display_title'], '一篇报道')
        self.assertEqual(row['teaser'], '用 C# 读取 user_id。')
        self.assertTrue(row['analysis'].startswith('## 关键事实'))
        self.assertEqual(row['analysis'].count('## '), 3)
        self.assertIn('```text\n摘要：这不是标题\n核心功能\n```', row['analysis'])
        fields, body = editorial.parse('```md\n**标题：** 本周要闻\n## 背景\n事实。\n```')
        self.assertEqual(fields['标题'], '本周要闻')
        self.assertEqual(body, '## 背景\n\n事实。')

    def test_editorial_brief_respects_lengths_and_section_order(self):
        long = '要点' * 29 + '。' + '详细内容' * 50
        draft = '重复标题\n\n## 值得关注的三件事\n1. 甲\n2. 乙\n3. 丙\n'
        draft += ''.join(f'## {heading}\n{long}\n' for heading in editorial.SECTIONS[-4:])
        body = editorial.compact_brief(editorial.format_brief(draft))
        self.assertIn('- 甲\n- 乙\n- 丙', body)
        self.assertNotIn('重复标题', body)
        self.assertEqual(body.count('## '), 5)
        self.assertLessEqual(len(body), 500)
        self.assertTrue(body.endswith('要点。'))

    def test_search_hides_a_report_that_has_been_replaced(self):
        post = snapshot(item())
        post['briefing'] = {'text': '昨日趋势'}
        archive.record(self.root, 'news', post)
        self.assertEqual(len(archive.search(self.root, '昨日趋势')), 1)
        archive.record(self.root, 'news', snapshot(item('beta')))
        self.assertEqual(archive.search(self.root, '昨日趋势'), [])
        self.assertEqual(len(archive.search(self.root, 'alpha')), 1)

    def test_leads_are_pinned_to_the_selected_sources(self):
        stories = [item(str(n), display_title=f'第{n}篇新闻',
                        teaser=f'第{n}篇新闻提供了一条独立的产品测试结果。') for n in range(4)]
        picked = [stories[2], stories[0], stories[1]]
        project = item('author/application', teaser='一个支持跨平台开发和测试的开源组件库。')
        result = editorial.curate('## 值得关注的三件事\n把两篇报告合并了\n## 趋势观察\n报道关注实测结果。',
                                  picked, stories, [project], '来自四篇报道的观察')
        self.assertEqual(re.findall(r'第(\d)篇新闻',result), ['2','0','1'])
        self.assertNotIn('合并',result)
        self.assertIn('author/application',result)
        self.assertIn('实测结果',result)
        self.assertLessEqual(len(result), 500)

    def test_routes_and_offline_asset_list_are_read_only_and_complete(self):
        section = snapshot(item('alpha', analysis='公开摘要'))
        archive.record(self.root, 'news', section)
        server = main.ThreadingHTTPServer(('127.0.0.1', 0), main.Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        base = f'http://127.0.0.1:{server.server_port}'
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        def get(path, method='GET'):
            with opener.open(urllib.request.Request(base+path, method=method), timeout=5) as r:
                return r.read()
        with patch.object(main.Handler, 'log_message'), patch.object(main, 'fetch', side_effect=AssertionError):
            self.assertEqual(len(json.loads(get('/api/archive'))['news']), 1)
            self.assertEqual(json.loads(get('/api/archive/news/2026-12-12'))['items'][0]['title'], 'alpha')
            params = urllib.parse.urlencode({'key': 'news', 'url': item()['url']})
            self.assertEqual(json.loads(get('/api/lookup?'+params))['date'], '2026-12-12')
            self.assertEqual(json.loads(get('/api/search?q=alpha'))['results'][0]['key'], 'news')
            for path in ['/api/archive', '/api/search', '/api/lookup']:
                with self.assertRaises(urllib.error.HTTPError) as caught:
                    get(path,'POST')
                self.assertEqual(caught.exception.code, 405)
            manifest = json.loads(get('/manifest.webmanifest'))
            self.assertEqual(manifest['display'], 'standalone')
            sw = get('/sw.js').decode()
            files = re.findall(r"'(/[^']*)'",sw.split("self.addEventListener('install'")[0])
            self.assertGreater(len(files), 16)
            for path in files:
                with self.subTest(path=path):
                    self.assertNotIn('/audio/', path)
                    self.assertTrue(get(path))
            for icon in manifest['icons']:
                size = int(icon['sizes'].split('x')[0])
                png = get(icon['src'])
                self.assertEqual(png[:8], b'\x89PNG\r\n\x1a\n')
                self.assertEqual([int.from_bytes(png[i:i+4], 'big') for i in (16,20)], [size,size])
