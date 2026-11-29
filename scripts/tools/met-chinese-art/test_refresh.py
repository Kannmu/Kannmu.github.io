from base64 import b64decode
from contextlib import nullcontext, redirect_stderr, redirect_stdout
from copy import deepcopy
from email.message import Message
from io import BytesIO, StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

import refresh as r


JPEG = b64decode(
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIs'
    'IxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAADAAIBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAA'
    'AAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AP//Z'
)
JPEG_ALT = JPEG.replace(b'JFIF', b'XFIF', 1)
SMALL_URL = 'https://images.metmuseum.org/CRDImages/as/web-large/'
IDS = list(range(100, 133))
TODAY = '2026-11-29'
TOMORROW = '2026-11-30'


def reviewed(i):
    return {'id': i, 'title': ['Jar', '陶罐'], 'date': ['8th century', '8 世纪'],
            'medium': ['Earthenware', '陶']}


def make_object(i):
    return {'objectID': i, 'title': 'Jar', 'objectDate': '8th century', 'medium': 'Earthenware',
            'accessionNumber': f'2000.{i}', 'period': 'Tang dynasty (618–907)', 'creditLine': 'Test fixture',
            'objectURL': r.DETAIL + str(i), 'isPublicDomain': True, 'primaryImageSmall': f'{SMALL_URL}{i}.jpg',
            'culture': 'China', 'country': '', 'department': 'Asian Art', 'objectBeginDate': 700, 'objectEndDate': 799}


class FakeMet:
    def __init__(self):
        self.records = {i: make_object(i) for i in IDS}
        self.images = {}
        self.image_calls = []

    def object(self, i):
        value = self.records[i]
        if isinstance(value, Exception):
            raise value
        return value

    def image(self, url):
        self.image_calls.append(url)
        value = self.images.get(url, JPEG)
        if isinstance(value, Exception):
            raise value
        return value


class CollectorTests(unittest.TestCase):
    def test_search_uses_paginated_asian_art_geography(self):
        met = r.Met()
        met.json = Mock(return_value={'total': 2, 'objectIDs': [1, 2]})
        self.assertEqual(met.search('jade', -3000, -500), (2, [1, 2]))
        url = urlsplit(met.json.call_args.args[0])
        self.assertTrue(url.path.endswith('/v1.1/search'))
        self.assertEqual(parse_qs(url.query), {'departmentId': ['6'], 'geoLocation': ['China'],
            'hasImages': ['true'], 'q': ['jade'], 'dateBegin': ['-3000'], 'dateEnd': ['-500'], 'limit': ['8']})

    def test_request_retries_429_and_enforces_byte_cap(self):
        met = r.Met()
        met.pace = Mock()
        headers = Message()
        headers['Retry-After'] = '2'
        delayed = HTTPError(SMALL_URL, 429, 'Busy', headers, BytesIO())
        response = Mock()
        response.status = 200
        response.headers = Message()
        response.headers['Content-Type'] = 'image/jpeg'
        response.read.return_value = JPEG
        opener = Mock()
        opener.open.side_effect = [delayed, nullcontext(response)]
        with patch.object(r, 'build_opener', return_value=opener), patch.object(r.time, 'sleep') as sleep:
            self.assertEqual(met.fetch(SMALL_URL, 'image/jpeg', 150_000), JPEG)
            sleep.assert_called_once_with(2)
            self.assertEqual(opener.open.call_count, 2)
        response.headers['Content-Length'] = '150001'
        response.read.reset_mock()
        opener.open.side_effect = None
        opener.open.return_value = nullcontext(response)
        with patch.object(r, 'build_opener', return_value=opener), self.assertRaises(r.Oversize):
            met.fetch(SMALL_URL, 'image/jpeg', 150_000)
        response.read.assert_not_called()

    def test_url_and_jpeg_validation(self):
        self.assertEqual(r.image_url(SMALL_URL + 'jar front.jpg'), SMALL_URL + 'jar%20front.jpg')
        for url in (SMALL_URL + '%2e%2e%2fobject.jpg', SMALL_URL + 'jar.jpg?format=html',
                    'http://images.metmuseum.org/CRDImages/as/web-large/a.jpg',
                    'https://images.metmuseum.org.evil.test/CRDImages/as/web-large/a.jpg',
                    'https://images.metmuseum.org/CRDImages/as/original/a.jpg'):
            with self.subTest(url=url), self.assertRaises(r.RefreshError):
                r.image_url(url)
        self.assertEqual(r.jpeg_dimensions(JPEG), (2, 3))
        for bad in (b'<!DOCTYPE html>', JPEG[:-2], JPEG.replace(b'\xff\xc0', b'\xff\xc3'), b'X' * 150_001):
            with self.subTest(size=len(bad)), self.assertRaises(r.RefreshError):
                r.jpeg_dimensions(bad)

    def test_scope_rejects_uncertain_culture_and_non_boolean_rights(self):
        met = FakeMet()
        met.records[100]['culture'] = 'China or Japan'
        self.assertIn('attribution', r.collect_object(met, reviewed(100))[2])
        met.records[100]['isPublicDomain'] = 1
        with self.assertRaisesRegex(r.RefreshError, 'CC0'):
            r.collect_object(met, reviewed(100))
        self.assertFalse(met.image_calls)

    def test_canonical_translations_fallback_on_revised_source(self):
        met = FakeMet()
        met.records[100]['title'] = 'Painted jar'
        with redirect_stderr(StringIO()) as errors:
            row, _, _ = r.collect_object(met, reviewed(100))
        self.assertEqual(row['title_zh'], 'Painted jar')
        self.assertEqual(row['medium_zh'], '陶')
        self.assertIn('Review Chinese title', errors.getvalue())


