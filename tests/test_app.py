import gzip
import json
import tempfile
import unittest
import threading
import urllib.error
import urllib.request
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError
from app import main


class AppTests(unittest.TestCase):
    def test_official_weekly_trending_and_ai_priority(self):
        page='''<article class="Box-row"><h2><a href="/org/regular">regular</a></h2><p>A compiler</p><span class="float-sm-right">1,234 stars this week</span></article><article class="Box-row"><h2><a href="/org/agent">agent</a></h2><p>AI agent</p><span class="float-sm-right">200 stars this week</span></article>'''
        with patch.object(main,'fetch',return_value=page.encode()): items=main.repositories()
        self.assertEqual(items[0]['title'],'org/agent')
        self.assertEqual(items[0]['rank'],2)
        self.assertEqual(items[1]['meta'],'1,234 stars this week')

    def test_index_history_checks_identity_and_daily_closes(self):
        response={'data':{'name':'沪深300','klines':['2026-11-26,4000.00','2026-11-27,4063.06']}}
        with patch.object(main,'fetch',return_value=json.dumps(response).encode()):
            points=main.eastmoney_history('沪深300')
        self.assertEqual([p['value'] for p in points],[4000.0,4063.06])
        self.assertEqual(points[-1]['date'],'2026-11-27')
        response['data']['name']='错误指数'
        with patch.object(main,'fetch',return_value=json.dumps(response).encode()), self.assertRaises(ValueError):
            main.eastmoney_history('沪深300')

    def test_tencent_history_reads_daily_closes(self):
        response={'data':{'sh000300':{'day':[['2026-12-01','4075.400','4082.270'],['2026-12-02','4080.880','4076.090']]}}}
        with patch.object(main,'fetch',return_value=json.dumps(response).encode()):
            points=main.tencent_history('sh000300')
        self.assertEqual([p['value'] for p in points],[4082.27,4076.09])
        self.assertEqual(points[-1]['date'],'2026-12-02')

    def test_csindex_history_normalises_dates_and_rejects_other_indices(self):
        response={'data':[{'indexCode':'H30533','tradeDate':'20261201','close':5640.42},{'indexCode':'H30533','tradeDate':'20261202','close':5586.29}]}
        with patch.object(main,'fetch',return_value=json.dumps(response).encode()):
            points=main.csindex_history('H30533')
        self.assertEqual(points[-1],{'date':'2026-12-02','value':5586.29})
        response['data'][0]['indexCode']='000300'
        with patch.object(main,'fetch',return_value=json.dumps(response).encode()), self.assertRaises(ValueError):
            main.csindex_history('H30533')

    def test_markets_fall_back_to_next_source_and_keep_previous_snapshot(self):
        def fake_csindex(code):
            if code != '000300':
                raise ValueError('指数代码不匹配')
            return [{'date':'2026-12-01','value':4100.0},{'date':'2026-12-02','value':4138.1}]
        def blocked(symbol):
            raise OSError('blocked network')
        previous={'恒生科技':{'title':'恒生科技','description':'3,540.35','meta':'-1.30%','change':-1.3,
                            'history':[{'time':1,'date':'2026-12-01','value':3587.07},{'time':2,'date':'2026-12-02','value':3540.35}]}}
        sources={'tencent':blocked,'csindex':fake_csindex,'sina':blocked,'yahoo':blocked,'eastmoney':blocked}
        with patch.dict(main.HISTORY_SOURCES, sources, clear=True):
            items=main.markets(previous)
        self.assertEqual(items[0]['description'],'4,138.10')
        self.assertEqual(items[0]['source'],'中证指数')
        self.assertAlmostEqual(items[0]['change'],0.9293,places=3)
        self.assertEqual(items[0]['as_of'],'2026-12-02')
        self.assertTrue(items[3]['stale'])
        self.assertEqual(items[3]['description'],'3,540.35')
        self.assertIsNone(items[1]['change'])

    def test_markets_raise_when_every_source_fails(self):
        with patch.object(main,'HISTORY_SOURCES',{}):
            with self.assertRaises(RuntimeError):
                main.markets({})

    def test_article_host_allowlist(self):
        self.assertEqual(main.article_text({'url':'https://127.0.0.1/private'}),'')
        self.assertEqual(main.article_text({'url':'https://huggingface.co@127.0.0.1/private'}),'')

    def test_article_parser_extracts_body_not_navigation(self):
        parser=main.ArticleParser()
        parser.feed('<nav><p>This navigation text is longer than thirty characters and must not be used.</p></nav><article><p>This is the article paragraph and it contains enough useful words for analysis.</p><script>ignore()</script></article>')
        self.assertEqual(len(parser.blocks),1)
        self.assertIn('article paragraph',parser.blocks[0])

    def test_router_skips_rate_limited_model(self):
        calls = []
        def fake_fetch(url, headers=None, payload=None):
            model = json.loads(payload)['model']
            calls.append(model)
            if model == 'busy':
                raise HTTPError(url, 429, 'rate limited', {}, None)
            return json.dumps({'choices': [{'message': {'content': '摘要'}}]}).encode()
        main.cooldown.clear()
        with patch.object(main, 'fetch', fake_fetch):
            result = main.summarize('test', [], [('p', 'https://example.com', {}, ['busy', 'working'])])
        self.assertEqual(calls, ['busy', 'working'])
        self.assertEqual(result['model'], 'working')
        self.assertGreater(main.cooldown[('p', 'busy')], main.time.time())

    def test_failed_collection_preserves_old_data(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(main, 'DATA', Path(tmp)), patch.object(main, 'discover_models', return_value=([], [])), patch.object(main, 'repositories', side_effect=RuntimeError('offline')), patch.object(main, 'news', side_effect=RuntimeError('offline')), patch.object(main, 'markets', side_effect=RuntimeError('offline')):
            main.save_state({'sections': {'repos': {'items': [{'title': 'old'}], 'updated_at': 'before'}}})
            for key in ('repos', 'news', 'markets'):
                main.refresh_section(key)
            section = main.load_state()['sections']['repos']
            self.assertEqual(section['items'][0]['title'], 'old')
            self.assertEqual(section['updated_at'], 'before')
            self.assertIn('offline', section['error'])
            self.assertEqual(section['failures'], 1)

    def test_sections_keep_independent_schedules(self):
        now = main.time.time()
        filled = [{'title': 'org/repo'}]
        fresh_week = {'updated_at': '2026-01-01T00:00:00+00:00', 'items': filled}
        self.assertFalse(main.due('repos', fresh_week, main.dt.datetime(2026, 1, 4, tzinfo=main.dt.timezone.utc).timestamp()))
        self.assertTrue(main.due('repos', fresh_week, main.dt.datetime(2026, 1, 9, tzinfo=main.dt.timezone.utc).timestamp()))
        news_section = {'updated_at': '2026-01-04T00:00:00+00:00', 'items': [{'title': 'news'}]}
        self.assertFalse(main.due('news', news_section, main.dt.datetime(2026, 1, 4, 12, tzinfo=main.dt.timezone.utc).timestamp()))
        self.assertTrue(main.due('news', news_section, main.dt.datetime(2026, 1, 5, 1, tzinfo=main.dt.timezone.utc).timestamp()))
        self.assertTrue(main.due('markets', {}, now))

    def test_empty_snapshot_is_retried_immediately(self):
        fresh_but_empty = {'updated_at': main.timestamp(), 'items': [], 'failures': 0}
        self.assertTrue(main.due('repos', fresh_but_empty, main.time.time()))
        empty_markets = {'updated_at': main.timestamp(), 'failures': 0,
                         'items': [{'title': '沪深300', 'description': '数据暂不可用', 'change': None}]}
        self.assertTrue(main.due('markets', empty_markets, main.time.time()))
        # Two healthy indices out of seven is still a broken snapshot.
        mostly_broken = {'updated_at': main.timestamp(), 'failures': 0, 'items': [
            {'title': '沪深300', 'change': None},
            {'title': '创业板', 'change': None},
            {'title': '科创50', 'change': None},
            {'title': '恒生科技', 'change': None},
            {'title': '中概互联50', 'change': None},
            {'title': '标普500', 'change': 1.2, 'history': [{'time': 1, 'value': 2}]},
            {'title': '纳斯达克100', 'change': -0.8, 'history': [{'time': 1, 'value': 3}]},
        ]}
        self.assertTrue(main.due('markets', mostly_broken, main.time.time()))
        good_markets = {'updated_at': main.timestamp(), 'failures': 0, 'items': [
            {'title': f'idx{i}', 'change': 1.2, 'history': [{'time': 1, 'value': 2}]} for i in range(7)
        ]}
        self.assertFalse(main.due('markets', good_markets, main.time.time()))

    def test_repeated_failures_back_off_exponentially(self):
        base = main.dt.datetime(2026, 1, 1, tzinfo=main.dt.timezone.utc).timestamp()
        section = {'attempted_at': '2026-01-01T00:00:00+00:00', 'failures': 3, 'items': [{'title': 'x'}]}
        # repos interval is 168h; 3 failures grow the wait past that, capped at 7 days.
        self.assertFalse(main.due('repos', section, base + 6 * 24 * 3600))
        self.assertTrue(main.due('repos', section, base + 8 * 24 * 3600))
        capped = {'attempted_at': '2026-01-01T00:00:00+00:00', 'failures': 20, 'items': [{'title': 'x'}]}
        self.assertFalse(main.due('repos', capped, base + 6 * 24 * 3600))
        self.assertTrue(main.due('repos', capped, base + 8 * 24 * 3600))
        healthy = {'attempted_at': '2026-01-01T00:00:00+00:00', 'failures': 0, 'items': [{'title': 'x'}]}
        self.assertFalse(main.due('repos', healthy, base + 6 * 24 * 3600))
        self.assertTrue(main.due('repos', healthy, base + 7.1 * 24 * 3600))

    def test_model_catalog_includes_all_providers(self):
        def fake_fetch(url, headers=None, payload=None):
            return json.dumps({'data': [{'id': url.split('/')[2]}]}).encode()
        with patch.object(main, 'providers', return_value=[('a', 'https://a', 'x'), ('b', 'https://b', 'y')]), patch.object(main, 'fetch', fake_fetch):
            catalog, usable = main.discover_models()
        self.assertEqual([x['models'] for x in catalog], [['a'], ['b']])
        self.assertEqual(len(usable), 2)

    def test_cancelled_audio_transfer_closes_only_the_disconnected_request(self):
        handler = object.__new__(main.Handler)
        handler.path = '/audio/song.mp3'
        for exception in (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            handler.close_connection = False
            with patch.object(handler, 'serve_file', side_effect=exception):
                handler.do_GET()
            self.assertTrue(handler.close_connection)
        with patch.object(handler, 'serve_file', side_effect=OSError('disk error')):
            with self.assertRaisesRegex(OSError, 'disk error'):
                handler.do_GET()

    def test_static_assets_are_gzipped_for_clients_that_ask(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            portal = root / 'public' / 'portal'
            portal.mkdir(parents=True)
            payload = ('console.log("signal");' * 200).encode()
            (portal / 'app.js').write_bytes(payload)
            (portal / 'index.html').write_text('portal', encoding='utf-8')
            with patch.object(main, 'ROOT', root):
                server = main.ThreadingHTTPServer(('127.0.0.1', 0), main.Handler)
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                base = 'http://127.0.0.1:' + str(server.server_port)
                try:
                    plain = urllib.request.urlopen(base + '/app.js')
                    try:
                        self.assertIsNone(plain.headers['Content-Encoding'])
                        self.assertEqual(plain.read(), payload)
                    finally:
                        plain.close()
                    request = urllib.request.Request(base + '/app.js', headers={'Accept-Encoding': 'gzip'})
                    with urllib.request.urlopen(request) as packed:
                        self.assertEqual(packed.headers['Content-Encoding'], 'gzip')
                        self.assertIn('Accept-Encoding', packed.headers['Vary'])
                        self.assertLess(int(packed.headers['Content-Length']), len(payload))
                        self.assertEqual(gzip.decompress(packed.read()), payload)
                    # A range request must stay uncompressed and honour the slice.
                    ranged = urllib.request.Request(base + '/app.js', headers={'Accept-Encoding': 'gzip', 'Range': 'bytes=0-9'})
                    with urllib.request.urlopen(ranged) as part:
                        self.assertEqual(part.status, 206)
                        self.assertIsNone(part.headers['Content-Encoding'])
                        self.assertEqual(part.read(), payload[:10])
                finally:
                    server.shutdown()
                    server.server_close()
                    thread.join()

    def test_http_experiment_routes_ranges_and_public_data(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            confession = root / 'experiment-scen' / 'confession-web'
            (confession / 'assets').mkdir(parents=True)
            (confession / 'index.html').write_text('confession', encoding='utf-8')
            (confession / 'assets' / 'audio.mp3').write_bytes(b'0123456789')
            christmas = root / 'experiment-scen' / 'christmas'
            christmas.mkdir()
            (christmas / 'index.html').write_text('christmas', encoding='utf-8')
            (root / 'public' / 'portal').mkdir(parents=True)
            (root / 'public' / 'portal' / 'index.html').write_text('portal', encoding='utf-8')
            (root / 'public' / 'vendor').mkdir(parents=True)
            (root / 'public' / 'vendor' / 'markdown-it.min.js').write_text('test-parser', encoding='utf-8')
            (root / 'private.txt').write_text('private', encoding='utf-8')
            state = {'model_catalog': [{'models': ['hidden-model']}], 'sections': {'repos': {
                'summary': {'text': 'summary', 'model': 'hidden-model', 'provider': 'hidden-provider'},
                'error': 'internal collector detail',
            }}}
            with patch.object(main, 'ROOT', root), patch.object(main, 'load_state', return_value=state):
                server = main.ThreadingHTTPServer(('127.0.0.1', 0), main.Handler)
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                base = 'http://127.0.0.1:' + str(server.server_port)
                try:
                    with urllib.request.urlopen(base + '/') as response:
                        self.assertEqual(response.read(), b'portal')
                        csp = response.headers['Content-Security-Policy']
                        self.assertIn("script-src 'self'", csp)
                        self.assertIn("script-src-attr 'none'", csp)
                        self.assertIn("form-action 'none'", csp)
                        self.assertIn("frame-ancestors 'none'", csp)
                    for method in ('POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'):
                        request = urllib.request.Request(base + '/api/data', method=method)
                        with self.assertRaises(HTTPError) as caught:
                            urllib.request.urlopen(request)
                        self.assertEqual(caught.exception.code, 405)
                        with caught.exception as response:
                            self.assertEqual(response.headers['Allow'], 'GET, HEAD')
                    request = urllib.request.Request(base + '/', data=b'health check', method='GET')
                    with self.assertRaises(HTTPError) as caught:
                        urllib.request.urlopen(request)
                    self.assertEqual(caught.exception.code, 413)
                    caught.exception.close()
                    self.assertEqual(urllib.request.urlopen(base + '/confession/').read(), b'confession')
                    for legacy in ('/demo', '/demo/', '/confession'):
                        with urllib.request.urlopen(base + legacy + '?scene=1') as response:
                            self.assertEqual(response.url, base + '/confession/?scene=1')
                            self.assertEqual(response.read(), b'confession')
                    with urllib.request.urlopen(base + '/demo/assets/audio.mp3') as response:
                        self.assertEqual(response.url, base + '/confession/assets/audio.mp3')
                        self.assertEqual(response.read(), b'0123456789')
                    self.assertEqual(urllib.request.urlopen(base + '/assets/audio.mp3').read(), b'0123456789')
                    with urllib.request.urlopen(base + '/christmas?scene=tree') as response:
                        self.assertEqual(response.url, base + '/christmas/?scene=tree')
                        self.assertEqual(response.read(), b'christmas')
                    with urllib.request.urlopen(base + '/vendor/markdown-it.min.js') as response:
                        self.assertEqual(response.read(), b'test-parser')
                        self.assertIn('javascript', response.headers['Content-Type'])
                    request = urllib.request.Request(base + '/confession/assets/audio.mp3', headers={'Range': 'bytes=2-5'})
                    with urllib.request.urlopen(request) as response:
                        self.assertEqual(response.status, 206)
                        self.assertEqual(response.read(), b'2345')
                    with self.assertRaises(urllib.error.HTTPError) as caught:
                        urllib.request.urlopen(base + '/confession/%2e%2e/private.txt')
                    self.assertEqual(caught.exception.code, 404)
                    result = json.load(urllib.request.urlopen(base + '/api/data'))
                    self.assertNotIn('model_catalog', result)
                    self.assertEqual(result['sections']['repos']['summary'], {'text': 'summary'})
                    self.assertEqual(result['sections']['repos']['error'], '暂时无法更新')
                finally:
                    server.shutdown()
                    server.server_close()
                    thread.join()


if __name__ == '__main__':
    unittest.main()
