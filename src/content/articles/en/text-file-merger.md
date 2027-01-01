---
title: "Text File Merger: File order, separators, and code blocks"
lang: "en"
date: "2026-12-31"
permalink: "/en/text-file-merger/"
translation_key: "text-file-merger"
project_page: "/tools/text-file-merger/"
original_post: "/zh/2026/12/31/text-file-merger/"
---

When you combine several notes into one file, use Text File Merger to put them in order and check where each one starts in **Preview merge**. The first example uses two small files to show how line breaks and separators affect the result. The second uses `main.py` to show how to put source code in a Markdown code block.

## Check the line break with two text files

Make two files. Put only `red` in `a.txt` and only `blue` in `b.txt`, with no line break at the end of either file. If your editor adds a final line break when you save, you can use **Paste text** in the merger instead. Enter the file name and its text, then click **Add as file** for each one.

Drop the files onto the page or click **Choose files**. Under **File order**, put `a.txt` before `b.txt`. You can drag the cards or use **Move earlier** and **Move later** on the cards. Under **Export**, set **File format** to **TXT (.txt)** and set both **Separator** and **File-name heading** to **None**. Click **Preview merge**. The two pieces appear together on one line as `redblue`.

The screenshot shows where the controls are. It shows the default settings before any files have been added.

![Text File Merger in Chinese, with the file list on the left and export settings on the right](/img/articles/text-file-merger/screenshot.webp)

The tool reads the text from each file and joins it in list order. With these settings, it puts nothing between the two pieces, so `blue` starts immediately after `red`. To see the effect of a line break, add one at the end of `a.txt`. Remove the old `a.txt` from the list, add the edited copy, and move it back to the top. With the same settings, the preview now shows `red` on the first line and `blue` on the second. Editors, scripts, and file splitting programs can all leave a file without a final line break. The preview shows what happens at the join.

<div data-article-experience></div>

## Mark where each file starts

If you need to leave the source files as they are, set **Separator** to **Blank line** to leave an empty line between the two pieces. For your own marker, select **Custom template** and enter something like <code>&#45;&#45;&#45;</code> in **Separator before each file**. The template also appears before the first file. Open **Preview merge** again to check where the markers appear.

You can also show the source file names. Leave **Separator** at **None** and set **File-name heading** to **H2**. In TXT, `a.txt` and `b.txt` each get a line of their own, followed by their text. The names appear as plain text, with no Markdown heading marks.

## Put Python source in a Markdown code block

Add a `main.py` file, change **File format** to **Markdown (.md)**, and turn on **Fence source code automatically**. Open **Preview merge** to see a line marking the start of the code and another marking the end. The tool recognises the `.py` extension and adds `python` to the opening fence so a Markdown reader can display the block as Python code. Switching back to **TXT (.txt)** hides the automatic fencing option.

The file order in the list is the order in the result. After you change the order or the export settings, open **Preview merge** again and check how the end of each file meets the start of the next. To take the full text, click **Copy** in the preview, or close the preview and click **Download** under **Export**. The browser reads, merges, and exports the files on your device. It leaves the source files unchanged and does not upload them.