class PublishingTests(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.paths = r.Paths(Path(temporary.name))
        self.paths.tool.mkdir(parents=True)
        self.paths.snapshot.parent.mkdir(parents=True)
        self.met = FakeMet()
        self.roster = [reviewed(i) for i in reversed(IDS)]
        self.run_refresh(TODAY)

    def run_refresh(self, day=TOMORROW):
        with redirect_stderr(StringIO()), redirect_stdout(StringIO()):
            return r.refresh(self.paths, self.met, self.roster, day)

    def state(self):
        return self.paths.snapshot.read_bytes(), {
            thumb.name: thumb.read_bytes() for thumb in self.paths.thumbs.iterdir()
        }

    def test_identical_metadata_and_images_do_not_advance_as_of(self):
        before = self.state()
        self.assertFalse(self.run_refresh())
        self.assertEqual(self.state(), before)
        snapshot = r.read_snapshot(self.paths)
        self.assertEqual(snapshot['as_of'], TODAY)
        self.assertEqual([x['object_id'] for x in snapshot['objects']], IDS)

    def test_removes_confirmed_withdrawals_and_only_prunes_owned_images(self):
        previous = r.read_snapshot(self.paths)
        own = self.paths.tool / previous['objects'][0]['thumbnail']['path']
        unrelated = self.paths.thumbs / f"9999-{previous['objects'][0]['thumbnail']['sha256']}.jpg"
        unrelated.write_bytes(JPEG)
        self.met.records[100]['isPublicDomain'] = False
        self.met.images[SMALL_URL + '101.jpg'] = r.Missing('HTTP 404')
        self.met.image_calls.clear()
        self.assertTrue(self.run_refresh())
        new = r.read_snapshot(self.paths)
        self.assertEqual(new['as_of'], TOMORROW)
        self.assertEqual([x['object_id'] for x in new['objects']], IDS[2:])
        self.assertFalse(own.exists())
        self.assertEqual(unrelated.read_bytes(), JPEG)
        self.assertNotIn(SMALL_URL + '100.jpg', self.met.image_calls)

    def test_incomplete_fetch_preserves_old_snapshot_and_images(self):
        before = self.state()
        self.met.images[SMALL_URL + '132.jpg'] = JPEG_ALT
        self.met.records[100] = r.RefreshError('temporary upstream failure')
        with self.assertRaisesRegex(r.RefreshError, 'temporary upstream failure'):
            self.run_refresh()
        self.assertEqual(self.state(), before)
        self.assertFalse((self.paths.tool / '.refresh.lock').exists())

    def test_failed_snapshot_write_rolls_back_new_images(self):
        before = self.state()
        self.met.images[SMALL_URL + '132.jpg'] = JPEG_ALT
        atomic = r.atomic_write

        def fails_on_commit(path, data):
            if path == self.paths.snapshot:
                raise OSError('snapshot write failed')
            atomic(path, data)

        with patch.object(r, 'atomic_write', side_effect=fails_on_commit):
            with self.assertRaisesRegex(OSError, 'snapshot write failed'):
                self.run_refresh()
        self.assertEqual(self.state(), before)

    def test_overly_small_selection_is_not_published(self):
        before = self.state()
        for i in IDS[:4]:
            self.met.records[i]['isPublicDomain'] = False
        with self.assertRaisesRegex(r.RefreshError, 'object count'):
            self.run_refresh()
        self.assertEqual(self.state(), before)

    def test_offline_validator_rejects_tampered_paths_and_bytes(self):
        snapshot = r.read_snapshot(self.paths)
        tampered = deepcopy(snapshot)
        tampered['objects'][0]['thumbnail']['path'] = '../../bad.jpg'
        with self.assertRaisesRegex(r.RefreshError, 'path/hash'):
            r.validate(tampered, Mock(side_effect=AssertionError('invalid path was read')))
        first = self.paths.tool / snapshot['objects'][0]['thumbnail']['path']
        first.write_bytes(JPEG_ALT)
        with self.assertRaisesRegex(r.RefreshError, 'thumbnail bytes'):
            r.validate(snapshot, lambda relative: r.local_images(self.paths, relative))


if __name__ == '__main__':
    unittest.main()
