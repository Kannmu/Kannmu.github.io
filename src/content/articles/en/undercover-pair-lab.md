---
title: "Build a deck you can reproduce in Undercover Pair Lab"
lang: "en"
date: "2026-12-31"
permalink: "/en/undercover-pair-lab/"
translation_key: "undercover-pair-lab"
project_page: "/games/undercover-pair-lab/"
original_post: "/zh/2026/12/31/undercover-pair-lab/"
---

Last week I was the one who had to prep words for a team outing. Twelve people around a table, a whiteboard with maybe eight pairs of words, and by round three everything was repeating. So I opened Undercover Pair Lab and asked it for something I could copy onto paper: a host reads from one sheet, nobody passes a phone around.

## Write the seed down

There are two entry points: **Build a deck** and **Play a round**. The first is for a host preparing material; the second is how players actually get their words.

In Build a deck, pick a topic, a difficulty and a number of rounds. Those three decide which pairs get filtered out of the word pool and how many are drawn. Then enter a seed like `table7` — the more it looks like a scribble you could jot on a slip of paper, the better. Hit generate and the page gives you the deck.

The seed alone will not bring the same deck back. The app filters the current pool first, then shuffles the eligible pairs with the seed, then takes the first however many rounds you asked for. Change the topic, adjust the difficulty, or move to a newer pool version, and the same `table7` lands on a different set. To reproduce a deck you have to record the topic, difficulty, rounds, seed and pool version together. I write those lines in the corner of the whiteboard; it holds up better than a screenshot.

![undercover-pair-lab in use](/img/articles/undercover-pair-lab/screenshot.webp)

## What the host sees, what players see

Once the deck exists, each pair shows only a summary line. Expand it and you get the host clues for that pair — how to steer the description, where the two words diverge. That is enough to decide whether to swap a pair out or prepare a nudge before play starts.

There are two ways to take the deck offline:

- **JSON** keeps the pairs and the filter settings together, which is the cleanest thing to archive or revisit.
- **CSV** gives you a row per pair, ready for a spreadsheet, printing or adding your own notes.

Both exports are for the host. They show both words and the clues, so don't let players pass that file around. When you actually deal words, go to **Play a round**: each player sees only the word dealt to them and describes it out loud without reading it.

## Why voting stays on the table

In Play a round the screen shows one player's word at a time and stops there. Talk, accusations and voting happen across the table, not inside the app. Somebody counts the votes and records who was eliminated for that round. The app does two small things and nothing more: it tracks who is out, and it hands the next word to the next person.

That restraint is deliberate. Who's the Undercover is a game of tone, hesitation and eye contact. Move the vote onto a screen and everyone stares at a countdown instead. The phone handles deal and record; the pacing stays human.

## Pool versions cut both ways

The word pool isn't baked into the page. It ships by version, and each version comes with a reproducibility note and a 12-round sample deck. On the upside, pairs can keep growing and be grouped by topic. The cost is that your seed only points at the same result under the same pool version. After a new release, an old `table7` may draw different pairs.

My habit: check the current version before the event and write it on that same sheet of paper. For anything important, export the deck to JSON instead of trusting a seed. And if a laptop isn't around, a printed CSV is plenty for the host.

## Where it stops

This tool builds decks and deals words. It doesn't count votes, decide a winner or track what anyone said, and it won't pace your game — if a table finds a pair too obscure, the host flips to the next one. Being able to rebuild a deck matters more than the generation itself: rerun a group with a different seed, or hand the same config to the next table, and the results line up so the discussion has a common ground.
