#!/usr/bin/env python3
"""Build the two Reading Friction evidence assets from pinned public inputs."""

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import gzip
from hashlib import sha256
import io
import json
from pathlib import Path
import re
import shutil
import tempfile
import unicodedata
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET
import zipfile
import zlib

import msgpack

OUTPUT = Path(__file__).resolve().parents[3] / "public/tools/reading-friction"
OA_WIKI = "https://huggingface.co/datasets/common-pile/wikimedia/resolve/781b263a6546515543bec3968ad4743fbc152b72/"
OA_PMC = "https://huggingface.co/datasets/common-pile/pubmed/resolve/648b8cfc93953ca0663a9c96a8d842a91b98fb64/"
# Byte lengths apply only to gzip prefixes. These end at a reproducible compressed
# offset, not the end of the upstream shard; the last incomplete record is dropped.
INPUTS = {
    "english-wordnet-2025.xml.gz": (
        "https://en-word.net/static/english-wordnet-2025.xml.gz",
        "9ca6d1dcb75f822fdd66617f7d9da48142ace38dd544d6ad5e2feca1674ad3fe", None),
    "english-wordnet-2025.zip": (
        "https://en-word.net/static/english-wordnet-2025.zip",
        "38b16326159f51853626b7d24a44c453fa88ab33f06fce5ec8fc5996d1c2be93", None),
    "wordfreq-3.1.1-py3-none-any.whl": (
        "https://files.pythonhosted.org/packages/24/61/62835c475d69872d30689f284497853fe33fe1d6dd18f57346d13305861d/wordfreq-3.1.1-py3-none-any.whl",
        "4b1c6ecffc6198be3396d5cf871c4423ca71c907c231348d352dd54d62b97473", None),
    "wikipedia-prefix.gz": (
        OA_WIKI + "00000_wikipedia.com.jsonl.gz?download=true",
        "5995568ca12c8ee5d9571d99609cc742f1cb7ac9861627af0193a138ae9d17c7", 16 << 20),
    "wikibooks-prefix.gz": (
        OA_WIKI + "00000_wikibooks.com.jsonl.gz?download=true",
        "bf68b6feae28b1e0506735485936bb724fe7da3e3429bc63f23277d6aa2ed17b", 16 << 20),
    "pubmed-prefix.gz": (
        OA_PMC + "data/00000_pubmedcentral.jsonl.gz?download=true",
        "82767d6a21ddb9f87ba04a6597e48a52726813c78ff90877c5d8f769b9a8ab1b", 32 << 20),
}
CORPORA = {
    "wikipedia-prefix.gz": ("general", "Wikipedia"),
    "wikibooks-prefix.gz": ("technical", "Wikibooks"),
    "pubmed-prefix.gz": ("technical", "PubMed Central"),
}
POS = {"n": 1, "a": 2, "s": 2, "v": 4, "r": 8}
WORD = re.compile(r"[a-z]+(?:'[a-z]+)*\Z")
TOKEN = re.compile(r"[^\W\d_]+(?:'[^\W\d_]+)*")
SEPARATOR = re.compile(r"[ \t]+\Z")
APOSTROPHES = str.maketrans({"\u2018": "'", "\u2019": "'", "\u02bc": "'", "\u00ad": None})
ADJACENT = 1 | 2
MIDDLE = frozenset("a an the and for in of on to with".split())
TRAILING_SECTION = re.compile(r"(?im)^(?:#{1,6}[ \t]+)?(?:references|bibliography)[ \t]*(?:\{[^\n]*\})?[ \t]*\r?$")
LICENSES = frozenset({"https://creativecommons.org/licenses/by/4.0/",
                      "https://creativecommons.org/licenses/by-sa/4.0/",
                      "https://creativecommons.org/publicdomain/zero/1.0/"})
ZIPF_MIN = 25
BIGRAM_ZIPF_MIN = 40
PHRASE_LIMITS = {"general": {2: 41000, 3: 14000}, "technical": {2: 50000, 3: 30000}}
DOC_MINIMUM = {2: 4, 3: 5}


def normalize(text):
    return unicodedata.normalize("NFKC", text).lower().translate(APOSTROPHES)


