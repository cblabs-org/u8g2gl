# Editing on the canvas

Every command for the elements of a screen, with its keys, how to
[select inside a group](#order-and-groups) or [lock an element](#locking), and how to
[zoom, pan](#zooming-and-panning), show [grids, rulers and outlines](#grids-rulers-and-outlines) and
[save a picture](#saving-a-picture). The [menus](#the-menus-from-the-keyboard) have keys
as well.
The commands work while the
canvas or the element tree in the Project panel has the keyboard: click either
one first. While you type in a field or in the XML editor, the same keys do what
they always do there. All of these are also in **Edit** and **Arrange** at the top
of the window. For the ones you use most, right-click an element on the canvas.

| On a Mac | On Windows and Linux | Menu entry | What it does |
|---|---|---|---|
| ⌘Z | Ctrl+Z | **Undo** | Takes back the last change |
| ⌘⇧Z | Ctrl+Y or Ctrl+Shift+Z | **Redo** | Puts it back |
| ⌘X | Ctrl+X | **Cut** | Copies the selection, then deletes it |
| ⌘C | Ctrl+C | **Copy** | Copies the selection |
| ⌘V | Ctrl+V | **Paste** | Pastes what was copied |
| ⌘D | Ctrl+D | **Duplicate** | Puts a copy beside the selection, and selects the copy |
| ⌫ | Delete or Backspace | **Delete** | Deletes the selection |
| `]` | `]` | **Bring forward** | Moves the selection in front of the next element |
| `[` | `[` | **Send backward** | Moves it behind the one before |
| Shift + `]` | Shift + `]` | **Bring to front** | Moves it in front of everything in its container |
| Shift + `[` | Shift + `[` | **Send to back** | Moves it behind everything in its container |
| ⌘G | Ctrl+G | **Group** | Puts the selection in a new container |
| ⌘⇧G | Ctrl+Shift+G | **Ungroup** | Takes the container away and leaves its contents where they are |
| | | **Lock**, **Unlock** | Keeps the canvas from changing the selection, or stops |
| ⌘A | Ctrl+A | **Select all** | Selects every element that isn't inside another, except those hidden with the eye or locked |

And without a menu entry:

| Input | What it does |
|---|---|
| Arrow | Moves the selection 1 pixel |
| Shift + arrow | Moves it 8 pixels |
| Alt + drag | Drags a copy, leaving the original |
| Shift + drag a handle | Resizes, keeping the proportions |
| Alt + drag a handle | Resizes from the middle |
| Esc | Clears the selection, or lets go of a polygon's corner |

Each command is one step to undo. None of them edits while **Preview input** is
on.

On some Linux desktops, Alt + drag moves the window instead. You can usually change
that key in the desktop's settings.

## Aligning

The align buttons on the canvas toolbar line several selected elements up with
each other. With three or more you can also space them evenly.

With **one** element selected, they line it up with the container it is in, or with
the display if it isn't in one. Each button's tooltip says which.

An element placed by `hcenter` or `vcenter`, bound to a subject or calculated
doesn't move on that axis, and the toolbar says why.

## Resizing from the middle

Hold Alt while you drag a handle, and the opposite edge moves too. You can press or
let go of Alt during the drag. Add Shift to keep the proportions.

This is also how to resize an element centred by `hcenter` or `vcenter` on the
canvas.

## Drawing a polygon

Drag **Polygon** from the **Add** panel, and change its starting shape by its corners:

- **Move a corner**: drag its round handle, or click it and press an arrow key.
- **Add a corner**: drag the small hollow handle on an edge.
- **Remove a corner**: click it, then press ⌫ (Delete on Windows and Linux). A shape
  keeps at least three.
- **Resize the whole shape**: drag a square handle on its box. Alt and Shift work as
  for any other element.

While a corner is chosen it is drawn larger and white, and Delete acts on it alone.
Press Esc to let it go; Delete then deletes the shape.

An edge that looks too short for a handle has one when you zoom in. The property panel
lists the corners too, where you can type, add, remove and reorder them.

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

**From a menu**, your browser may ask before it lets the designer read the
clipboard. The keys never ask.

## Order and groups

Elements later in the XML are drawn in front. You can also change the order by
dragging rows in the element tree. Drop a row on a container to put it inside;
it stays where it was on the display.

A group is an ordinary `<u8g2gl_obj>` container, so it is part of your design and
takes a little RAM on the device. **Click** a group, or any other container, to
select all of it, and **click again** to select the element under the pointer.
After that, a click on anything else in the group selects it directly.

An element that is centred, placed from the right or bottom, bound to a subject
or calculated can't be grouped, because its position would change meaning inside
the group. A container with a border, a style, a binding or an event of its own
can't be ungrouped. The canvas says which it is.

## Locking

Lock a background, or anything else you don't want to catch by accident, with the
padlock beside its eye in the element tree. The canvas then ignores it: clicks go
to what is beneath, and no command on the canvas changes it. You can still edit it
in the property panel and in the XML.

The canvas toolbar shows how many elements are locked, and **Unlock all**, which
is in **Arrange** too. Your
browser remembers locks. They are not part of the project, so nobody else sees
them.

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

## Zooming and panning

These change only how you see the canvas, never the design. **View** has
the zoom commands too.

| Input | What it does |
|---|---|
| ⌘ + scroll, or Ctrl + scroll | Zooms in or out about the pointer |
| Pinch on a trackpad | The same |
| `+` and `-` | Zoom in and out one step |
| `0` | Fits the display to the panel |
| Space + drag | Pans |
| Drag with the middle button | Pans |

There is something to pan only when the display is larger than the panel. The
`+`, `-` and `0` keys work while the canvas has the keyboard. With ⌘ or Ctrl they
still zoom the whole page, as your browser does.

The status bar shows the zoom and the pixel under the pointer.

## Grids, rulers and outlines

These are all on at first. Turn them off and on in **View**, or with
the three buttons at the end of the canvas toolbar, where **Grid** is both grids:

- **Pixel grid**: a line at every pixel, from 4× zoom.
- **Tile grid**: a stronger line every 8 pixels, from 3× zoom. Displays that can refresh part
  of the screen do it in these tiles, so lining elements up with them can make
  updates quicker.
- **Rulers**: the display's pixels along the top and left, with the pointer and
  the selection marked.
- **Outlines**: a dashed box round every element, so you can see where an empty
  one is.

None of them is part of the picture: they are not in saved frames or on your
display. Your browser remembers them, and the zoom, for every project.

## Saving a picture

**File**, then **Save as PNG**, downloads the screen as the canvas shows it now, at
1, 4 or 8 times its size. It is the same picture
[`u8g2gl render`](cli.md#u8g2gl-render) makes, without grids, rulers or outlines.

Elements hidden with the eye are in the picture, because they are on your display.
The menu says so when there are any.

## The menus from the keyboard

| Key | What it does |
|---|---|
| F10 | Goes to the menus at the top of the window, and back |
| ← and → | The menu to the left or right |
| ↑ and ↓ | Along the open menu |
| Enter | Chooses |
| Esc | Closes the menu; again goes back to where you were |
| Shift + F10, or the Menu key | Opens the right-click menu for the selection |

**Edit** acts on the XML if you were typing there last, and on the canvas
otherwise. When it is the XML, the menu says so.
