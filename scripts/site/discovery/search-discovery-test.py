"""Offline regressions for the set of editorial URLs selected for IndexNow."""

from contextlib import redirect_stderr
from io import StringIO
from pathlib import Path
import runpy
import unittest


discovery = runpy.run_path(str(Path(__file__).with_name("search-discovery.py")))
origin = discovery["ORIGIN"]
changed_routes = discovery["changed_routes"]
REMOTE = "src/render/static-tools/shells/sample-tool.js"
TACTILE = "src/render/static-games/shells/tactile-field.js"
REMOTE_DATA = "src/data/site/sample_tool.yml"
REMOTE_EN = origin + "/tools/sample-tool/"
REMOTE_ZH = REMOTE_EN + "zh/"
TACTILE_EN = origin + "/games/tactile-field/"
# A distinct permalink proves that nested shells follow the built catalog, not filename-derived URLs.
TACTILE_ZH = origin + "/zh/play/tactile-field/"
TOOLS = [
    {"id": "sample-tool", "url": REMOTE_EN, "localized_urls": {"default": REMOTE_EN, "zh-CN": REMOTE_ZH}},
]
GAMES = [
    {"id": "tactile-field", "url": TACTILE_EN, "localized_urls": {"default": TACTILE_EN, "zh-CN": TACTILE_ZH}},
]
SITEMAP = {origin + "/", origin + "/zh/", REMOTE_EN, REMOTE_ZH, TACTILE_EN, TACTILE_ZH,
           TACTILE_EN + "zh/", origin + "/tools/", origin + "/zh/tools/", origin + "/games/",
           origin + "/zh/games/", origin + "/gyms/", origin + "/zh/gyms/",
           origin + "/tools/unregistered/", origin + "/tools/unregistered/zh/",
           origin + "/tools/kannmu-culling/", origin + "/tools/kannmu-culling/zh/"}


class ChangedRoutesTest(unittest.TestCase):
    def test_shared_home_template_selects_both_homepages(self):
        self.assertEqual(changed_routes(["src/render/site-content/home.js"], SITEMAP, TOOLS),
                         [origin + "/", origin + "/zh/"])

    def test_registered_shells_use_the_built_canonical_routes(self):
        self.assertEqual(changed_routes([REMOTE, TACTILE], SITEMAP, TOOLS, GAMES),
                         sorted([REMOTE_EN, REMOTE_ZH, TACTILE_EN, TACTILE_ZH]))
        self.assertEqual(changed_routes(["src/render/static-tools/shells/unregistered.js"], SITEMAP, TOOLS, GAMES), [])

    def test_named_editorial_data_selects_its_tool_once_per_language(self):
        from unittest.mock import patch
        mapping = patch.dict(discovery["TOOL_EDITORIAL_DATA"], {REMOTE_DATA: "sample-tool"})
        mapping.start()
        self.addCleanup(mapping.stop)
        self.assertEqual(changed_routes([REMOTE_DATA], SITEMAP, TOOLS), [REMOTE_EN, REMOTE_ZH])
        self.assertEqual(changed_routes([REMOTE_DATA, REMOTE], SITEMAP, TOOLS), [REMOTE_EN, REMOTE_ZH])

    def test_templates_do_not_bypass_the_sitemap(self):
        sitemap = SITEMAP - {origin + "/zh/", REMOTE_ZH, TACTILE_EN}
        self.assertEqual(changed_routes(["src/render/site-content/home.js", REMOTE, TACTILE], sitemap, TOOLS, GAMES),
                         [origin + "/", REMOTE_EN, TACTILE_ZH])

    def test_assets_and_snapshot_updates_do_not_select_pages(self):
        changes = ["public/tools/sample-tool/style.css", "public/tools/screen-recorder/app.js",
                   "public/tools/kannmu-culling/model-report.json", "public/tools/ai-model-scout/data.json",
                   "src/data/site/tool_updates.json", "src/data/site/tactile_field.json",
                   "src/data/site/tool_updates.json"]
        self.assertEqual(changed_routes(changes, SITEMAP, TOOLS), [])

    def test_game_catalog_and_shared_vector_motifs_select_their_directories(self):
        self.assertEqual(changed_routes(["src/data/site/games.yml"], SITEMAP, TOOLS, GAMES),
                         [origin + "/games/", origin + "/zh/games/"])
        self.assertEqual(changed_routes(["src/data/site/directory_illustrations.json"], SITEMAP, TOOLS, GAMES),
                         sorted(origin + path for path in ("/games/", "/tools/", "/gyms/",
                                                            "/zh/games/", "/zh/tools/", "/zh/gyms/")))

    def test_bulk_edits_keep_new_games_and_directories_without_splitting_articles(self):
        changes = [('M', f'src/content/articles/en/note-{i}.md') for i in range(60)]
        changes += [('M', 'src/data/site/games.yml'), ('A', 'src/render/tactile-field.js'),
                    ('A', 'src/content/articles/zh/new.md')]
        articles = {origin + f'/{lang}/note-{i}/' for i in range(60) for lang in ('zh', 'en')}
        sitemap = SITEMAP | articles | {origin + '/zh/new/'}
        log = StringIO()
        with redirect_stderr(log):
            routes = discovery['release_routes'](changes, sitemap, TOOLS, GAMES)
            self.assertEqual(routes, discovery['release_routes'](reversed(changes), sitemap, TOOLS, GAMES))
        self.assertTrue({TACTILE_EN, TACTILE_ZH, origin + '/games/', origin + '/zh/games/',
                         origin + '/zh/new/'} <= set(routes))
        self.assertEqual(len(routes), 49)
        for i in range(60):
            self.assertEqual(origin + f'/zh/note-{i}/' in routes, origin + f'/en/note-{i}/' in routes)
        self.assertTrue(articles - set(routes) <= set(log.getvalue().splitlines()))

    def test_existing_top_level_include_still_selects_its_tool(self):
        self.assertEqual(changed_routes(["src/render/kannmu-culling.js"], SITEMAP, TOOLS),
                         [origin + "/tools/kannmu-culling/", origin + "/tools/kannmu-culling/zh/"])


if __name__ == "__main__":
    unittest.main()
