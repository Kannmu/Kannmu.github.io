"""Offline regressions for the set of editorial URLs selected for IndexNow."""

from pathlib import Path
import runpy
import unittest


discovery = runpy.run_path(str(Path(__file__).with_name("search-discovery.py")))
origin = discovery["ORIGIN"]
changed_routes = discovery["changed_routes"]
REMOTE = "docs/_includes/static-tools/shells/kannmu-remote.html"
TACTILE = "docs/_includes/static-tools/shells/tactile-field.html"
REMOTE_DATA = "docs/_data/kannmu_remote.yml"
REMOTE_EN = origin + "/tools/kannmu-remote/"
REMOTE_ZH = REMOTE_EN + "zh/"
TACTILE_EN = origin + "/tools/tactile-field/"
# A distinct permalink proves that nested shells follow the built catalog, not filename-derived URLs.
TACTILE_ZH = origin + "/zh/play/tactile-field/"
TOOLS = [
    {"id": "kannmu-remote", "url": REMOTE_EN, "localized_urls": {"default": REMOTE_EN, "zh-CN": REMOTE_ZH}},
    {"id": "tactile-field", "url": TACTILE_EN, "localized_urls": {"default": TACTILE_EN, "zh-CN": TACTILE_ZH}},
]
SITEMAP = {origin + "/", origin + "/zh/", REMOTE_EN, REMOTE_ZH, TACTILE_EN, TACTILE_ZH,
           TACTILE_EN + "zh/", origin + "/tools/unregistered/", origin + "/tools/unregistered/zh/",
           origin + "/tools/kannmu-culling/", origin + "/tools/kannmu-culling/zh/"}


class ChangedRoutesTest(unittest.TestCase):
    def test_shared_home_template_selects_both_homepages(self):
        self.assertEqual(changed_routes(["docs/_includes/site-content/home.html"], SITEMAP, TOOLS),
                         [origin + "/", origin + "/zh/"])

    def test_registered_shells_use_the_built_canonical_routes(self):
        self.assertEqual(changed_routes([REMOTE, TACTILE], SITEMAP, TOOLS),
                         sorted([REMOTE_EN, REMOTE_ZH, TACTILE_EN, TACTILE_ZH]))
        self.assertEqual(changed_routes(["docs/_includes/static-tools/shells/unregistered.html"], SITEMAP, TOOLS), [])

    def test_named_editorial_data_selects_its_tool_once_per_language(self):
        self.assertEqual(changed_routes([REMOTE_DATA], SITEMAP, TOOLS), [REMOTE_EN, REMOTE_ZH])
        self.assertEqual(changed_routes([REMOTE_DATA, REMOTE], SITEMAP, TOOLS), [REMOTE_EN, REMOTE_ZH])

    def test_templates_do_not_bypass_the_sitemap(self):
        sitemap = SITEMAP - {origin + "/zh/", REMOTE_ZH, TACTILE_EN}
        self.assertEqual(changed_routes(["docs/_includes/site-content/home.html", REMOTE, TACTILE], sitemap, TOOLS),
                         [origin + "/", REMOTE_EN, TACTILE_ZH])

    def test_assets_and_snapshot_updates_do_not_select_pages(self):
        changes = ["docs/tools/kannmu-remote/style.css", "docs/tools/screen-recorder/app.js",
                   "docs/tools/kannmu-culling/model-report.json", "docs/tools/ai-model-scout/data.json",
                   "docs/_data/tool_updates.json", "docs/_data/tactile_field.json",
                   "docs/img/catalog/tools/kannmu-remote.webp"]
        self.assertEqual(changed_routes(changes, SITEMAP, TOOLS), [])

    def test_existing_top_level_include_still_selects_its_tool(self):
        self.assertEqual(changed_routes(["docs/_includes/kannmu-culling.html"], SITEMAP, TOOLS),
                         [origin + "/tools/kannmu-culling/", origin + "/tools/kannmu-culling/zh/"])


if __name__ == "__main__":
    unittest.main()
