#!/usr/bin/env python3
"""Non-admission geometry probe: read only COCO's official train image metadata.

Uses bounded byte ranges, drops bytes after the top-level images array, does
not fetch the image archive, and never opens any blind reference. Annotation
widths/heights are neither EXIF-oriented nor full-decode evidence.
"""
from __future__ import annotations

from collections import Counter
from functools import lru_cache
import io
import json
from urllib.request import Request, urlopen
import zipfile

from common import BINS, NEGATIVE_QUOTAS, bucket

URL = 'http://images.cocodataset.org/annotations/annotations_trainval2017.zip'
ZIP_BYTES = 252_907_541
ETAG = '"f4bbac642086de4f52a3fdda2de5fa2c"'
BLOCK = 512 * 1024
ATTRIBUTE = 'annotations/instances_train2017.json'


class Ranges(io.RawIOBase):
    def __init__(self):
        self.pos = self.network_bytes = self.range_requests = 0

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        self.pos = (0, self.pos, ZIP_BYTES)[whence] + offset
        if self.pos < 0:
            raise ValueError('negative source offset')
        return self.pos

    @lru_cache(maxsize=8)
    def block(self, start):
        end = min(start + BLOCK, ZIP_BYTES) - 1
        headers = {'If-Match': ETAG, 'Range': f'bytes={start}-{end}'}
        with urlopen(Request(URL, headers=headers), timeout=30) as reply:
            if (reply.geturl(), reply.status, reply.headers.get('ETag'), reply.headers.get('Content-Range')) != (
                    URL, 206, ETAG, f'bytes {start}-{end}/{ZIP_BYTES}'):
                raise ValueError('annotation ZIP representation did not match the official pin')
            value = reply.read(end - start + 2)
        if len(value) != end - start + 1:
            raise ValueError('incomplete annotation ZIP range')
        self.range_requests += 1
        self.network_bytes += len(value)
        if self.network_bytes > 16 * 1024 * 1024:
            raise RuntimeError('geometry probe exceeded 16 MiB bounded network budget')
        return value

    def read(self, size=-1):
        stop = ZIP_BYTES if size == -1 else min(ZIP_BYTES, self.pos + size)
        result = bytearray()
        while self.pos < stop:
            start = self.pos // BLOCK * BLOCK
            data = self.block(start)
            count = min(start + len(data), stop) - self.pos
            result.extend(data[self.pos - start:self.pos - start + count])
            self.pos += count
        return bytes(result)


class ImageMetadata:
    def __init__(self, stream):
        self.stream, self.buffer, self.eof = stream, '', False
        self.decoder = json.JSONDecoder()

    def more(self):
        if self.eof:
            raise EOFError('unexpected EOF in geometry metadata probe')
        text = self.stream.read(64 * 1024)
        self.eof = not text
        self.buffer += text

    def char(self):
        self.buffer = self.buffer.lstrip()
        while not self.buffer:
            self.more()
            self.buffer = self.buffer.lstrip()
        return self.buffer[0]

    def expect(self, token):
        if self.char() != token:
            raise ValueError('unexpected JSON structure before end of COCO image metadata')
        self.buffer = self.buffer[1:]

    def value(self):
        self.char()
        while True:
            try:
                value, at = self.decoder.raw_decode(self.buffer)
            except json.JSONDecodeError:
                self.more()
                continue
            self.buffer = self.buffer[at:]
            return value

    def images(self):
        self.expect('{')
        while True:
            key = self.value()
            self.expect(':')
            if key == 'images':
                break
            if key not in ('info', 'licenses'):
                raise ValueError('refuse to parse non-image metadata beyond the image array')
            self.value()
            self.expect(',')
        self.expect('[')
        while self.char() != ']':
            yield self.value()
            if self.char() == ',':
                self.expect(',')
            elif self.char() != ']':
                raise ValueError('invalid COCO train image array')
        self.expect(']')


def main():
    ids, all_counts, eligible = set(), Counter(), Counter()
    with Ranges() as source, zipfile.ZipFile(source) as archive:
        with archive.open(ATTRIBUTE) as member, io.TextIOWrapper(member, encoding='UTF-8') as stream:
            for geometry in ImageMetadata(stream).images():
                w, h, ident = (geometry[key] for key in ('width', 'height', 'id'))
                if type(w) is not int or type(h) is not int or type(ident) is not int or ident in ids:
                    raise ValueError('invalid COCO image metadata projection')
                ids.add(ident)
                all_counts[bucket(w, h)] += 1
                if min(w, h) >= 256:
                    eligible[bucket(w, h)] += 1
        if len(ids) != 118_287:
            raise ValueError('official COCO train2017 image metadata count changed')
        print(json.dumps({
            'provisional_not_admission': True, 'method': 'official image metadata geometry only',
            'source': URL, 'zip_etag': ETAG.strip('"'), 'ranges_bytes_read': source.network_bytes,
            'range_requests': source.range_requests, 'image_ids': len(ids), 'buckets': BINS,
            'all_metadata_dims': [all_counts[i] for i in range(5)],
            'min_height_and_width_256_metadata': [eligible[i] for i in range(5)],
            'fixed_negative_quotas': NEGATIVE_QUOTAS,
            'warning': 'not EXIF-oriented; never verifies decode or overlap; not proof of capacity',
        }, indent=2))


if __name__ == '__main__':
    main()
