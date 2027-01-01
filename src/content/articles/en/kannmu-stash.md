---
title: "Kannmu Stash: Edit a screenshot and keep the original"
lang: "en"
date: "2026-12-31"
permalink: "/en/kannmu-stash/"
translation_key: "kannmu-stash"
project_page: "/tools/kannmu-stash/"
original_post: "/zh/2026/12/31/kannmu-stash/"
---

Before sending a screenshot, you might need to trim an edge and cover a username. You may still need the full image to check something later. Kannmu Stash keeps the original screenshot and its edits in one item. This example uses a screenshot with a sidebar on the right to show how to crop and download it, then how to move the original and the edits to another browser.

## Crop the sidebar and check the downloaded image

Drop a screenshot file onto an empty part of the workspace, or use **Add files** in the toolbar at the top to pick it from your device. Open the new item, choose **Crop** in the image toolbar, and drag the right edge of the crop box left until the sidebar is outside it. Switch back to **Select** to see the cropped image. You can use **Arrow** to mark something you want to point out. If there is still something you want to cover, draw over that area with **Mosaic** or **Blur**. If the text is still readable, crop that area out as well before sending the image.

After you make a change, **Current** and **Original** appear in the detail view. **Original** shows the full image you imported. **Current** shows the changes you made. Switching views leaves the edits in place. To step back through edits, use **Undo**. The last saved edit stays with the item after you close the page, while the undo history lasts only as long as that detail view stays open.

Before sending the screenshot, switch to **Current** and click **Download**. Open the downloaded file in your image viewer and check that the sidebar is gone and the covered text is unreadable. Send that image file on its own. A ZIP backup still contains the full original, and the crop and masking apply only to the edited image.

The screenshot below shows the search box and import controls in an empty workspace. The up arrow just to the right of **Paste** is **Add files**.

![An empty Kannmu Stash workspace in Chinese, with the search box and paste and import controls at the top](/img/articles/kannmu-stash/screenshot.webp)

## Find originals and edited content

Drop the same screenshot file or paste the exact same text again and Stash takes you to the existing item. It uses SHA-256 to make a fingerprint of the original bytes and spot duplicates. Even if the same screenshot has different filenames in several chat windows, it takes up one entry as long as the files contain the same bytes. Each time you click **New text**, the blank item gets its own ID so you can keep separate notes.

Use **Search** at the top to find original or edited text, table cells, filenames and notes. The list shows 36 items at a time. Click **Show more** to see the next batch without loading every thumbnail at once.

Images and files are stored as bytes in IndexedDB, the browser’s local database for the site. The limit is 4 MiB for one text item, 64 MiB for one file and 256 MiB for one ZIP backup. The image editor takes files up to 32 MiB, with a longest side of up to 8192 pixels and up to 24 megapixels in total. The limit for editing SVG images is 2 MiB. An image that exceeds the editor’s limits or that the browser cannot decode can still be saved as a regular file if it is within the file size limit.

## Move items to another browser with a ZIP backup

The English and Chinese pages are on the same origin and use the same database in a browser profile. When you switch browsers or profiles, the old items do not appear automatically. Clearing site data removes them, and closing a private window can also discard them. The app stores file bytes in an ArrayBuffer so it can use IndexedDB in browsers that cannot store Blob file objects directly. For anything you need to keep, export a copy.

In the original browser, open **Storage** and click **Back up ZIP**. The backup includes the originals and the edits. In the new browser, open **Storage**, click **Restore ZIP**, and choose the file you just downloaded. There are two ways to restore it:

* **Merge backup** keeps the items already in this browser and skips duplicates. Use it to combine items from two stashes.
* **Replace stash** clears all items in this browser, including favorites, and then loads the backup. The page asks you to confirm. If there is anything you want to keep from the current stash, back it up separately first.

Stash checks the entire ZIP before writing it in a single IndexedDB transaction. If the write fails, it will not leave a partial import behind.

## Add and clear items in the browser

On HTTPS or `localhost`, browsers can allow direct clipboard reads and offline installation. If the **Paste** button cannot read the clipboard, click a blank part of the workspace and press Ctrl+V or ⌘V. You can also drop files or choose them from your device with **Add files**.

Stash stores items unencrypted in this browser. Anyone who can access that browser data may be able to read it, so do not use Stash as a password manager. If you temporarily save a screenshot with an ID number or a private chat, you can delete the item from the list when you finish. If you delete one by mistake, you have five seconds to click **Undo**. The 7 and 30 day cleanup options in **Storage** use when you last used each item and skip favorites. To remove an item you have just used, delete it directly from the list.
