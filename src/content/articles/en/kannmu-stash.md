---
title: "Keep a clean screenshot and a marked copy"
lang: "en"
date: "2026-12-31"
permalink: "/en/kannmu-stash/"
translation_key: "kannmu-stash"
project_page: "/tools/kannmu-stash/"
original_post: "/zh/2026/12/31/kannmu-stash/"
---

Before sending a screenshot, there is usually a step where you trim an edge off and black out a username. I almost always want the untouched version kept somewhere, in case I need to check what it originally said a week later. Most screenshot tools flatten the picture at save time and the original is gone. Kannmu Stash is built around the opposite idea: one saved item holds two states, the bytes that came in and the version you edited, and you can flip between them whenever you like.

## Crop, then actually check the file

Drag a screenshot into the stash and a new entry shows up in the list. Open it and the image editor is right there. Draw a mark on top, box out an area to blur, or grab the crop handles and pull the frame past a sidebar that shouldn't be in the shot.

When you're done, there are two toggles in the corner: **Current** and **Original**. Original is the image exactly as it arrived, down to the pixel. Current is what you cropped and marked. The toggle isn't an undo button; it just switches which version you're looking at, and both are stored with the item, so they survive closing the tab. Undo is the genuinely temporary thing here — it only lives for as long as the item's detail view is open.

If this image is going out, download it from **Current**, open the downloaded file in your image viewer, and confirm with your own eyes that the edge really is gone. Don't send the ZIP by mistake: backups carry the full original, and cropping or masking only touches the Current version. That asymmetry is deliberate. Stash would rather keep an extra copy than quietly destroy the source material.

![kannmu-stash in use](/img/articles/kannmu-stash/screenshot.webp)

## Re-pasting lands on the old entry

Stash identifies things by their bytes. Drag the same screenshot in twice, or paste the same block of text again, and it won't create a second row. It hashes the input with SHA-256 and takes you to the entry that already exists. Saving the same screenshot from four different chat windows still leaves one entry in the list. Blank entries you create by hand go the other way — each gets its own ID and never collides with anything else.

Once things are in, the list renders in pages of 36, so a few thousand thumbnails don't all get laid out at once. One search box covers text inside the original, text in edited content, table cells, filenames, and notes. Files are stored as raw bytes in the browser's IndexedDB, with limits of 4 MiB for a text entry, 64 MiB for a file, and 256 MiB for a backup archive. Editable images have their own ceiling: 32 MiB, an 8192-pixel long edge, and 24 megapixels total. Past those, an image still saves as a plain file, you just can't edit it in the browser. SVG is capped separately at 2 MiB.

## Moving the data to another browser

Everything lives in one browser profile. The English and Chinese pages share an origin and therefore the same database, so items saved on one are visible on the other. A different browser profile, however, starts empty. A few other things wipe the data too: clearing site data, a private window closing, and browsers that can't serialize Blob objects for persistence. Don't let important screenshots exist only inside a browser.

To move them, **Back up ZIP** takes originals and edits together. At the destination there are two restore paths, and the difference matters:

- **Merge backup** keeps whatever is already there and skips duplicates. Good for combining two machines' stashes.
- **Replace** clears the destination first and then writes the backup in. It asks for confirmation, because a misclick doesn't come back.

A restore validates the whole archive before writing, then finishes in a single IndexedDB transaction, so a failed import doesn't leave half the records behind. Deleting by accident is also recoverable: there's a 5-second window to undo. Automatic time-based cleanup skips starred items and judges age by last use, not creation date.

## When not to open it

Stash reads the clipboard directly and installs offline over HTTPS or localhost. Drag-and-drop, pasting, and picking a local file all work, which makes it a decent temporary holding area. It is not a password manager. Everything sits in plain form in one browser's IndexedDB, readable by anyone with access to the machine. If a screenshot contains credentials, ID numbers, or private chat, remove the item after you're done and run a cleanup.

My own pattern is simple: screenshots I need to send, edit, or keep from today go in; the edited one is exported from Current and sent; the original stays in case I need to compare; a few days later the cleanup catches up. That's the whole workflow.
