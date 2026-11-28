import json
import tempfile
import unittest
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


if __name__ == '__main__':
    unittest.main()
