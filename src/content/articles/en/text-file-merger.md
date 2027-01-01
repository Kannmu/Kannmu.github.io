---
title: "Why two merged text files can turn into one line"
lang: "en"
date: "2026-12-31"
permalink: "/en/text-file-merger/"
translation_key: "text-file-merger"
project_page: "/tools/text-file-merger/"
original_post: "/zh/2026/12/31/text-file-merger/"
---

You have a handful of scratch notes and want to stitch them into one Markdown file for a colleague. You drop them all into the merger, export, open it, and the `red` at the end of the first file and the `blue` at the start of the second sit on the same line: `redblue`. Nothing is broken. The tool did exactly what you told it to do, which was to add nothing between them.

## Reproducing it in two files

Make `a.txt` contain just `red` and `b.txt` contain just `blue`, neither ending in a newline. Load them in that order, keep `a` before `b`, choose **TXT (.txt)** as the file format, and set both **Separator** and **File-name heading** to **None**. Open **Preview merge**. The two bodies meet with no gap: `redblue`.

The reason is plain: merging is a byte concatenation in list order. `a.txt` has no trailing newline, the tool didn't add one on its own, so the first character of `b.txt` lands right after the last line of `a.txt`. We often assume a file always ends with a carriage return; plenty of editors and scripts don't write one. Files that were split apart, or logs written without a final newline, hit this all the time.

![text-file-merger running view](/img/articles/text-file-merger/screenshot.webp)

## Putting the seam under your control

Once you know the problem lives at the seam, the choices are clear. If each file should occupy its own line, the honest fix is at the source: add a newline at the end of `a.txt`. Then it comes out right no matter which tool merges it later. If the source is inconvenient to touch, the merger has options that do the job for you.

To make it obvious where each file starts, turn on **File-name heading**. In TXT mode the file name gets a plain line all to itself, with no heading syntax, and that line itself separates the bodies. **Separator** is a different thing: it inserts a custom string of your choosing between each pair of files, a blank line or <code>&#45;&#45;&#45;</code> perhaps. The tool never picks one for you.

One detail worth remembering: when both **Separator** and **File-name heading** are set to **None**, not a single character appears between bodies. What the seam looks like therefore depends on whether the previous file ended in a newline on its own. Treat those two settings as switches you combine, not as a safety net that always separates things, and check the preview.

## Merging source code takes one more step

Sometimes the files being merged are code you want a human to read, like a `main.py` bundled into a Markdown document. Pick **Markdown** as the format and switch on **Fence source code automatically**. The preview then shows a language-tagged code block, so the reader doesn't have to guess the language. Choose TXT and this option hides itself, since a fence inside plain text means nothing.

Order matters too. The bodies are concatenated in the order shown in the list, so rearranging the files changes which two pieces meet at a boundary. Before copying or downloading, scan the joins in the preview, especially how the first file and the last file end.

## Limits and what's next

Merging runs locally; nothing is uploaded, and the preview is exactly what you will export. The tool does one job (stitched text under rules you set), and it will not guess formats, add newlines for you, or rewrite your source files. That predictability is the point. Next time two pieces fuse together, don't suspect the tool. Look at the last character of the previous file, then check whether both **Separator** and **File-name heading** are off. The merger only concatenates; the shape of the seam is yours to declare.