def word_key(text):
    return len(text) <= 48 and WORD.fullmatch(text) is not None


def digest(path):
    with path.open("rb") as file:
        return hashlib_digest(file)


def hashlib_digest(file):
    checksum = sha256()
    for block in iter(lambda: file.read(1 << 20), b""):
        checksum.update(block)
    return checksum.hexdigest()


def source(cache, name, offline):
    url, expected, limit = INPUTS[name]
    path = cache / name
    if path.is_file():
        if digest(path) != expected:
            raise ValueError(f"Checksum mismatch: {path}; move it out of the cache before rebuilding")
        return path
    if offline:
        raise FileNotFoundError(f"Missing cached input: {path}")
    headers = {"User-Agent": "ReadingFrictionEvidence/1.0"}
    if limit:
        headers["Range"] = f"bytes=0-{limit - 1}"
    with urlopen(Request(url, headers=headers), timeout=90) as response:
        if limit and response.status == 206 and not response.headers.get("Content-Range", "").startswith(f"bytes 0-{limit - 1}/"):
            raise ValueError(f"Unexpected range response: {name}")
        with tempfile.TemporaryFile() as staging:
            if limit:
                remaining = limit
                while remaining:
                    block = response.read(min(remaining, 1 << 20))
                    if not block:
                        break
                    staging.write(block)
                    remaining -= len(block)
            else:
                shutil.copyfileobj(response, staging, length=1 << 20)
            staging.seek(0)
            if hashlib_digest(staging) != expected:
                raise ValueError(f"Checksum mismatch while downloading {name}")
            staging.seek(0)
            with path.open("xb") as file:
                shutil.copyfileobj(staging, file, length=1 << 20)
    return path


def frequencies(path):
    with zipfile.ZipFile(path) as wheel:
        with wheel.open("wordfreq/data/large_en.msgpack.gz") as file:
            header, *bins = msgpack.unpackb(gzip.decompress(file.read()), raw=False)
    if header != {"format": "cB", "version": 1} or len(bins) != 800:
        raise ValueError("Unexpected wordfreq bin format")
    # Bin i is 10^(-i/100) occurrences per token; Zipf is log10 per billion.
    result = {}
    for index, words in enumerate(bins):
        zipf_tenths = (905 - index) // 10
        if zipf_tenths < ZIPF_MIN:
            break
        for word in words:
            key = normalize(word)
            if word_key(key):
                result.setdefault(key, zipf_tenths)  # Highest bin on a normalization collision.
    if not 75 <= result.get("the", 0) <= 80 or not 50 <= result.get("word", 0) <= 56:
        raise ValueError("Unexpected wordfreq scale")
    return result


def wordnet(path, exceptions):
    words, phrases = {}, set()
    with gzip.open(path, "rb") as file:
        stack = []
        for event, item in ET.iterparse(file, events=("start", "end")):
            if event == "start":
                stack.append(item)
                continue
            if item.tag == "LexicalEntry":
                lemma = item.find("Lemma")
                bit = POS.get(lemma.attrib["partOfSpeech"], 0)
                for form in (lemma, *item.findall("Form")):
                    key = " ".join(normalize(form.attrib["writtenForm"]).split())
                    if bit and word_key(key):
                        words[key] = words.get(key, 0) | bit
                    parts = key.split(" ")
                    if 2 <= len(parts) <= 3 and all(word_key(part) for part in parts):
                        phrases.add(key)
            if len(stack) == 3:  # Remove consumed entries and synsets from the tree.
                stack[-2].remove(item)
            stack.pop()
    with zipfile.ZipFile(exceptions) as archive:
        for name, bit in (("noun", 1), ("adj", 2), ("verb", 4), ("adv", 8)):
            with archive.open(f"oewn2025/{name}.exc") as file:
                for line in io.TextIOWrapper(file, encoding="utf-8"):
                    form, *lemmas = normalize(line).split()
                    if word_key(form) and any(words.get(lemma, 0) & bit for lemma in lemmas):
                        words[form] = words.get(form, 0) | bit
    return words, phrases


