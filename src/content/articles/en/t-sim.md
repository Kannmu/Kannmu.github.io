---
title: "T-Sim market replay: Trade size, shares available to sell and settlement"
lang: "en"
date: "2026-12-31"
permalink: "/en/t-sim/"
translation_key: "t-sim"
project_page: "/games/t-sim/"
original_post: "/zh/2026/12/31/t-sim/"
---

T-Sim gives you a base position, a number of shares you already hold at the start, and replays a past trading day. This article walks through selling first and buying back later. It covers how to check what actually traded and why a lower buyback price still leaves the share count and fees to check.

## Start a replay and check how many shares you hold

On the home screen, choose **Endless practice** to open a random past trading day. It is the first of the three modes on the Chinese home screen shown below. The mode picks a day that matches your current filters. If there are no matches, try fewer filters. Once you open a round, click **Pause** if the replay is running.

![T-Sim’s Chinese home screen, with Endless practice first in the list](/img/articles/t-sim/screenshot.webp)

**Current position** shows how many shares you hold in total. **Available to sell** shows how many of those shares you can sell during this session. Use a stock that follows T+1 for this example. A purchase increases **Current position**, but the shares you bought are locked until the next trading day. The screen lists them under **Bought today (locked)**. You can therefore be back at 1,000 shares and still have fewer than 1,000 available to sell.

## Sell, then use Step to move the replay along

In **Order**, choose a size and read the share count on its button. For a base position of 1,000 shares and a lot size of 100, **¼ of base** rounds down to a multiple of the lot size and shows 200 shares. Check that you have enough shares under **Available to sell**, then click **Sell**. When the sale goes through, check the price and share count under **Trades**. The simulator uses the current point in the replay to fill orders. A sale may be rejected if, for example, the price is locked at the daily lower limit.

With the replay paused, click **Step** to move it forward once. Click again to see the next price. When you reach a price at which you want to buy back, check **Trades** for the number you sold. Choose a size and click **Buy**. With **¼ of base** still selected, you will buy 200 shares in this example, provided you can cover the purchase and fees and the order goes through. **½ of base** means half of the starting position, which is 500 shares here. When you change the preset, check the displayed share count and then the number in **Trades**.

## Check the base position, fees and trading return

Before clicking **Close and review**, compare **Current position** with what you started with. Suppose you opened with 1,000 shares, sold 200 and bought back only 100 after the price dropped. You finish with 900 shares, so **Base position restored** reads **No**. This example illustrates the share count. You sold high and bought low on the 100 shares you bought back, and the other 100 stayed sold. To try a mismatch using the presets above, sell 200 and buy 300 with **⅓ of base**, when cash and trading conditions allow. You finish with 1,100 shares, so the review also reads **No**.

In the review, **Total fees** shows what the trades cost. **Today's trading return** shows the result after fees. It uses your cash and the value of your shares at the close, then subtracts the gain or loss you would have had if you had kept the original base position throughout. If you left some shares sold, the closing price also affects the trading return. Compare it with **Before fees** to see how much difference the fees made.

If you sell 200 shares and buy back all 200, **Current position** returns to 1,000 and **Base position restored** reads **Yes**. The 200 shares bought back are still locked in this T+1 example. To see how this affects the next trade, try a couple of rounds of selling and buying back during the same session before you close it. Check **Available to sell** after each buyback. If you sell and buy back 200 each time, you have 800 available after the first round and 600 after the second, while still holding 1,000 in total.

The replay lets you practise buying and selling against a single starting position. You can sell sooner or buy back more shares, and the chart will still follow that day’s historical prices. The exercise leaves out managing a portfolio, spreading your holdings across investments and estimating how your orders would move real market prices.
