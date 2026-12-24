"""Synthetic artifact checks; never build the site or launch a browser."""

from pathlib import Path
import tempfile
import unittest

import smoke


STYLE = ".kr-overview { display: grid; }"
MACHINE = ("# Kannmu Remote\nDevelopment preview.\n- Connection available: false\n- Host download available: false\n"
           "300 seconds at 5% loss. Local results do not indicate that the project passed release acceptance.\n"
           + "\n".join(path + "#host-download" for path in smoke.PAGES.values()))
DOWNLOAD = ('<a id="host-download-link" href="#host-download">Check host downloads</a>'
            '<section data-host-download-available="false">'
            '<h2 id="host-download" tabindex="-1">Host downloads</h2></section>')


def html(extra="", download=DOWNLOAD):
    links = "".join(
        f'<link rel="alternate" hreflang="{lang}" href="https://kannmu.com{path}">'
        for lang, path in (smoke.PAGES | {"x-default": smoke.BASE}).items()
    )
    styles = "".join(f'<link rel="stylesheet" href="{path}">' for path in (
        "/tools/shared/tool.css", "/tools/shared/tool-guide.css", smoke.BASE + "style.css"))
    machine = f'<link rel="alternate" type="text/plain" href="https://kannmu.com{smoke.BASE}llms.txt">'
    shared = ('<script src="/js/site-locale.js?v=fixture" defer></script>'
              '<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=fixture"></script>'
              '<script>(() => { root.dataset.theme = matchMedia("(prefers-color-scheme: dark)"); })();</script>')
    return f"<!doctype html><html><head>{links}{styles}{machine}{shared}</head><body>{download}{extra}</body></html>"


class StaticFixtureTests(unittest.TestCase):
    def built_site(self):
        site = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        (site / "index.html").write_text("<!doctype html><title>Synthetic site</title>", encoding="utf-8")
        tool = site / smoke.BASE.strip("/")
        (tool / "zh").mkdir(parents=True)
        for path, data in {"index.html": html(), "zh/index.html": html(), "style.css": STYLE, "llms.txt": MACHINE}.items():
            (tool / path).write_text(data, encoding="utf-8")
        return site, tool

    def test_inventory_and_loopback_http_mime(self):
        site, _ = self.built_site()
        smoke.check_directory(site)
        with smoke.serve(site) as url:
            smoke.fetch_artifacts(url)

    def test_directory_fails_closed_for_native_artifact_and_missing_zh(self):
        site, tool = self.built_site()
        binary = tool / "host-daemon.exe"
        binary.write_bytes(b"not a binary")
        with self.assertRaisesRegex(AssertionError, "Unexpected public preview asset"):
            smoke.check_directory(site)
        binary.unlink()
        (tool / "zh/index.html").unlink()
        with self.assertRaisesRegex(AssertionError, "Missing publish artifacts"):
            smoke.check_directory(site)

    def test_output_rejects_build_templating_dev_and_action_surfaces(self):
        cases = (
            ("<form></form>", "unexpected <form>"),
            ("<video></video>", "unexpected <video>"),
            ("<button>Connect</button>", "unexpected action button"),
            ('<a href="/remote.exe" download>Get</a>', "download"),
            ('<a href="/tools/kannmu-remote/dev.html">dev</a>', "development"),
            ('<link rel="modulepreload" href="app.js">', "active resource"),
            ('<script type="module" src="main.js"></script>', "unexpected executable asset"),
            ('<script>new WebSocket("/remote");</script>', "unexpected inline"),
            ('<script>root.dataset.theme; "prefers-color-scheme"; new RTCPeerConnection();</script>', "unexpected inline"),
            ('<p>C:\\Users\\local\\native.exe</p>', "private path"),
            ('<p>/local/tools/kannmu-remote/</p>', "private path"),
        )
        for snippet, message in cases:
            with self.subTest(snippet=snippet), self.assertRaisesRegex(AssertionError, message):
                smoke.check_html(html(snippet), smoke.PUBLIC_ORIGIN, smoke.BASE)
        with self.assertRaisesRegex(AssertionError, "instead of built HTML"):
            smoke.check_html("---\nlayout: standalone-tool\n---\n", smoke.PUBLIC_ORIGIN, smoke.BASE)

    def test_download_status_does_not_link_an_installer_or_claim_availability(self):
        cases = (
            ("", "missing or duplicate host-download"),
            (DOWNLOAD * 2, "missing or duplicate host-download"),
            (DOWNLOAD.replace('#host-download', 'https://example.com/installer'), "unsafe host-download link"),
            (DOWNLOAD.replace('available="false"', 'available="true"'), "unexpected host download availability"),
            (DOWNLOAD.replace('tabindex="-1"', 'tabindex="0"'), "download status target"),
        )
        for snippet, message in cases:
            with self.subTest(snippet=snippet), self.assertRaisesRegex(AssertionError, message):
                smoke.check_html(html(download=snippet), smoke.PUBLIC_ORIGIN, smoke.BASE)

    def test_http_origin_rejects_credentials_and_non_origins(self):
        self.assertEqual(smoke.check_origin("http://localhost:4188/"), "http://localhost:4188")
        for url in ("http://user:pass@localhost:4188", "http://localhost:4188/index.html", "http://localhost:4188/?x=1", "file:///x"):
            with self.subTest(url=url), self.assertRaises(AssertionError):
                smoke.check_origin(url)

    def test_llms_and_css_checks_are_not_empty_successes(self):
        for text, file, message in (("# Kannmu Remote", "llms.txt", "bilingual routes"),
                                    (STYLE + "/* sourceMappingURL=dev.css.map */", "style.css", "source map")):
            with self.subTest(file=file), self.assertRaisesRegex(AssertionError, message):
                smoke.check_artifact(text, file, smoke.PUBLIC_ORIGIN)


if __name__ == "__main__":
    unittest.main()