def regular_forms(word, pos):
    consonant_y = len(word) > 2 and word.endswith("y") and word[-2] not in "aeiou"
    if pos & (1 | 4):
        plural = (word[:-1] + "ies" if consonant_y else word + "es"
                  if word.endswith(("s", "x", "z", "ch", "sh")) else word + "s")
        yield plural, pos & (1 | 4)
    if pos & 4:
        yield (word[:-1] + "ied" if consonant_y else word + "d" if word.endswith("e") else word + "ed"), 4
        stem = word[:-2] + "y" if word.endswith("ie") else word[:-1] if word.endswith("e") and not word.endswith(("ee", "ye", "oe")) else word
        yield stem + "ing", 4
    if pos & 2:
        stem = word[:-1] + "i" if consonant_y else word[:-1] if word.endswith("e") else word
        yield stem + "er", 2
        yield stem + "est", 2


def expand_pos(words, zipfs):
    expanded = dict(words)
    for lemma, pos in words.items():
        if not lemma.isalpha():
            continue
        for word, bit in regular_forms(lemma, pos):
            if word in zipfs:
                expanded[word] = expanded.get(word, 0) | bit
    return expanded


def jsonl_prefix(path):
    # One gzip stream is cut mid-file. Only complete lines count; the digest
    # already verifies the entire compressed prefix before decompression.
    decoder, pending = zlib.decompressobj(wbits=31), b""
    with path.open("rb") as file:
        for block in iter(lambda: file.read(1 << 18), b""):
            lines = (pending + decoder.decompress(block)).split(b"\n")
            pending = lines.pop()
            for line in lines:
                if line:
                    yield json.loads(line)
    if decoder.unused_data:
        raise ValueError(f"Unexpected second gzip stream: {path}")


def phrase_windows(text, words):
    left = middle = ""
    left_pos = middle_pos = end = 0
    for token in TOKEN.finditer(normalize(text)):
        text_gap = token.string[end:token.start()]
        if not SEPARATOR.fullmatch(text_gap):
            left = middle = ""
            left_pos = middle_pos = 0
        word = token[0]
        pos = words.get(word, 0)  # Unrecognized Unicode forms cannot act as English keys.
        if pos & 1 and middle_pos & ADJACENT:
            yield f"{middle} {word}"
        if pos & 1 and left_pos & ADJACENT and (middle_pos & ADJACENT or middle in MIDDLE):
            yield f"{left} {middle} {word}"
        left, middle = middle, word
        left_pos, middle_pos, end = middle_pos, pos, token.end()


def document_counts(path, words, wiki):
    counts, ids, licenses = Counter(), set(), Counter()
    for row in jsonl_prefix(path):
        meta = row["metadata"]
        license_url = meta.get("license", "").rsplit(" - ", 1)[-1]
        if license_url not in LICENSES or (wiki and str(meta.get("namespace")) != "0"):
            continue
        identifier = row["id"]
        if identifier in ids:
            continue
        ids.add(identifier)
        licenses[license_url] += 1
        text = TRAILING_SECTION.split(row["text"], maxsplit=1)[0]
        counts.update(set(phrase_windows(text, words)))
    return counts, dict(sorted(licenses.items()))


def retained(counts, family):
    chosen = set()
    for size, limit in PHRASE_LIMITS[family].items():
        eligible, left_totals, right_totals = [], Counter(), Counter()
        for phrase, count in counts.items():
            if count < DOC_MINIMUM[size] or phrase.count(" ") != size - 1:
                continue
            left, right = phrase.rsplit(" ", 1)
            eligible.append((phrase, count, left, right))
            left_totals[left] += count
            right_totals[right] += count
        # When counts tie, prioritize the combination with narrower modifier/head
        # contexts. This only ranks positive attestations for the size budget.
        ranked = sorted((-count, left_totals[left] * right_totals[right], phrase)
                        for phrase, count, left, right in eligible)
        chosen.update(phrase for _, _, phrase in ranked[:limit])
    return chosen


def observed_common_bigrams(corpora, zipfs):
    cohort = {word for word, zipf in zipfs.items() if zipf >= BIGRAM_ZIPF_MIN}
    for counts in corpora:
        for phrase in counts:
            left, _, right = phrase.partition(" ")
            if left in cohort and right in cohort:  # Trigram suffixes cannot be single-word keys.
                yield phrase


