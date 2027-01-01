---
title: "LiveCrop: Compare and export photo crops"
lang: "en"
date: "2026-12-31"
permalink: "/en/livecrop/"
translation_key: "livecrop"
project_page: "/tools/livecrop/"
original_post: "/zh/2026/12/31/livecrop/"
---

LiveCrop tries different ways to frame a photo and shows up to three results. This example uses the stream photo on the page to show what to look for when comparing the results. You can then choose and export a version of your own photo. If a photo is slightly tilted or has a stray rock at the edge, you can see what it would look like after cropping or straightening.

## Compare the results for the stream photo

From the empty workspace, click **Try this photo** to load the sample. It shows water running between rocks in a green forest. Once the results appear, click each preview in turn. Look at where the water enters and leaves the frame, then check whether the rocks along the near bank are still in view.

If you want the rocks in the foreground to lead the eye into the stream, choose a version that keeps those rocks in the frame. **Recommended** marks the tool’s highest ranked result. Which parts need to stay depends on what you want the photo to show.

<div data-article-experience></div>

## Add your own photos and save a result

Click **Choose photos** or drop files into the workspace. You can add JPEG, PNG and still WebP images. If you already have photos in the workspace, use **Add photos** to bring in more. Each photo gets up to three results. A result may crop the edges, rotate the photo to straighten it, or change its perspective. Straightening and perspective changes shift pixels across the image, so check straight lines and objects you recognise as well as the edges of the frame. If the photo shows a railing, for example, compare its width and upright lines in each preview to see where it looks most natural. When there are few suitable ways to frame a photo, LiveCrop may show just one result.

Click the preview you want, then use **Save image** to export the selected result for the current photo. To export several photos, click each one in the **Photos** list and choose its preview before clicking **Download ZIP**. The ZIP contains one result for each processed photo and a `livecrop.json` file. That file lists the source and output filenames, the original dimensions, the four corners used on the original and the output dimensions. The ZIP leaves out the originals. Use the JSON file if you need to check which part of the original a finished image came from. If the ZIP exceeds 256 MiB, use **Save image** for individual photos or export a smaller batch.

## Which pixels LiveCrop uses

LiveCrop searches for possible compositions on a small copy of the photo, so it can compare options without going through all the original pixels for each one. The score is useful for narrowing down the choices, though fine detail at the edges may disappear in the small copy. Check the preview before saving. For export, LiveCrop reads the original image again. It maps four points on that image to the four corners of the output rectangle. The source points can form a slanted quadrilateral, so this step can correct perspective as well as crop. The result is drawn from the original pixels at dimensions calculated for the selected framing. This takes longer than making a small preview.

The search runs in a browser worker, a task that can work in the background. If a worker is unavailable, the page does the calculation itself. The image transform runs on WebGPU when available and uses the CPU otherwise. LiveCrop needs to load model files. If it cannot generate results, check your connection and try again. The photos stay on your device and are never uploaded. After a reload, add the photos again and make new selections. The WebMCP actions work with input supplied to them directly. They cannot read the photos selected in the workspace.

## Batch and image limits

A batch holds up to 64 photos. Each file can be at most 32 MiB and 50 megapixels, with a width and height of at most 16,384 px each. If a file is unsupported or exceeds a size limit, LiveCrop skips it and moves to the next file in the batch. When you add more files than the batch can hold, the extras are left unread. If you click **Stop**, LiveCrop finishes the current photo and stops. You can still use the results already on the page.

LiveCrop adjusts framing and leaves the colours alone. If every suggestion cuts out something you want to keep, use the original photo with a manual crop or straightening tool.
