---
title: "Find three free sockets in the same charging box"
lang: "en"
date: "2026-12-31"
permalink: "/en/seu-charging/"
translation_key: "seu-charging"
project_page: "/tools/seu-charging/"
original_post: "/zh/2026/12/31/seu-charging/"
---

Three friends, three e-bikes, one plan: ride to a shed and charge together. The campus has plenty of sheds and plenty of apparently free sockets, but the binding constraint is narrower than the total count. All three bikes have to hang off the same charging box. A shed with four free sockets scattered across several boxes is useless if no single box has three.

That is exactly what this tool filters on. Pick your campus, then set **Free sockets needed in one box**. Entering 3 does not mean "this shed has at least three free sockets." It means "some box here has three free sockets in it right now."

## A pass through the sample data

The page ships with two sample sheds you can try directly. Shed A has two free sockets in box 1 and two in box 2. Shed B has three in box 3 and none at all in box 4. Set the number to 3, and only Shed B survives; the recommended box is 3.

Shed A actually has four free sockets, more than B, yet it gets dropped: its two boxes hold two each, and no single box can take all three riders. The result feels slightly counterintuitive at first, which is the point — it matches the constraint you hit at the shed, not the one you would guess from a summary count. With four riders and the filter set to 4, the gap only widens.

## At the shed, you look for socket numbers

The list hands you a box number, not a specific slot. Open the recommended box and the page lists the numbers of the sockets that are free, so you know which one to walk to. Only sockets explicitly reported as free are counted here. Faulty sockets and sockets in an unknown state are left out — they shouldn't make a box look roomier than it is.

Worth calling out because a box number only narrows things down. Several sockets hang off one box, and on site you are looking for the number itself. Riding over on "box 3 has room" alone can end with a free slot that isn't where you assumed.

## Reports age out, and nobody holds a slot for you

The free sockets come from the last reported state of each socket. Once a report is six minutes old, the page marks it **Older report**. Even a fresher report doesn't promise the socket is still open by the time you arrive; someone on the road may plug in first. Check the report time before leaving, and treat what you see on arrival as the truth.

One more thing to be clear about: this is a report of socket states, not a reservation and not a way to start a charge. Its job is to answer three questions before you leave the dorm — which shed, which box, which socket number. The rest is up to your legs and a bit of luck.

## Where it stands

The current version lets you pick a campus, filter by free sockets in one box, open a box to see its free socket numbers, and flags stale reports. It solves filtering, not reservation or live refresh. If your campus data source or its update cadence changes, the report time shown on the page tells you whether the result is worth trusting — which is why I keep it in plain sight.