def provenance(names):
    return {name: {"url": INPUTS[name][0], "sha256": INPUTS[name][1], "prefixBytes": INPUTS[name][2]}
            for name in names}


def canonical_json(data):
    return (json.dumps(data, ensure_ascii=True, separators=(",", ":"), sort_keys=True) + "\n").encode("utf-8")


def output(name, data, check):
    path = OUTPUT / f"evidence-{name}.v1.json.gz"
    payload = canonical_json(data)
    stream = io.BytesIO()
    with gzip.GzipFile(filename="", fileobj=stream, mode="wb", mtime=0, compresslevel=9) as file:
        file.write(payload)
    compressed = stream.getvalue()
    if check:
        stored = path.read_bytes()
        if gzip.decompress(stored) != payload:
            raise ValueError(f"Stale or changed data: {path}")
        status = "byte-identical" if stored == compressed else "identical JSON (different gzip encoding)"
    else:
        path.write_bytes(compressed)
        status = "generated"
    print(f"{path.name}: {len(data['rows']):,} rows; {len(compressed):,} bytes gzip; "
          f"{status}; canonical JSON SHA-256 {sha256(payload).hexdigest()}", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path(tempfile.gettempdir()) / "reading-friction-evidence-v1")
    parser.add_argument("--offline", action="store_true", help="Require all inputs to be present in --cache")
    parser.add_argument("--check", action="store_true", help="Verify checked-in assets instead of writing them")
    args = parser.parse_args()
    if not args.offline:
        args.cache.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(max_workers=3) as pool:
        files = dict(zip(INPUTS, pool.map(lambda name: source(args.cache, name, args.offline), INPUTS)))
    zipfs = frequencies(files["wordfreq-3.1.1-py3-none-any.whl"])
    lexical, phrases = wordnet(files["english-wordnet-2025.xml.gz"], files["english-wordnet-2025.zip"])
    words = expand_pos(lexical, zipfs)
    word_rows = {word: [words.get(word, 0), zipfs.get(word)] for word in words.keys() | zipfs.keys()}
    print(f"Word evidence: {len(lexical):,} lexicon forms, {len(words):,} expanded POS forms, {len(zipfs):,} frequencies.", flush=True)
    # Embed the full public credit/terms notice so it travels with each asset.
    notice = (OUTPUT / "evidence-sources.txt").read_text(encoding="utf-8")
    output("words", {"version": 1, "sources": provenance(name for name in INPUTS if name not in CORPORA),
                     "attribution": notice, "rows": word_rows}, args.check)
    counts = {"general": Counter(), "technical": Counter()}
    details = provenance(CORPORA)
    details.update(provenance(name for name in INPUTS if name not in CORPORA))
    for name, (family, label) in CORPORA.items():
        corpus_counts, licenses = document_counts(files[name], words, label != "PubMed Central")
        counts[family].update(corpus_counts)
        details[name].update({"documents": sum(licenses.values()), "licenseCounts": licenses, "family": family})
        print(f"{label}: {sum(licenses.values()):,} documents; {len(corpus_counts):,} distinct candidates.", flush=True)
    general, technical = counts["general"], counts["technical"]
    selected = phrases | retained(general, "general") | retained(technical, "technical")
    previous_size = len(selected)
    selected.update(observed_common_bigrams((general, technical), zipfs))
    added_bigrams = len(selected) - previous_size
    phrase_rows = {phrase: [int(phrase in phrases), general[phrase], technical[phrase]] for phrase in selected}
    print(f"Phrase evidence: {len(phrases):,} WordNet expressions, "
          f"{sum(key.count(' ') == 1 for key in selected):,} bigrams ({added_bigrams:,} added by the Zipf cohort), "
          f"{sum(key.count(' ') == 2 for key in selected):,} trigrams.", flush=True)
    output("phrases", {"version": 1, "sources": details, "attribution": notice, "rows": phrase_rows}, args.check)


if __name__ == "__main__":
    main()
