---
title: "When one word makes an English sentence easier to follow"
lang: "en"
date: "2026-12-31"
permalink: "/en/reading-friction/"
translation_key: "reading-friction"
project_page: "/tools/reading-friction/"
original_post: "/zh/2026/12/31/reading-friction/"
---

A grammar checker going green does not mean the sentence reads smoothly. When I edit my own English drafts, the note I get the most from is not "this is wrong" but "a reader will stall here." The **Check English text** tool exists for that second kind of note. It does not grade correctness; it marks spots where the reader has to spend extra effort.

## Start with a sentence that has nothing wrong with it

Paste `He likes the book you wrote.` into the box. The tool highlights `book you wrote` and labels it an object relative clause with the connector left out.

The label sounds technical, so take it apart. `He likes the book.` is a complete sentence, and `you wrote` stands fine on its own too. Inside the whole sentence, though, `you wrote` only tells you which book. English lets you drop the `that` between them, so `book` runs straight into `you wrote`. The reader fills that gap from feel alone, switching from "he likes the book" to "the book you wrote."

Nothing is broken here; native speakers write this way all day. The flag means: the reader has to do one extra step of guessing. In a short sentence that step costs almost nothing, and you can ignore the highlight.

## The dropped word matters more in a long sentence

Now try `The map which the drivers reviewed was helpful.` The tool still reports an object relative clause, but this time the connector is already on the page.

The difference is the path the reader walks. You meet `The map`, then `which the drivers reviewed`, then finally `was helpful`, which is still talking about the map. Once a sentence gets long and stuff piles up in the middle, readers lose track of what `was helpful` attaches to, or they hook it onto `drivers` by mistake.

That is where the connector earns its keep. The moment `which` shows up, the reader knows: the next stretch describes the noun just before it, and when that stretch ends we go back to the main clause. Drop it, and the reader only catches up at `was helpful`, by which point the earlier words have already been filed wrong.

Put the `that` back and write `He likes the book that you wrote.` The meaning does not move an inch, but the reader skips one backtrack. In a short sentence, drop it or keep it, no one cares. In a long one, that single word lets the reader see early what the back half is describing.

## What to do once something is highlighted

A highlight is not an order to edit. I treat it as a question: will the reader misjudge the structure here, or just wait a few more words?

- **Just a few more words**: the sentence is short and the context is clear, so leave it. Rewriting a smooth rhythm to insert a word you can drop is a bad trade.
- **Risk of a misread**: another action sits inside the clause, or the noun is far from the clause, so the reader could hang the later verb on the wrong subject. Add `that` / `which`, or cut the sentence in two.
- **Too much drag**: break the relative clause apart. `The drivers reviewed the map. It was helpful.` is plainer, but nobody misreads it.

Adding the word is not the only fix, and splitting the sentence is often cleaner. The tool only hands you the friction point in the structure. Whether the rewrite preserved your claim, or made your voice sound stiffer, is yours to judge. It flags "a reader may slow down here," not "this is an error."

![reading-friction in use](/img/articles/reading-friction/screenshot.webp)

## Limits

The tool looks for a handful of fixed structural patterns, such as object relative clauses with the connector omitted. It cannot tell who your readers are. In a technical doc aimed at specialists, these clauses are everyday stuff; write for beginners and the same clause is worth splitting. It also cannot check whether a rewrite stays faithful to the original. All it does is ask you to pause and run through what a reader will do at that spot.

The next thing I want from it is to mark sentence length and how deep the clauses nest, so the cost of dropping one word can be read next to the complexity of the sentence itself.
