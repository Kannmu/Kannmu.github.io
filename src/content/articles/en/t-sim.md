---
title: "Why a profitable trade can still leave T-Sim’s base position unrestored"
lang: "en"
date: "2026-12-31"
permalink: "/en/t-sim/"
translation_key: "t-sim"
project_page: "/games/t-sim/"
original_post: "/zh/2026/12/31/t-sim/"
---

You close a round with a profit, and the review says **Base position restored: No**. The first time that happened to me I assumed the arithmetic was broken. Then I counted the fills again — I had sold 200 shares and bought back 100. The simulator was right; I hadn’t been. T-Sim exists to put that kind of overlooked bookkeeping in front of you, in a replay you can pause.

## What the screen actually tracks

T-Sim hands you a starting stock position and replays a historical trading day. Two numbers sit at the top: **Current position** and **Available to sell**. The first is how much stock you hold, the second is how much of it you can sell today. Under the T+1 rule, shares purchased today don’t count toward **available to sell**, so buying back doesn’t unlock anything for the same session.

Those two numbers are shown separately because the default mental model is “I hold 1,000 shares, so I can sell 1,000 shares.” After a buyback the position may indeed be back at 1,000, but the portion bought today is locked. Showing the rule as two columns beats expecting people to subtract it from memory.

## One round, step by step

Open **Endless practice** and the first thing worth doing is pausing the replay, so the pace is yours. Sell an amount within **Available to sell** — say 200 shares — and read the confirmed fill quantity rather than the order you typed. An order-size preset is a way to enter a trade quickly; it is not a measurement of what closed.

![t-sim running](/img/articles/t-sim/screenshot.webp)

Advance with **Step** so the price moves one tick at a time and stop wherever you want to look closer. On the buyback, again trust the fill, not the percentage you entered. This is the common slip: picking a 50% buy preset and treating it as “rebuy what I just sold,” when the filled quantity doesn’t line up with the 200 you sold.

## Three numbers, read separately

Before you hit **Close and review**, compare **Current position** with your starting position yourself. The review then tells you whether the base position was restored and what the trades cost in fees; the return after fees is a third, separate figure.

A concrete case: open with 1,000 shares, sell 200, then if the price drops buy back only 100. There was a spread between the sale and the purchase, so the trade made money — but you finish at 900 shares and **Base position restored** reads No. Buy back the full 200 and you’re at 1,000, restored; the shares bought that day still can’t be sold that day, and the review doesn’t flag it, but the consequence shows up as a smaller pool you can sell from in the next round.

Each figure answers a different question. The spread says whether the round paid off, fees say what it cost, and base-position restoration says whether you can run the same session again with the same ammunition. Watching only the first can make a slightly profitable round that shrank your base look like a success.

## What it trains, and what it deliberately leaves out

T-Sim prioritises getting the mechanics right over simulating a whole account. It replays historical prices on a single base position, so there’s no portfolio management, no diversification, and no market-impact assumption. The price path is fixed; the only levers you own are where you pause, how much you sell, and how much you buy back.

That boundary keeps the focus tight: separate filled quantity from planned order size, separate total position from what’s actually available today, and separate “the trade earned a spread” from “the base position came back.” Get those straight and the real market will show you fewer surprises than it might have.

If a single sell-then-buy round feels too simple, run several in a row in Endless practice and watch how the shares locked by same-day purchases shrink your sellable pool later. The settlement figures will tell you; no guessing required.
