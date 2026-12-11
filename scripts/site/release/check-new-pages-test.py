import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from unittest.mock import patch


spec = importlib.util.spec_from_file_location('check_site', Path(__file__).with_name('check-site.py'))
site = importlib.util.module_from_spec(spec)
spec.loader.exec_module(site)


class NewPageContractTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.repo = Path(temp.name)
        self.built = self.repo / 'out'
        self.locs = set()
        self.git('init', '-q')
        self.write('public/tools/legacy/index.html', 'existing external shell')
        self.write('public/games/legacy/index.html', 'existing external shell')
        self.git('add', '.')
        self.git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test',
                 '-c', 'commit.gpgsign=false', 'commit', '-qm', 'Fixture baseline')
        self.write('docs/tools/legacy/README.md', '# Not a new tool')
        self.write('src/data/site/tools.json', json.dumps({'tools': [{'id': 'new-tool'}]}))
        self.write('out/games/catalog.json', json.dumps({'games': [
            {'id': 'new-game', 'url': site.ORIGIN + '/games/new-game/'},
        ]}))
        self.write('out/gyms/catalog.json', json.dumps({'gyms': [
            {'id': 'new-gym', 'url': site.ORIGIN + '/gyms/new-gym/'},
        ]}))

    def git(self, *args):
        subprocess.run(['git', *args], cwd=self.repo, check=True, capture_output=True)

    def write(self, name, text):
        path = self.repo / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding='utf-8')

    def page(self, section, layout, *, bad=False):
        id_field = {'tools': 'tool_id', 'games': 'game_id', 'gyms': 'gym_id'}[section]
        name = f'new-{id_field.removesuffix("_id")}'
        route = f'/{section}/{name}/'
        url = site.ORIGIN + route
        if not bad:
            self.write(f'docs{route}README.md', '# Maintenance')
        if layout == 'localized-app' and not bad:
            self.write(f'src/render/static-tools/shells/{name}.js',
                       "import head from '../app-head.js'; import header from '../../header.js';")
        alternates = ''.join(f'<link rel="alternate" hreflang="{lang}" href="{target}">'
                             for lang, target in [('en', url), ('zh-CN', url + 'zh/'), ('x-default', url)])
        shared = ('<header id="siteHeader"></header><script src="/js/site-chrome.js?v=test"></script>'
                  '<link rel="stylesheet" href="/css/site-chrome.css">'
                  '<link rel="stylesheet" href="/css/locale-control.css">'
                  '<link rel="stylesheet" href="/tools/shared/tool.css">') if section in ('tools', 'gyms') and not bad else ''
        palette = '<link rel="stylesheet" href="/css/site-palette.css">'
        for lang, suffix, other, other_route in (('en', '', 'zh-CN', route + 'zh/'), ('zh-CN', 'zh/', 'en', route)):
            metadata = self.repo / 'src/data/routes.json'
            routes = json.loads(metadata.read_text()) if metadata.exists() else {}
            routes[route + suffix] = {'layout': layout, 'lang': lang, id_field: name}
            self.write('src/data/routes.json', json.dumps(routes))
            self.write(f'public{route}{suffix}app.js', '// app entry')
            self.locs.add(url + suffix)
            directory = ('/zh' if suffix else '') + f'/{section}/'
            entry = route + ('zh/app.js' if bad and suffix else 'app.js')
            self.write(f'out{route}{suffix}index.html',
                       f'<html lang="{lang}">{alternates}{shared}{palette}<h1>New page</h1>'
                       f'<link rel="stylesheet" href="/css/locale-control.css"><a href="{directory}">Back</a>'
                       f'<a class="locale-control" hreflang="{other}" href="{other_route}">Other language</a>'
                       f'<div data-tool-entry="{entry}"></div></html>')

    def errors(self):
        self.git('add', '.')
        site.document.cache_clear()
        errors = []
        with patch.multiple(site, REPO=self.repo, ROOT=self.built, ERRORS=errors), redirect_stdout(StringIO()):
            site.check_new_pages('HEAD', self.locs)
        return '\n'.join(errors)

    def test_shared_contract_accepts_new_tool_game_and_first_gym_without_rechecking_legacy(self):
        self.page('tools', 'localized-app')
        self.page('games', 'standalone-game')
        self.page('gyms', 'gym')
        self.assertEqual(self.errors(), '')

    def test_rejects_missing_readme_custom_game_and_divergent_tool_scripts(self):
        self.page('tools', 'localized-app', bad=True)
        self.page('games', 'custom-game')
        errors = self.errors()
        for message in ('needs a maintenance README', 'Use the shared layout', 'must use the shared header',
                        'must share the same application modules', 'Reuse the shared app head and tool header'):
            self.assertIn(message, errors)

    def test_rejects_unregistered_gym_with_wrong_layout_and_shell(self):
        self.page('gyms', 'standalone-game', bad=True)
        self.write('out/gyms/catalog.json', json.dumps({'gyms': []}))
        errors = self.errors()
        for message in ('needs a maintenance README: docs/gyms/new-gym/README.md',
                        'not registered at its canonical route: /gyms/new-gym/',
                        'Use the shared layout and matching gym_id', 'New gym must use the shared header',
                        'must share the same application modules: /gyms/new-gym/'):
            self.assertIn(message, errors.replace('\\', '/'))


if __name__ == '__main__':
    unittest.main()
