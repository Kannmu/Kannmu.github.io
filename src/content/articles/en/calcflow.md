---
title: "CalcFlow: Split a bill with named formulas"
lang: en
date: 2026-12-31
permalink: /en/calcflow/
translation_key: calcflow-article
original_post: /zh/2026/12/31/calcflow/
project_page: /tools/calcflow/
---

This article uses CalcFlow's **Split a bill** example to work out the cost of a takeout order. A meal costs 18 yuan per person, and everyone shares a flat delivery fee of 24 yuan. Both the total and the share depend on the number of people. Give that input a name in CalcFlow, and both formulas can refer to it. You can change the number in one place to update both answers.

## Change the head count from 8 to 12

Open CalcFlow and click **Split a bill** above the empty calculation area. The example fills in five rows. `Price` is 18, `People` is 8, and `Delivery` is 24. The formula for `Total` is `Price * People + Delivery`, which gives 168 yuan. `Each` uses `Total / People` to divide the bill by the head count and shows 21 yuan per person.

Click **Try 12 people** in the example bar. `People` changes to 12, and the button changes to **Back to 8 people**. `Total` now shows 240 and `Each` shows 20. The meal still costs 18 yuan per person. The original 8 people paid 3 yuan each for delivery; with 12 people, they pay 2 yuan each. That is why the total goes up while the share goes down by 1 yuan.

![Bill split diagram: 8 people pay 168 in total and 21 each; 12 people pay 240 in total and 20 each](/img/articles/calcflow/split-bill.svg)

Follow the two orange arrows from `People` in the diagram. One goes to `Total`, because the number of people determines how many meals to buy. The other goes to `Each`, because the total has to be divided by that same number. If two of the original eight cancel, change the **Formula** in `People` directly to `6`. The total is then 132 yuan and the share is 22 yuan.

<div data-article-experience></div>

## Use a result in another formula

Each calculation has a name and a formula. The **Uses** list below `Each` shows which results it refers to. Click `Total` there to go to that row. When writing your own formula, open **Use a result** and choose an existing name to insert it. Each calculation needs a unique name, and names such as `pi`, `true`, and `undefined` are reserved.

CalcFlow finds the references in your formulas and uses them to build a dependency graph. It evaluates each row after the rows it uses. Open the actions menu for `Each` and click **Move up** to put it before `Total`. The rows change places on screen, and CalcFlow still works out `Total` first. Renaming a row updates references to it in other formulas. If you delete a row by accident, click **Undo** in the notice at the bottom.

The built-in parser handles common operations such as addition, subtraction, multiplication, division, powers, remainders, square roots, logarithms, sine, and cosine. You can also type `×`, `÷`, or full-width parentheses. Functions such as `abs`, `round`, and `max` use math.js. Once a result appears, open **Formula preview** to see the expression typeset by KaTeX and check which terms are grouped by parentheses.

![Evaluation order diagram: the inputs are evaluated before Total and Each; the lower panel shows two kinds of circular references](/img/articles/calcflow/dependency-order.svg)

The lower half of the diagram shows two ways a formula can get stuck. If you enter `A + 1` as the formula for `A` (shown as `A = A + 1`), the calculation needs its own result before it can start. Two rows can also form a loop: set `A` to `B + 1` and `B` to `A + 1`. Each row needs the other to go first, so CalcFlow reports the loop and leaves the results blank. A formula can also be blocked by an error in a row it uses. If `Total` has an error, `Each` shows **Fix the formula in Total first.** Correct `Total`, then check the result in `Each`.

## Write formulas that match the charges

In this example, `Delivery` is a flat fee for the whole order. If the restaurant charges for delivery per person, add a row named `Fee` for the per-person amount and change `Total` to `(Price + Fee) * People`. You can also calculate the variable delivery charge in a separate row and add that result to the total.

CalcFlow works with the numbers you enter, so it will add yuan and fen without warning. Convert amounts to the same unit first and use parentheses to make the order clear. For example, **Savings growth** uses `0.0525` for a rate of 5.25%, and **Mix two waves** uses `pi / 4` for an angle in radians. You can also find **Circle area** under **Examples**. To look up common operations and their results, open **Formula guide** at the top of the page. CalcFlow has no spreadsheet range references, conditionals, date functions, or unit conversions.

## Save and open a workspace

When the status line reads **Saved in this browser**, the workspace has been stored in the current browser. You can keep calculating on the open page after disconnecting. A feature that has yet to load, or reopening the page, may still need a connection.

To back up your work or move it to another device, open the **Workspace** menu and choose **Download workspace** to save a JSON file. In another browser, choose **Open workspace** from the same menu and select the file. If there are already calculations in that workspace, CalcFlow asks for confirmation before replacing them. The file limit is 2 MB, and a workspace can hold up to 200 calculations.

In a browser with WebMCP support, an agent can call `calcflow_evaluate_expression` to evaluate a standalone arithmetic expression. The interface has no access to read or edit your workspace. The source code is at [GitHub at Kannmu/CalcFlow](https://github.com/Kannmu/CalcFlow).
