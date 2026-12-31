---
title: "rmb-trip-fx"
lang: "en"
date: "2026-12-31"
permalink: "/en/rmb-trip-fx/"
translation_key: "rmb-trip-fx"
project_page: "/tools/rmb-trip-fx/"
original_post: "/zh/2026/12/31/rmb-trip-fx/"
---

The bill at a small Kyoto lunch counter comes to 1,200 yen. I need to log it in yuan, so I open the converter, pick Japan, keep the direction on "local amount," and type 1200. The answer is 49.19 CNY. That number comes from the European Central Bank reference rates published on December 29, 2026: one euro buys 7.1143 CNY and 173.57 JPY. Neither currency is priced directly against the other, so the page goes through the euro: 7.1143 ÷ 173.57 puts one yen at about 0.04098 yuan, times 1,200.

You will not pay exactly 49.19. Alipay and card issuers quote their own live rate and add a fee or spread on top; an airport cash counter takes more. The point of this page is not to predict the charge on your statement. It is to give a consistent, reproducible reference number for planning a trip, comparing prices, or filing expenses.

## Two directions, easy to mix up

The page converts either way, and picking the wrong direction throws the answer off by orders of magnitude.

- **Local amount to CNY:** use this when you see a foreign price tag. A 5,000-yen train ticket: type 5000 and read the yuan figure. A 200-euro hotel night in the eurozone: pick the euro area and enter 200.
- **CNY budget to local amount:** use this when you only know what you plan to spend. Say you want to turn 3,000 yuan into yen; switch direction and the page tells you how many yen that buys.

The two directions are reciprocals. One divides CNY per euro by the destination's units per euro; the other inverts it. The euro sits in the middle because the ECB publishes a daily set of euro reference rates on working days, yuan included, which gives a cross-rate that does not depend on any particular merchant or bank.

## Rates drift, so watch the range

A single-day rate answers "what is it today." A trip booked weeks ahead needs a different question: how much could the same purchase have varied recently?

Run that 1,200-yen lunch through every published observation in the 30 calendar days ending December 29, inclusive, and the result spans 49.19 to 50.03 CNY when rounded to cents. Under one yuan of spread, but that is roughly 1% on a single meal; scale it to a 20,000-yuan trip and you are looking at a couple hundred yuan of drift. The page also offers a 90-day window for a longer view.

Two details are worth spelling out so the range is not misread:

1. **Days without a publication are not filled in.** The ECB does not publish reference rates on weekends, so the range only counts days that actually have an observation. No carrying Friday's rate over Saturday and Sunday, no interpolation.
2. **The range looks backward, not forward.** It tells you what the same figure would have converted to over past days. It makes no promise about tomorrow. If you want to lock in a rate, that is between you and your bank or money changer.

## Where the number stops being useful

Three jobs suit it well: sketching a whole trip budget before departure, gut-checking whether a price abroad is reasonable, and folding foreign receipts back into yuan after you get home. It is the wrong tool for auditing what your card actually charged — that lives on the statement, along with the settlement rate and any conversion fee.

For a rough mental anchor, the single-day rate is enough. If you are comparing several options, say booking a hotel for next spring, jot down the daily output and look at how wide the range runs, then decide whether to convert some cash early to hedge the swing.

![rmb-trip-fx running in the browser](/img/articles/rmb-trip-fx/screenshot.webp)
