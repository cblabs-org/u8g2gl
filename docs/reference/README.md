# Reference

What every command, file, element and attribute of U8G2GL does. The reference
says how to use each thing; the [design spec](../design_spec.md) says why it is
built that way, and each page links to the section that does.

| Page | What it covers |
|---|---|
| [Installing the Arduino library](arduino-library.md) | The runtime as an Arduino IDE library: installing the ZIP, U8g2 first, supported boards, and why AVR is not one |
| [Importing pictures](importing-pictures.md) | A logo, a photo or a pasted C array as a 1-bit image, adjusting it again, and what it costs |
| [Editing on the canvas](designer-keys.md) | The designer's undo, clipboard and selection commands, with their keys |
| [CLI](cli.md) | Every `u8g2gl` command and option, exit statuses and `--json` output |
| [Messages explained](messages.md) | Every error and warning, by its code: what it means, what usually causes it and how to fix it |
| [Compatibility](compatibility.md) | What stays the same from version 1.0 until 2.0, and what may change |
| [Optional features](optional-features.md) | The parts of the runtime that are in your firmware only if something uses them: what does, and what each costs on three boards |
| [Project files](project-files.md) | `u8g2gl.xml`, `globals.xml`, screen files, widget manifests and sample sets: every element and attribute |
| [Attributes, bindings and events](attributes.md) | Sigils, layout helpers, bindings, conditions, styles, the focus ring, events and C++ child events, with examples |
| [Customise with C++](customising-with-cpp.md) | Changing elements from your sketch: which way to use, recipes to paste, the limits with what to do instead, and what each way costs |
| [Built-in elements](elements/README.md) | One page per element: its properties, bindings, events and an example |
| [Common attributes](elements/common.md) | What every element takes beyond its own properties: identity, anchors, style properties, conditions, events and value types |

The element pages and the common attributes are generated from the element
manifests (each beside its class under `src/`) and the CLI's schema tables by
`scripts/gen-reference.mjs`, and CI fails when they are stale. Every XML example
in this reference outside the CLI page is run through `u8g2gl validate` by
`scripts/gen-reference.test.mjs`. Every C++ sample on
[Customise with C++](customising-with-cpp.md) is compiled and run by the C++
suite: after changing one, run `node scripts/extract-cpp-guide.mjs`.

To regenerate the element pages after changing a manifest:

```console
$ cd cli && npm run build && cd ..
$ node scripts/gen-reference.mjs
```
