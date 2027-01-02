# Importing pictures

How to put a logo, a photo or a byte array from C on a screen, and change it
later. The designer makes the 1-bit image for you, so you need no other program.
It works in `u8g2gl design` and in the online designer.

You need a project with a display and a screen, open in the designer. If you have
none, start with the [quickstart](../quickstart.md).

To see imported images first, open the sample **Imported pictures** in the online
designer, or the example `11_ImportedPictures`, and try **Adjust image…** on its
logo or a landscape.

## A logo

1. Drag the file from your computer onto the display on the canvas. **Import a
   picture** opens.
2. Check the result on the right. It is shown enlarged, with a copy at one screen
   pixel to a pixel beside it and its cost below, such as `128×64, 1024 bytes of flash`.
3. A dark logo on a white or transparent background starts with **Invert** ticked,
   so that the logo lights up and the background stays off. Untick it for the
   opposite.
4. Change **Width** if you want it smaller. The height follows while the two are
   **Linked**.
5. Check the **Name**, then press **Add**.

![The import window with a logo, on Threshold with Invert ticked](img/importing/logo.png)

The image is where you dropped it, selected. Drag it into place.

The XML is not saved until you press **Save**. The picture's files are written at
once.

## A photo

1. Drop it on the display, as above. It starts on **Floyd-Steinberg**.
2. Crop it: drag the corners or sides of the box, or type **Left**, **Top**,
   **Crop width** and **Crop height**. Cropping close to the subject helps more
   than anything else on a small display.
3. Set **Width** and **Height**. **Fit the display** makes the image as large as
   the display takes, in the crop's shape.
4. Try the methods, then **Brightness**, **Contrast** and **Threshold**. **Reset**
   goes back to how the window opened.
5. Press **Add**.

![The import window with a photo, cropped and dithered](img/importing/photo.png)

### Which method

| Method | Suits |
|---|---|
| **Threshold** | Logos, icons, text and line drawings: every pixel is on or off by how bright it is |
| **Floyd-Steinberg** | Photos: keeps the most shading |
| **Atkinson** | Photos with large dark areas: keeps them cleaner |
| **Ordered** | Smooth shading, such as a gradient, when you want a regular pattern |

![A photo on the canvas, with Adjust image in the Properties panel](img/importing/added.png)

## A byte array from C

For an image you already have as code, from another project or a library's
example.

1. Copy the whole array, with its braces. Its name and any size in a comment help.
2. Click the canvas, then press ⌘V (Ctrl+V on Windows and Linux). **Edit**, then
   **Paste**, does the same.
3. If the text holds more than one array, choose one under **Array**.
4. Change **Layout**, **Width** and **Height** until the picture looks right:
   - **Rows, left pixel in the lowest bit**: XBM, as U8g2's `drawXBMP` takes it.
   - **Rows, left pixel in the highest bit**: common in Adafruit examples.
   - **Columns of eight pixels**: an SSD1306's own memory.
5. Press **Add**. The image goes in the middle of the screen.

![The import window with a pasted array, showing its layouts](img/importing/array.png)

An array keeps no original, so it has no **Adjust image…**.

## Adjust it again

1. Select the image on the canvas and press **Adjust image…** under `src` in the
   Properties panel. The same button is by the image in `globals.xml`'s form,
   under **Images**.
2. Change anything but the name, then press **Save**. Every element that shows the
   image changes with it.
3. If the size changed, the elements that use the image must change size too. The
   designer lists them by file first. Press **Change them**, then **Save** the XML.

![The list of elements that change size, with Cancel and Change them](img/importing/size-change.png)

**Undo** takes a size change back whole. Undo in any one of the listed files, by
the button, the menu or the keys, and the image, its settings and every element
go back to the old size; **Redo** in any one brings the new size back. A file you
have edited since keeps your edits: only its image elements change size. Save the
XML afterwards, as after any edit.

If the `.xbm` or its settings file has changed since, by hand or by adjusting the
image again, neither is written over and only the file you were in changes. The
designer says so: redo there to match the image again, or use **Adjust image…**.

A change that leaves the size as it was changes no XML, so it has no undo. Adjust
the image again to put it back. Undo history is lost when the page is reloaded.

The button is there only if you left **Keep the original, to adjust it later**
ticked. The designer asks before it replaces an `.xbm` that was changed by hand
or by another program. A size change stops, with the reason and before anything
is written, if an element's `width` or `height` is bound, comes from a constant or
a prop, or is an expression, or if a widget takes the image through a prop and
draws it at a fixed size.

## Other ways in

- **Paste a picture** you copied, with the canvas focused, by ⌘V or Ctrl+V. It
  goes in the middle of the screen. **Edit**, then **Paste**, takes a C array but
  not a picture.
- **Import a picture…**, under **Images** in `globals.xml`'s form, adds the image
  without placing it. Place it from **Add**, **Images**, **Bitmap**.
- **Import a picture…**, under an image element's `src` in the Properties panel,
  imports a picture and gives it to that element.

## What it costs

One bit a pixel in flash, each row rounded up to whole bytes.

| Size | Flash |
|---|---|
| 16×16 | 32 bytes |
| 64×64 | 512 bytes |
| 128×64 | 1,024 bytes |
| 256×64 | 2,048 bytes |

It needs no RAM beyond the bitmap element's own.

## What is added to your project

An `<xbm>` in `globals.xml`, its `.xbm` file, and, if you kept the original, two
more files. [Imported pictures](project-files.md#imported-pictures) says what they
are and which to commit. The kept copy is a real copy of your picture, so think
before keeping a private photo in a project others can see.

## Limits

- PNG, JPEG, BMP and GIF can be imported. SVG and WebP cannot.
- A moving GIF gives its first frame only.
- A picture over 50 million pixels is refused.
- An image is at most 1024 by 1024.
- A new image never replaces a file: it takes the next free name, such as
  `logo_2.xbm`.
- Undoing an import takes back the element and the `<xbm>`, one step in the screen
  and one in `globals.xml`. It does not delete the picture's files.
- If your browser alters pictures as the page reads them, usually through tracking
  protection, the designer refuses the picture and says so. Turn that off for the
  page, or use another browser.
