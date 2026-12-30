# Editing on the canvas

Every command for the elements of a screen, with its keys. They work while the
canvas or the element tree in the Project panel has the keyboard: click either
one first. While you type in a field or in the XML editor, the same keys do what
they always do there. All of these are also in **Edit** on the canvas toolbar,
which has buttons for Undo and Redo too.

| On a Mac | On Windows and Linux | Edit menu | What it does |
|---|---|---|---|
| ⌘Z | Ctrl+Z | **Undo** | Takes back the last change |
| ⌘⇧Z | Ctrl+Y or Ctrl+Shift+Z | **Redo** | Puts it back |
| ⌘X | Ctrl+X | **Cut** | Copies the selection, then deletes it |
| ⌘C | Ctrl+C | **Copy** | Copies the selection |
| ⌘V | Ctrl+V | **Paste** | Pastes what was copied |
| ⌘D | Ctrl+D | **Duplicate** | Puts a copy beside the selection, and selects the copy |
| ⌫ | Delete or Backspace | **Delete** | Deletes the selection |
| ⌘A | Ctrl+A | **Select all** | Selects every element that isn't inside another, except those hidden with the eye |

And without a menu entry:

| Input | What it does |
|---|---|
| Arrow | Moves the selection 1 pixel |
| Shift + arrow | Moves it 8 pixels |
| Alt + drag | Drags a copy, leaving the original |
| Esc | Clears the selection |

Each command is one step to undo. None of them edits while **Preview input** is
on.

## Undo

Undo and Redo step through the history of the screen or widget the canvas shows.
The XML editor shares that history, so a step may take back something you typed
there. Deleted elements come back selected.

## Copy and paste

You can paste on the same screen, on another screen, or in another project open
in another tab. The clipboard holds the elements' XML as text, with what is
inside them and their comments, so you can also paste it into any editor, and
paste XML from elsewhere onto the canvas.

- **Names.** A pasted element keeps its name if nothing in the project uses it.
  Otherwise it gets a new one, such as `label_2`.
- **Position.** On another screen, elements land exactly where they were. On the
  same screen, each paste lands 8 pixels further right and down than the last
  copy still there. A position that is bound or calculated stays as written.
- **Container.** They go into the container they were copied from if it is on the
  screen, otherwise straight into the screen's `<view>`, drawn on top.

**If the project lacks something they use**, such as a font, a subject or a
widget, the elements are pasted anyway and a message on the canvas names what is
missing. Each is an error in Problems until you add it or change the element, and
Undo takes the whole paste back. Only the elements are copied, never the files or
declarations they need.

**From the Edit menu**, your browser may ask before it lets the designer read the
clipboard. The keys never ask.

## When something is missing

The canvas keeps drawing a screen that names something the project does not have:

| Missing | Drawn as |
|---|---|
| A widget, or an image | A box of its size, labelled with its name |
| A font | The fallback font |
| A constant | 0 |
| A subject, a style or a screen to load | As if it were not written |

Only the picture is lenient. Each is still an error, and `generate` refuses until
it is fixed.
