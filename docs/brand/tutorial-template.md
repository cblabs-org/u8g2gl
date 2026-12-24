# The tutorial page template

How a tutorial is laid out, for two places:

- **On GitHub, now.** Plain Markdown, so only the structure and the words apply.
- **At `u8g2gl.com/docs/`, later** ([`hosting_design.md`](../hosting_design.md)
  §5.1). The same files, with the page design below. [`mock-up.html`](mock-up.html)
  shows it.

This adds to [Writing the tutorials](../tutorials/README.md), which ties each step
to a tested scenario. Its rules on markers, images and anchors come first. The
four existing tutorials already follow most of this; the differences are listed
at the end.

## The Markdown

````markdown
# Tutorial 2: a departures board

**Tutorial 2 of 4** · About 45 minutes · 11 steps

One paragraph: what you build, on which display, and the ideas you meet.
(Tutorial 1 also says: "U8G2GL draws with [U8g2](https://github.com/olikraus/u8g2),
the display library by [Oli Kraus](https://github.com/olikraus).")

![The finished board: what it shows, in words](img/departures/11-generate.png)

**What you need:** …

## Start the project

**Start in your browser.** [Open a new project in the designer](https://design.u8g2gl.com/…).
Nothing to install. Nothing is kept unless you download it.

**Use it locally.** In a folder where you keep projects:

```bash
u8g2gl init departures
u8g2gl design departures
```

<!-- step: departures/choose-display -->
## 1. Choose the display

![What the picture shows](img/departures/01-choose-display.png)

**What:** one sentence: the result of this step.

**How:**

1. One action per line. **Bold** for what you click, `code` for what you type.

**Why:** the idea behind it, in a short paragraph.

**Gotchas:** only real ones, each starting with what the reader sees.

## What you learned

## Next

**Tutorial 3: a settings menu.** One sentence, its finished screen, and the link.
````

### The start section

It is self-contained (Q20), so the browser route can be added without touching the
steps that follow.

| Tutorial | Browser route | Local route |
|---|---|---|
| 1 to 3 | **First**, once the demo exists (H9b) | Second, and complete by itself |
| 4 | None. Say why: "This one needs the designer on your own machine, because you write C++ in your own editor" | The only one |

Until the demo exists, leave the browser route out. Don't write "coming soon".
After the start, both routes meet at step 1 and the text is the same. If a step
differs, say so in one line: "In your browser, use **Download**."

### Steps

- A step is one visible change: 5 to 15 steps, each with a result the reader can
  check against the picture.
- The heading is an instruction: "Declare a subject", not "Subjects".
- **What** and **How** are always there. **Why** nearly always is. **Gotchas**
  only where there are some. Someone in a hurry can read What and How and skip
  the rest.
- Introduce at most one new idea per step, in **bold** the first time.

### Code and XML

- Fence every sample with its language: `xml`, `cpp`, `bash` or `ini`. Commands
  have no `$` prompt, and output goes in a separate block.
- Name the file: in the sentence before the block, and as the first line's
  comment when the block is a whole file.
- Show the part that matters, with `…` where something is left out. A sample
  marked as complete must work when pasted.
- Keep lines under 80 characters, so that they fit a phone with little scrolling.

### Screenshots

- They come from the scenario run, never by hand.
- Crop to what changed. Show the whole window only when the reader needs to find
  their place.
- The alt text says what the reader should see: "bind_text set to greeting", not
  "Properties panel".
- Never the only source of a value to type: the text says it too.
- No clipped letters (guidelines §7). The finished screen is the example people
  copy, so give every label room for its font.

## The page design

**Wide screens (64rem and up):** two columns. A 14rem step list on the left stays
in view; the text, at most 42rem wide, is beside it.

**Phones and tablets:** one column. The step list is hidden, because each step
says where it is ("Step 4 of 9").

From the top:

1. **Site header**, as on the landing page, with Tutorials current.
2. **Title**, without "Tutorial 2:", which moves to the line above the step list.
3. **Lead** and a muted line of facts: time, steps, what you need.
4. **The finished screen**, in the bezel, from the real frame.
5. **Start:** two cards side by side, "Start in your browser" (primary button)
   and "Use it locally" (a command with Copy). Tutorial 4 has one card.
6. **Steps.** A hairline, "Step 4 of 9" in small muted mono, the heading, What as
   plain text, How as a numbered list, the picture, then Why and Gotcha as notes.
7. **Next:** the next tutorial's finished screen, title and one line.
8. **Site footer.**

### Progress

- **Through the tutorial:** the step list marks the step you're reading, in bold
  with an amber edge and `aria-current="step"`. Following the scroll needs a few
  lines of JavaScript. Without it, the list is still a working contents list.
- **Through the series:** four small squares, like pixels, beside "Tutorial 1 of
  4". The current one is lit and earlier ones are filled. They mean position, not
  achievement, and the words say the same for anyone who can't see them.
- **Don't record what someone has finished.** The site stores nothing about its
  readers beyond their analytics choice, and remembering progress would need a
  change to the privacy notice.

## What would change in the existing tutorials

For a later work order; nothing here is urgent:

1. Add the "Tutorial n of 4 · time · steps" line under the title. The time is now
   further down.
2. Show the next tutorial's finished screen under "Next".
3. Tutorial 1 starts its project in step 1, where 2 to 4 have a "Start the
   project" section. H9b needs a place for the browser route there too, and
   `smoke/init` is anchored to that step.
4. Write "U8g2" in running text, and credit Oli Kraus in tutorial 1.
5. **Clipped letters.** The finished screens of all four lose the bottom row of
   *g*, *p*, *y* or the comma. Tutorial 1's label is 8 high for a 10-pixel font.
   Its gotcha advises 10, which still loses a row because the runtime draws text
   1 pixel low. In tutorial 3 the *g* of "Brightness" runs into its button's
   border. Fix the runtime, then the layouts and that gotcha, and capture the
   pictures again.
