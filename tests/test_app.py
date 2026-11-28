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
            main.update()
            section = main.load_state()['sections']['repos']
            self.assertEqual(section['items'][0]['title'], 'old')
            self.assertEqual(section['updated_at'], 'before')
            self.assertIn('offline', section['error'])

    def test_model_catalog_includes_all_providers(self):
        def fake_fetch(url, headers=None, payload=None):
            return json.dumps({'data': [{'id': url.split('/')[2]}]}).encode()
        with patch.object(main, 'providers', return_value=[('a', 'https://a', 'x'), ('b', 'https://b', 'y')]), patch.object(main, 'fetch', fake_fetch):
            catalog, usable = main.discover_models()
        self.assertEqual([x['models'] for x in catalog], [['a'], ['b']])
        self.assertEqual(len(usable), 2)

    def test_http_demo_ranges_and_public_data(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'demo' / 'assets').mkdir(parents=True)
            (root / 'demo' / 'index.html').write_text('demo', encoding='utf-8')
            (root / 'demo' / 'assets' / 'audio.mp3').write_bytes(b'0123456789')
            (root / 'private.txt').write_text('private', encoding='utf-8')
            state = {'model_catalog': [{'models': ['hidden-model']}], 'sections': {'repos': {'summary': {'text': 'summary', 'model': 'hidden-model', 'provider': 'hidden-provider'}}}}
            with patch.object(main, 'ROOT', root), patch.object(main, 'load_state', return_value=state):
                server = main.ThreadingHTTPServer(('127.0.0.1', 0), main.Handler)
                thread = threading.Thread(target=server.serve_forever, daemon=True)
                thread.start()
                base = 'http://127.0.0.1:' + str(server.server_port)
                try:
                    self.assertEqual(urllib.request.urlopen(base + '/demo/').read(), b'demo')
                    request = urllib.request.Request(base + '/demo/assets/audio.mp3', headers={'Range': 'bytes=2-5'})
                    with urllib.request.urlopen(request) as response:
                        self.assertEqual(response.status, 206)
                        self.assertEqual(response.read(), b'2345')
                    with self.assertRaises(urllib.error.HTTPError) as caught:
                        urllib.request.urlopen(base + '/demo/%2e%2e/private.txt')
                    self.assertEqual(caught.exception.code, 404)
                    result = json.load(urllib.request.urlopen(base + '/api/data'))
                    self.assertNotIn('model_catalog', result)
                    self.assertEqual(result['sections']['repos']['summary'], {'text': 'summary'})
                finally:
                    server.shutdown()
                    server.server_close()
                    thread.join()


if __name__ == '__main__':
    unittest.main()
