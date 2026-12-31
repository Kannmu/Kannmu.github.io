---
title: "When the total bill goes up and the share goes down"
lang: en
date: 2026-12-31
permalink: /en/calcflow/
translation_key: calcflow-article
original_post: /zh/2026/12/31/calcflow/
project_page: /tools/calcflow/
---

Eight friends order takeout. The set meal is 18 per person and delivery is a flat 24. Someone asks how much to transfer, and the group chat splits into mental arithmetic and calculator screenshots. Then two people drop out. Now the total needs one formula, the share needs another, and you have to figure out which numbers are supposed to move. A spreadsheet can do this, but the grid never tells you which cells are live formulas and which are hard-coded constants.

## Change one input, watch both answers move

Open CalcFlow and click **Split a bill**. The sheet comes up with five rows. Price and Delivery are constants, People is the head count, Total is `Price * People + Delivery`, and Each is `Total / People`. With People set to 8, Total reads 168 and Each reads 21.

Click **Try 12 people** in the bar above the rows. People switches to 12, the button flips to **Back to 8 people**, Total climbs to 240, and Each drops to 20. The drop comes from the structure of the two formulas: food scales with head count, delivery doesn't. More people spread the same 24 across more shares, so the delivery cost per person falls from 3 to 2.

![The Split a bill example at 8 and 12 people: People feeds both Total and Each, so one change raises the total to 240 while lowering the share to 20](/img/articles/calcflow/split-bill.svg)

Below each row there is a **Uses** label that lists which results the formula depends on and which rows depend on it. To build your own sheet, you don't have to remember names: open **Insert result** and pick a row from the list. CalcFlow rejects duplicate names and reserves constants and literals such as `pi`, `true` and `undefined`.

## The dependency graph decides the order

The data model is thin. Every calculation is just a name and one formula. As you type, CalcFlow scans the formula for names that match existing rows and builds a dependency graph, then refreshes rows in topological order. The vertical order of rows is layout only; move Each above Total and the numbers stay correct. Renaming a row rewrites references to it in other formulas, and deleting a row shows an undo notice.

Evaluation runs in two layers. The common operators — add, subtract, multiply, divide, power, remainder, square root, log, sine and cosine — go through the built-in parser, which also accepts `×`, `÷` and full-width parentheses. When a formula uses functions like `abs`, `round` or `max`, CalcFlow hands the expression to math.js. Any row can expand **Formula preview** to see its expression typeset by KaTeX, which makes misplaced parentheses easy to spot.

![Evaluation order across the dependency graph: inputs flow into Total, then into Each. Self-references and cycles are rejected and leave their results blank](/img/articles/calcflow/dependency-order.svg)

The structure also sets a hard boundary. Write `A = A + 1`, or let A refer to B while B refers to A, and the graph contains a cycle with no valid evaluation order. CalcFlow reports the loop and leaves both results blank. If a row a formula depends on has an error, the formula shows *Fix the formula in … first* instead of quietly computing a wrong number.

## Numbers, not units, and what the sheet can't know

The bill example only works because delivery is treated as fixed. If a restaurant charged per person for delivery, the same sheet would be wrong. You'd fold the pricing rule into the formula instead — for example, give delivery a per-person rate and rewrite Total as `(Price + Fee) * People`, or add a separate line for the variable charge.

Another thing to keep in mind: CalcFlow evaluates numbers, not units. Yuan, cents and percentages can be mixed in one expression and it will add them without complaint. Convert quantities first and use parentheses when two operations could be read either way. The built-in examples follow the same rule: **Savings growth** stores the rate as 0.0525 rather than 5.25%, and **Mix two waves** expresses the angle as `pi / 4`.

The workspace is saved in the current browser, with a status line confirming **Saved in this browser**, so it keeps working offline. To move it or back it up, **Download workspace** exports a JSON file and **Open workspace** reads it back. There is a 2 MB file limit and a cap of 200 calculations per workspace. Beyond Split a bill, the Examples menu holds Circle area, Savings growth and Mix two waves, and **Formula guide** at the bottom lists the everyday syntax with results.

CalcFlow is not trying to become a general spreadsheet: no ranges, no conditionals, no date functions, no unit conversion. There is one machine-facing hook, though — in a browser with WebMCP support, an agent can call `calcflow_evaluate_expression` to evaluate a standalone arithmetic expression, without reading or editing your workspace. If I keep working on it, unit annotations and clearer dependency highlighting are the two places I'd start; today both rely on whoever writes the sheet.

Source is on [GitHub at Kannmu/CalcFlow](https://github.com/Kannmu/CalcFlow).
