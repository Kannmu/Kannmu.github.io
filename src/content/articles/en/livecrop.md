---
title: "Choosing a crop for a photo of a stream"
lang: "en"
date: "2026-12-31"
permalink: "/en/livecrop/"
translation_key: "livecrop"
project_page: "/tools/livecrop/"
original_post: "/zh/2026/12/31/livecrop/"
---

Most of my landscape photos are casual ones taken at a stream: slightly tilted, a stray rock at the edge, the water cut off on one side. Fine when I take them, awkward a month later when I have to decide how they should be framed. LiveCrop is built for that decision: give it one photo, it proposes up to three compositions, you pick one and export it.

## Walk through the sample first

Open the page and click **Try this photo**. The sample is a stream running between rocks in a green forest. Notice which edge the water enters from and which edge it leaves through, then click through the proposed results one by one and watch whether the near bank is still in frame.

That last detail sets up the judgement you'll need for your own photos: if the rocks in the foreground pull the eye into the stream, a tighter crop that cuts them out is the wrong answer even if the tool ranks it first. The tool sorts by image quality; it has no idea what you wanted to keep when you pressed the shutter.

## Working through your own photos

Click **Choose photos**, or drop files into the workspace. JPEG, PNG and still WebP are accepted. Each photo gets up to three results, which may be a plain crop, a straightening, or a perspective change.

When choosing, look at two things rather than just the first thumbnail: whether the preview edges cut something that should stay, and whether objects you recognise look squashed or skewed. Straightening and perspective correction move more pixels than a crop does, so on a photo with visible verticals the second result may look more natural than the one on top.

Then there are two exit points. **Save image** exports the chosen result for the active photo only; **Download ZIP** packs the selected result of each processed photo. Besides the images, the ZIP carries a `livecrop.json` recording which four corners of the source were used for each export and the output size. The originals are not in the ZIP, so this file is not a way to reconstruct them; it's a ledger for downstream, telling you later how each image was transformed.

## How it works, and the trade

Searching for candidate compositions happens on a downscaled copy. Shrinking a large photo makes the scoring fast, and the thumbnail is detailed enough to judge framing. On export, the chosen transform is applied to the original: it takes four corners on the source image and maps them to the corners of an output rectangle. That's why a result can include perspective change as well as cropping — the four points don't have to form a rectangle.

Because scoring runs on a small copy, a score is an approximation of framing quality; edge detail can get lost in the thumbnail, which is why the preview is there to be inspected before you commit. Export works at full resolution without scaling down, at the cost of a longer wait per photo.

Everything runs in the browser: the composition search happens in a worker, falling back to the main document when a worker isn't available; the warp uses WebGPU where supported and the CPU otherwise. Photos are never uploaded, which is also why your selections only live on this machine until the page is reloaded.

Batch import takes up to 64 photos at once, with per-photo limits of 32 MiB, 50 megapixels and 16,384 px per side. When a file exceeds a limit, the current photo is finished and the rest of that import is left unread, so a half-processed batch doesn't turn into a pile of partial output.

## Limits

It doesn't read your taste and it doesn't colour-grade; it only answers how this photo could be framed. There are no more than three candidates, and a photo the engine sees no point in cropping may get just one. When the subject is unclear, or when the part you want to keep is exactly what it wants to crop away, dropping the auto suggestions and straightening by hand is usually faster.

One thing worth watching next is interfaces like WebMCP: the page's actions accept explicit input but cannot read the files you have selected, so external calls and manual use stay on separate paths.
