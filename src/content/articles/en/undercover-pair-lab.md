---
title: "Undercover Pair Lab: building decks and dealing words"
lang: "en"
date: "2026-12-31"
permalink: "/en/undercover-pair-lab/"
translation_key: "undercover-pair-lab"
project_page: "/games/undercover-pair-lab/"
original_post: "/zh/2026/12/31/undercover-pair-lab/"
---

A round of Who’s the Undercover uses a pair of related words. Most players get one word, and the undercovers get the other. Players see their word without being told which role they have. In Undercover Pair Lab, a host can use **Build a deck** to prepare words for several rounds and take the list offline. A group can also choose **Play a round** to deal words on a shared phone. Here’s how to make a deck you can reproduce, then use the phone to deal words and record who was voted out.

## Build the same deck again with the same settings

Click **Build a deck** at the top of the page. Set **Topic** to **All topics**, **Difficulty** to **Mixed**, and **Rounds** to 12. Enter `table7` under **Seed (optional)** and click **Build deck**. Below the round count, the page shows how many rounds the current filters can supply. If a narrower selection gives you fewer rounds than you need, lower the count or change a filter. If you leave the seed blank, the page fills in a random one when you build the deck.

The builder filters the current word pool by topic and difficulty, then uses the seed to shuffle the available pairs. It finds as many pairs as possible that share no words, spreads out topics and difficulty levels where it can, and takes the number of rounds you requested. To build the same deck again, save the topic, difficulty, round count, seed, and word pool version. The English and Chinese pages produce the same pair order when those settings and the version match. With different filters or a new pool version, `table7` can give you different pairs.

The screenshot shows the Chinese **Play a round** setup. **Build a deck** is the tab immediately to its right. The round count and seed fields appear in that tab.

![The mode tabs and Play a round settings in the Chinese interface](/img/articles/undercover-pair-lab/screenshot.webp)

<div data-article-experience></div>

## Read the clues and download the deck

The list shows both words in each pair and their difficulty. Open a row to see clues that fit both words and clues that tell them apart. A host can look through the deck ahead of time, skip a pair the group is unlikely to know, or prepare a hint.

* Click **Download JSON** to save the pairs in order along with the seed, filters, word pool version, and host clues in both languages. Keep this file if you want to look up the exact words later.
* Click **Download CSV** for a bilingual word list with one row per round. Open it in a spreadsheet to print it or add notes. The CSV contains the words and their categories and difficulty levels. Use the JSON or open a pair on the page to read the clues.

Both files show the two words for each round, so leave them with the host. Use one language throughout a round. To see what the file looks like before making your own, download the 12-round **Starter deck (JSON)**. The `pool_version` field tells you which word pool a JSON deck used.

## Deal words on one phone and record who is out

Open **Play a round**. Set **Players**, **Undercovers**, **Topic**, and **Difficulty**, then click **Deal words**. This mode draws a fresh set of pairs regardless of the seed you entered for the downloadable deck. Pass the phone to the player named on the screen. Each player taps **Show my word**, reads it in private, then taps **Hide and pass**. The last player taps **Hide and start clues**.

Start with the player named on the screen. Each person gives a clue about their own word without saying it aloud. Discuss, vote, and count the votes as a group. Vote again if there’s a tie. On the screen, select the player who got the most votes and click **Record vote**. The page records who is out and shows their role. If the round is still going, the remaining players can give another clue or discuss before voting again.

The civilians win once all the undercovers are out. The undercovers win when there are at least as many of them left as civilians. The result shows both words and who was undercover. Click **Next round** to continue. When the set runs out, click **Deal a fresh deck**.
