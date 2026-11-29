"""Exact marker counts and adjacent-word pairs, with identical reference tokenization."""

from collections import Counter
from html.parser import HTMLParser
import re
import unicodedata


# Juzek & Ward (COLING 2025), Appendix A, Table 2; keep the exact inflected forms.
MARKERS = (
    "advancements", "aligns", "boasts", "comprehending", "delve", "delved", "delves", "delving",
    "emphasizing", "garnered", "groundbreaking", "intricate", "intricacies", "realm", "showcases", "showcasing",
    "surpasses", "surpassing", "underscore", "underscores", "underscoring",
)
MARKER_SET = frozenset(MARKERS)
COUNT_FIELDS = ("texts", "words", "matches", "pairs", "unseen")
BLOCK_HTML = frozenset(("p", "br", "blockquote", "div", "li", "ul", "ol", "hr", "pre"))
HIDDEN_HTML = frozenset(("pre", "code", "script", "style"))
URL = re.compile(r"\b(?:https?://|ftp://|www\.)[^\s<>]+")
TEX_MATH = re.compile(r"(?<!\\)\${1,2}[^$]+\${1,2}|\\\(.*?\\\)|\\\[.*?\\\]", re.S)
WORD = re.compile(r"[^\W\d_]+(?:'[^\W\d_]+)*")
BOUNDARY = re.compile(r"[.!?]+(?:[\"')\]]+)?(?=\s|$)|\n[^\S\n]*\n")


class VisibleHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.hidden = []

    def handle_starttag(self, tag, attrs):
        if not self.hidden:
            if tag in BLOCK_HTML:
                self.parts.append("\n\n")
            elif tag in HIDDEN_HTML:
                self.parts.append(" ")
        if tag in HIDDEN_HTML:
            self.hidden.append(tag)

    def handle_endtag(self, tag):
        if self.hidden and tag == self.hidden[-1]:
            self.hidden.pop()
        if not self.hidden and tag in BLOCK_HTML:
            self.parts.append("\n\n")

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)


def token_segments(source, text):
    if source == "hn":
        parser = VisibleHTML()
        parser.feed(text)
        parser.close()
        text = "".join(parser.parts)
    else:
        text = TEX_MATH.sub(" ", text)
    text = unicodedata.normalize("NFKC", text).casefold().replace("\u2019", "'").replace("\u2018", "'")
    text = text.replace("\u201d", '"').replace("\u201c", '"')
    text = URL.sub(lambda match: " " + match[0][len(match[0].rstrip(".!?,:;")):], text)
    for segment in BOUNDARY.split(text):
        if tokens := WORD.findall(segment):
            yield tokens


def word_pairs(tokens):
    return (f"{left} {right}" for left, right in zip(tokens, tokens[1:]))


def reference_pairs(source, records):
    known = set()
    texts = words = pairs = 0
    for _, text in records:
        segments = list(token_segments(source, text))
        if segments:
            texts += 1
        for tokens in segments:
            words += len(tokens)
            pairs += len(tokens) - 1
            known.update(word_pairs(tokens))
    return known, {"texts": texts, "words": words, "pairs": pairs, "distinct_pairs": len(known)}


def measure(source, records, known):
    terms = Counter()
    texts = words = pairs = unseen = 0
    for _, text in records:
        segments = list(token_segments(source, text))
        if segments:
            texts += 1
        for tokens in segments:
            words += len(tokens)
            pairs += len(tokens) - 1
            terms.update(token for token in tokens if token in MARKER_SET)
            unseen += sum(pair not in known for pair in word_pairs(tokens))
    return {
        "texts": texts, "words": words, "matches": sum(terms.values()), "pairs": pairs, "unseen": unseen,
        "term_counts": dict(sorted(terms.items())),
    }


def pooled(rows):
    return {field: sum(row[field] for row in rows) for field in COUNT_FIELDS}


def with_rates(counts, baseline):
    return {
        **{field: counts[field] for field in COUNT_FIELDS},
        "rate": round(10000 * counts["matches"] / counts["words"], 9),
        "index": round(100 * counts["matches"] * baseline["words"] / (counts["words"] * baseline["matches"]), 1),
        "unseen_rate": round(100 * counts["unseen"] / counts["pairs"], 6),
    }
