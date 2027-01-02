# U8G2GL Design Specification

**U8G2GL** — A build-time XML-to-C++ UI framework for monochrome U8G2 displays.

> *"Same paradigm as LVGL Pro, simplified for monochrome, honest about the cost."*

**Version**: 0.3 Draft
**Author**: Matt McNeill, CB Labs
**Date**: September 2026
**Status**: Design — no implementation started

---

## Document Conventions

- **[D-n]** marks a binding architectural decision with its rationale. These are the load-bearing choices; changing one invalidates downstream sections.
- **[Q-n]** marks an open question that must be resolved before the affected phase starts.
- Sections marked *Deferred* are deliberately out of scope for v1 and are recorded so the omission is a decision rather than an oversight.

---

## 1. Vision & Positioning

### What U8G2GL Is

A **build-time XML-to-C++ code generation framework** for designing, composing, and generating embedded UI code targeting monochrome displays driven by [U8G2](https://github.com/olikraus/u8g2).

It brings the declarative, component-based workflow of [LVGL Pro](https://lvgl.io/tools/pro-editor) to 128×64 OLEDs, 256×64 dot-matrix panels, and similar small monochrome screens.

### What U8G2GL Is Not

- **Not a runtime XML system.** There is no XML parser on the MCU. XML is compiled to C++ at build time.
- **Not a replacement for U8G2.** Generated code calls U8G2's drawing API. U8G2 remains the hardware abstraction layer.
- **Not a general-purpose GUI toolkit.** It targets 1-bit displays where every pixel is deliberate.
- **Not zero-overhead.** See §1.3 — this claim was made in v0.1 and was false.

### 1.1 Why It Exists

| Problem | U8G2GL Solution |
|---|---|
| U8G2 screen layouts are hand-coded pixel coordinates in C++ | Declare layouts in XML; generate the C++ |
| No way to preview a screen without flashing firmware | Wasm preview running the real runtime (§17) |
| Reusable widgets require copy-pasting C++ classes | Elements declared in XML, shared as folders |
| Data flows controller→display via imperative push calls | Reactive subject binding for scalars |
| Layouts cannot be authored or reviewed by tooling | Schema-validated XML — machine-readable, diffable, LLM-authorable |

### 1.2 The Primary Thesis — the editor is the point

**U8G2GL exists to make a visual designer possible for monochrome U8G2 displays.** Everything else — the schema, the generator, the runtime, the preview — is infrastructure serving that end.

This needs stating plainly because the obvious alternative is genuinely strong: *if the goal were simply "produce U8G2 UI code", a language model could emit C++ against the widget library directly.* No XML, no schema, no generator. The declarative format would be a pointless round trip.

XML earns its place for one reason a model cannot supply: **an editor needs a document it can read back.** Generated C++ is write-only in practice — nothing can reliably parse it, modify one coordinate, and rewrite it preserving intent. A declarative project format is round-trippable: load → present → manipulate → save, losslessly, repeatedly. That property is the whole justification for the format's existence.

**Why an editor rather than natural language.** These are pixel-exact designs on 128×64 panels where a widget being one pixel out is visible and wrong. That work is direct manipulation — nudge, align, compare, adjust — and describing it in prose is slower and less precise than doing it. Language is good at *what goes on the screen*; it is poor at *exactly where*. The editor is not a convenience layer over an AI workflow; it is the correct interface for the task.

**What AI authoring actually is here:** a beneficiary, not the purpose. A schema good enough to drive an editor is also good enough for a model to target, and the diagnostics that help a human help a model too. That is a welcome second-order effect of building the format properly — not the reason to build it.

**Consequence for priorities.** The schema must be an *editor's document model* first and a compiler input second. Where those pull apart — round-trip fidelity, preserving authored order and comments, carrying presentation metadata the compiler ignores — the editor's needs win, because the compiler can always discard what it does not need and an editor cannot invent what was never stored.

### 1.3 Honest Cost Statement

v0.1 claimed "zero runtime overhead". That is false and the claim is withdrawn. What is true:

- **No XML parsing on the MCU.** Layout is resolved entirely at build time.
- **No layout engine on the MCU.** All coordinates are literal integers in generated code (§7).
- **There is a runtime**, and it is new code that did not previously exist: a widget base class, the subject/observer system, dirty tracking, and the built-in widget implementations.

LVGL Pro can claim near-zero overhead because it generates calls into a runtime the user already links. U8G2GL ships its runtime. The CLI must therefore **report a flash and RAM budget on every build** (§18) so that cost is visible rather than asserted away.

### 1.4 Design Principles

1. **Familiar to LVGL Pro users.** Same project structure and naming. U8G2GL departs on one point — it has a single element vocabulary rather than a component/widget distinction ([D-18]) — because LVGL's split exists to serve runtime XML loading, which U8G2GL does not have.
2. **Pixel-exact positioning.** No fractional layout. Where layout helpers exist they resolve to integers at build time (§7).
3. **Build-time compilation.** XML → C++. No runtime interpretation.
4. **Monochrome-native.** No colour, gradients, or opacity. XOR mode and inversion are first-class.
5. **Honest about boundaries.** Where the framework cannot help (GPIO, debounce, data lifetimes), it says so and hands off cleanly rather than pretending.
6. **Lite by design.** U8G2GL implements a deliberate *subset* of LVGL Pro's surface. Simple is the target, not a compromise on the way to complete — see §1.5.

### 1.5 Lite by Design — the deferral rule

The domain is 5–20 elements on a 128×64 panel, not 100+ on a colour TFT. A framework sized for the latter would be wrong here, so **omission is the default and a feature earns inclusion by demonstrated need, never anticipated need.**

Three operating rules follow.

**Schema complexity is expensive; generator complexity is cheap.** A generator pass can be rewritten in an afternoon and nobody outside the project notices. A schema element, once authors have written XML against it, is permanent — changing it breaks their files and any tooling that reads them. When weighing a feature, weigh its *schema* cost, not its implementation cost. `<row>`/`<col>` was deferred on exactly this basis (§7.2): trivial to build, permanent once shipped.

**Unsettled semantics defer, they do not get guessed.** If a feature's edge cases cannot be answered from the design — `<row>`'s behaviour with a hidden child could only be answered by either violating [D-7] or surprising the author — the honest move is to wait for real usage rather than freeze a guess into the schema.

**Deferral needs a trigger, not a vibe.** A deferred feature records what evidence would justify building it, so the decision is revisited on fact. The pattern: *build it when the friction it removes appears across three or more real screens.* Without a trigger, deferral becomes permanent by inattention, which is a different failure from deciding not to build something.

This principle is descriptive of decisions already taken — page mode ([D-2]), the fractal composition model ([D-6]), a layout engine ([D-7]), zero-copy collections (§9.3) and the reduced style set (§10) were all cut or deferred on these grounds. It governs *features within* the product; it does not license cutting the product's purpose (§1.2). Stating it makes those coherent rather than incidental, and lets future contributors apply the same test without asking.

**The measure:** a typical screen should be 15 lines of XML. If typical screens approach 100, the design has failed regardless of what the feature list says.

---

## 2. Scope & Targets

### 2.1 Supported Hardware

**[D-1] Target MCUs: ESP32 (all variants), RP2040, STM32F1 and above. Minimum 16 KB usable RAM. PSRAM is never required.**

**Reference baseline: `esp32dev` (classic ESP32, 520 KB SRAM, no PSRAM) and the ESP32-C series.** If it does not run comfortably on a plain ESP32 without external RAM, it is too heavy.

**The baseline is a floor, not a ceiling.** Where PSRAM is available — an S3, say — nothing in U8G2GL caps what a designer can build. There are no framework-imposed limits on row counts, screen counts, widget counts, or font counts. Capacities are *declared* (§9) and the declared numbers can simply be larger when the hardware allows. The framework does not change shape with more RAM; only the budget does.

The two ideas coexist because the budget is per-target (§18): a modest `--ram-budget` on `esp32dev` catches overreach, a large one on an S3 gets out of the way. The same XML, the same runtime, different headroom.

*Rationale:* The runtime allocates a widget instance struct plus observer registration per element, and full-buffer rendering requires the entire framebuffer in RAM (1 KB for 128×64, 2 KB for 256×64). That is affordable on the baseline with room to spare — departures-board already runs a 256×64 board with nine widgets on `esp32dev` alongside WiFi, TLS, an async web server, and a streaming JSON parser, on a 4 MB flash part with dual 1.92 MB OTA partitions. The display layer is not what makes that build tight.

An 8-bit AVR with 2 KB total RAM cannot host this, and supporting it would compromise every other decision. v0.1 research materials referenced AVR; that is withdrawn.

**The language floor is C++11** (*owner, 2027-01-01, runtime 1.2.0*). The runtime, less `src/editor/`, and every file the generator writes for firmware compile as C++11 and as any newer standard. Arduino's own cores set it: its ESP32 package, SAMD and Due compile C++11 and Mbed C++14, and a sketch cannot change that. Before 1.2.0 the floor was C++17, which kept those boards out. The editor and the tests are C++17; they never go through an Arduino core. The C++ build compiles what ships as C++11, 14 and 20 with no warning allowed, and CI compiles the examples on Arduino's own cores.

*Consequence for the design:* static, declared-capacity allocation (§9) is not merely acceptable on this baseline, it is preferable. On a part where WiFi and TLS are the real RAM consumers, a framework that takes a fixed, known slice at link time and never touches the heap is easier to reason about than one that allocates dynamically and fragments the pool those stacks depend on. It also scales upward without modification — a bigger machine just declares bigger numbers.

> [!WARNING]
> **PSRAM is not uniformly faster, and the framebuffer must stay in internal SRAM.** External PSRAM is reached over SPI or OPI and is markedly slower than on-chip SRAM. The framebuffer is written across on every frame and then streamed to the display; placing it in PSRAM is a performance regression, not an upgrade. Bulk, infrequently-touched data — a large table's row and string storage — is a reasonable PSRAM candidate, because it is written once per data refresh and read once per frame.
>
> If PSRAM placement is ever offered it must therefore be **opt-in per collection**, never a global "use PSRAM" switch. Not in v1; recorded so the door stays open and the obvious mistake is written down.

**[D-2] Full-buffer mode only. Page mode (`firstPage`/`nextPage`) is not supported.**

*Rationale:* Page mode calls `render()` eight times per frame, which breaks any widget that mutates state during render — including measurement-on-first-render, which the reference `scrollingTextWidget` relies on. It is also incompatible with `updateDisplayArea` (§11.4). Supporting it would make every widget's contract conditional.

*This costs no device coverage.* All 221 display definitions in U8G2 2.36.18 offer a full-buffer (`_F_`) constructor, so the restriction excludes no hardware — it only requires that the framebuffer fits in RAM, which [D-1] already assumes.

### 2.2 Supported Displays

Any U8G2 controller in full-buffer (`_F_`) configuration — 1631 constructors across 76 controllers, enumerated automatically per [D-14] rather than maintained by hand. Reference targets:

| Controller | Resolution | Bus | Notes |
|---|---|---|---|
| SSD1306 | 128×64 | I²C / SPI | Most common hobby OLED |
| SSD1322 | 256×64 | SPI | Reference target (departures-board) |
| SH1106 | 128×64 | I²C | SSD1306-compatible |
| ST7920 | 128×64 | SPI | Monochrome LCD |

### 2.3 Explicitly Out of Scope

- Colour or greyscale rendering
- Touch input (§12 covers buttons and encoders only)
- Runtime layout reflow
- Alternative rendering backends (Adafruit_GFX and similar). *Rationale:* An abstraction layer over both would cost the tight U8G2 primitive mapping that makes the codegen simple, in exchange for a portability nobody has asked for. The U8G2 dependency risk is accepted and recorded in [docs/concept.md](concept.md).

---

## 3. Architecture Decisions

These are the decisions v0.1 left open or answered inconsistently. Everything downstream depends on them.

### [D-3] Generated code is C++, not C

Generated screen files are C++. The runtime is C++.

*Rationale:* v0.1 was incoherent — it used C naming (`u8g2gl_label_t`, `u8g2gl_label_init`) while passing `U8G2*` (a C++ class) and promising `U8g2StateSaver` (an RAII guard that only exists in C++). LVGL Pro generates C because LVGL is C; that reason does not transfer. U8G2's buffer API is idiomatically the `U8G2` class, the working prototype is C++, and the widget model needs inheritance (`extends`) and RAII. Choosing C would mean hand-rolling vtables and scope guards to reimplement what the language provides.

*Consequence:* C++ classes and inheritance, but **flat `u8g2gl_` / `ui_` symbol prefixes rather than namespaces** — see §19. This follows LVGL's convention (`lv_label_t`, `lv_subject_set_int`) rather than idiomatic modern C++, deliberately: embedded users read linker maps and debugger backtraces, Arduino sketches use `using namespace` freely, and a prefix survives both.

### [D-14] Display targets are derived from U8G2's own tables, never hand-maintained

The CLI ingests U8G2's source at build time and generates its display catalogue from it. U8G2GL maintains no list of controllers, geometries, or bus types of its own.

*Rationale:* U8G2 already carries this data, in machine-readable form, as the authoritative definition. Verified against U8G2 2.36.18:

| Source | Yields |
|---|---|
| `U8g2lib.h` | 4913 constructor classes — 4911 display constructors plus `U8G2_NULL` and `U8G2_BITMAP` — across 81 controllers and 13 bus suffixes; 18 classes, six parallel displays in three buffer modes, have no bus suffix. **1637 are full-buffer (`_F`)**, which is exactly the set [D-2] admits and the catalogue's 1637 records |
| `u8x8_d_*.c` | 206 `u8x8_display_info_t` structs across 90 drivers, each with authoritative `pixel_width` / `pixel_height` |
| `u8g2_d_setup.c` | Links constructor → driver → buffer allocator, e.g. `u8g2_Setup_ssd1306_128x64_noname_f` → `u8x8_d_ssd1306_128x64_noname` + `u8g2_m_16_8_f` |

**Parse the structs, not the names.** Constructor names look parseable — `U8G2_SSD1306_128X64_NONAME_F_HW_I2C` — but only 66% of full-buffer names yield a geometry by regex; the rest use forms like `U8G2_SSD0323_OS128064_F_4W_SW_SPI`. More importantly `u8x8.h` states outright that pixel dimensions cannot always be computed from tile dimensions. The `display_info` structs are the ground truth and cover 100% of displays.

*Consequences:*

- **Validation is free and exhaustive.** An unknown or misspelled display is caught at generate time against the real catalogue, with near-miss suggestions (§15.1).
- **Hardware discovery becomes possible.** The catalogue is the index behind the query modes in §5.2 — identifying a device in hand, selecting one to source against constraints, comparing variants — and it ships as queryable JSON so a skill or agent can use it directly, not only through the CLI.
- **Geometry is never entered by hand.** `#screen_width` / `#screen_height` come from the display definition, so they cannot disagree with the hardware.
- **Page-mode constructors are filtered automatically.** Restricting to `_F_` enforces [D-2] mechanically rather than by documentation — and costs nothing, since all 221 displays have a full-buffer variant.
- **Framebuffer RAM becomes exact.** The buffer allocator name encodes tile dimensions — `u8g2_m_16_8_f` is 16×8 tiles = 1024 bytes — so §18 reports a derived figure, not an estimate.
- **It tracks upstream for free.** New displays appear when U8G2 is updated; the catalogue is regenerated, not edited.

*Cost:* the generator needs U8G2's source available at catalogue-build time. It is a dependency of every U8G2GL project already, and the catalogue is generated once per U8G2 release and shipped with the CLI — not parsed on every user build.

### [D-4] Rendering is a full-frame redraw

Every frame: `clearBuffer()` → every visible element renders → `sendBuffer()`. No per-widget skipping.

*Rationale:* This is what the reference implementation does and it is the only model consistent with `clearBuffer()`. v0.1 §9 promised the framework would "skip unchanged widgets", which is impossible after a buffer clear — the pixels are gone. Skipping would require never clearing, which in turn requires every widget to erase its own bounding box, which makes overlapping elements illegal and z-order load-bearing. The cost of a full redraw on the target hardware (§2.1) is a few hundred microseconds of buffer writes; the SPI/I²C transfer dominates.

*Amended 2026-10-14 — one clause of this rationale is refuted by measurement.* It originally ended "…dominates **and happens either way**". The transfer does dominate; it does **not** happen either way. Measured on an SSD1322 at 10 MHz SPI: a full frame is **11.76 ms** (9,240 bytes on the wire — the panel is 4bpp, so U8G2 expands a 2,048-byte buffer), while the tiles covering one changed label are **4.41 ms**, and the time is linear in tiles. Sending less is 2.7× cheaper on this bus, and the saving is material above roughly 10 frames per second. **The decision itself is unchanged** — the redraw stays full-frame, which is what [D-4] is about and what `clearBuffer()` requires. What the measurement removes is the argument that there is nothing to gain by sending less, which is [Q-14]. Evidence: `.agents/skills/principal-architect-workspace/device-measurements/EVIDENCE.md`.

*Consequence:* Dirty tracking still exists, but it gates **the frame**, not individual widgets — see §11.2. Widgets may overlap freely. Draw order is document order.

*Candidate refinement — open, see Q-14 (2026-09-18).* The rationale above says the transfer "happens either way", but that assumes the whole buffer is sent, and it needn't be. The redraw stays full-frame: that is what this decision is about, and it is cheap. What could change is what gets *sent*. Every object already knows its bounds and already calls `mark_dirty()`, so building up the union of dirty bounds is nearly free, and U8G2's `updateDisplayArea()` sends only the tiles that union covers. That union must include each object's **previous** bounds as well as its new ones, because a moved or hidden element changes pixels where it used to be. Prior art does exactly this: UiUiUi sends only its changed 8×8 tiles ([concept.md §4.2](concept.md)). The case for it is bus cost, and **the SPI half is now measured rather than estimated** (2026-10-14): on an SSD1322 at 10 MHz, 11.76 ms for a full frame against 4.41 ms for one label's tiles. The guess that "on SPI the saving may not matter" was wrong. The I²C half is still open — the measurement rig has no I²C display — and the original estimate there (a 1 KB SSD1306 frame at roughly 25 ms on 400 kHz I²C, paid on every clock tick) remains an estimate. **Still not adopted**: it must include each object's *previous* bounds, which is where this gets subtle, and nothing yet needs the frame rate. This decision is unchanged; what has changed is that [Q-14] now has evidence behind it instead of a hunch.

### [D-5] `renderAnimationUpdate()` is an escape hatch, not a lifecycle phase

It exists solely for the case where the main loop is blocked (a firmware download, a long HTTP fetch) and the display must still move. It is not the normal animation path.

*Rationale:* The reference `iGfxWidget` documents this explicitly: *"USE tick() 99% of the time for standard animations... This is called by the main loop and safely precedes a synchronized full-screen render."* v0.1 and the research documents elevated it to a co-equal third phase, which would have made every widget author implement partial-refresh tile math for no reason. Normal animation is `tick()` mutating state, picked up by the next full frame.

### [D-6] Sub-element access is resolved at build time, never by runtime string lookup

A widget that composes children reaches them through **typed member pointers emitted by the generator**. There is no name-based lookup at runtime.

*Rationale:* v0.1 §5's "fractal architecture" had C++ retrieving internal elements by string name — `get_element(self, "fill")` — which is a runtime string lookup inside a framework whose premise is build-time resolution. It is slow, untyped, and unvalidated.

*Amended by [D-18].* This decision originally concluded that custom widgets may not compose named sub-elements *at all*, and pushed all composition to a separate component tier. That conclusion was too broad: it rejected a mechanism (string lookup) by banning a capability (composition). A widget may compose children; the generator resolves them to typed pointers at build time, so nothing is looked up, dispatched, or left unvalidated. The rejection of runtime string lookup stands in full.

*What remains true:* the progress bar is still a C++ widget, because its stipple rendering is pixel arithmetic rather than a composition of sub-elements. v0.1's error was using that same widget as its flagship example of sub-element composition.

### [D-7] Layout sugar is a code-generator feature, never a runtime one

Anchors and stacking helpers (§7.2) are resolved to literal integers during generation. No layout code ships to the device.

*Rationale:* v0.1's blanket rejection of layout was over-applied. The anti-flex argument — rounding artefacts, coarse font metrics, precious pixels — is an argument against *fractional distribution*, not against arithmetic. `right="0"` and "stack these three widths left to right" are exact integer operations. Rejecting them forced v0.1 into "maintain a separate screen file per display size", which makes the `<targets>` mechanism nearly worthless and hands users N hand-synchronised copies of every screen.

*Changed (DB-2, runtime 0.25.0): a container's move carries its contents.* Moving an object at run time moves every element inside it by the same delta (§7.1), so a child written relative to its container stays where it was placed in it. That is translation, not layout: nothing is measured, grown or distributed, a resize moves nothing, and anchors are still resolved once against the designed size. [D-7] holds as written; what changed is that "relative to the container" now stays true after build time, not only at it.

### [D-8] Collections are not subjects

Scalar subjects are `int`, `string`, `bool`, `time`. Structured/tabular data uses a generated typed API on the widget instance, with framework-owned storage. See §9.

*Rationale:* v0.1 §6.3's example took the address of a caller stack local and stored it in the widget — a use-after-free. The cell pointers had no defined lifetime either. It also failed to decouple anything: the controller still had to include the widget's private header and know its struct layout, which is *tighter* coupling than the imperative API it replaced. And it made `globals.xml` depend on a widget folder's C header, inverting the dependency.

*Changed (3.1, runtime 1.3.0, the owner's decision of 2026-12-31): a list of plain numbers is a subject.* `<series>` (§8.1) is a subject whose value is a list of readings of one whole-number type. None of the reasons above applies to it. Readings are copied in, so nothing outlives its owner; the type is one of four that `globals.xml` names itself, so it depends on no widget; and the storage is the framework's, sized from the XML. What it buys is one copy in RAM however many elements show the readings, where a collection belongs to one widget and two charts would need two. Anything with fields, a name or text stays a collection: [D-8] holds for rows, and a series gets no second number, no time and no text for each reading.

### [D-9] The preview renders via WebAssembly, not a reimplementation

The browser preview compiles the actual U8G2GL runtime and U8G2 to Wasm via Emscripten.

*Rationale:* A JavaScript renderer is a second implementation of every widget in a different language. Two versions of the clock's dual-font baseline alignment will diverge, and "the preview shows something different from the device" is the failure mode that discredits a design tool. It also requires reimplementing U8G2's BDF glyph decoder pixel-exactly in JS, which is not the low-risk task v0.1 assumed. U8G2 already builds against SDL for its own development, so a desktop/Wasm target is a well-trodden path.

*Already proven in the prototype.* departures-board vendors `emsdk` under `tools/layoutsim/`, compiles the real widget and board code to Wasm via `scripts/build_wasm.py`, watches `widgets/` and `boards/` for changes, and wires the whole thing into PlatformIO as a pre-build hook. This is not a decision that needs de-risking — it is an existing, working pipeline to port. It also means the Emscripten toolchain is already a proven part of this author's build environment, which is what makes the Wasm answer to [Q-2] cheap.

*Consequence:* The same Wasm build is the snapshot-test harness (§17). Fidelity and testability come from one investment.

### [D-17] Widget properties are declared as build-time manifests, not runtime tables

Each widget class ships an `<api>` manifest the generator reads at build time; generated code contains direct setter calls. There is no runtime property table.

*Rationale and full contract:* §13.1. In short — LVGL needs `lv_obj_property` at runtime because its editor loads XML on-device; U8G2GL has no runtime XML, so it needs the property *descriptor* without the property *dispatch*. This keeps custom elements (§6.5) first-class without a generator release, at zero runtime cost.

### [D-18] There is one element vocabulary; the widget tiers are collapsed

**Every element — a line, a label, a composite, a custom C++ widget — is declared by an `<api>` manifest and instantiated by its tag. Whether an instance becomes a C++ object or a sequence of draw calls is a generator outcome, never an authoring category.**

*Full record:* [decisions/d18-unified-element-model.md](decisions/d18-unified-element-model.md).

*Rationale:* the four tiers of §6 described the generator's *output*, and that leaked into the author's vocabulary. Three separate problems shared one cause — components produce no runtime construct and so have no box, no clipping and nowhere to hang behaviour; primitives cannot be bound at all, so hiding a separator on a flag was impossible; and static demotion (§13.5) could no longer fire at all, because its first condition is "the element has no `name`" and [U-1] made `name` mandatory.

**The realisation rule**, which replaces the Tier 1 / Tier 2 split, §13.5's six conditions, and `animated="false"`:

> An element gets an **object** if and only if it must remember something between frames, or something must hold a reference to it — a focus ring, an event, or a parent composite's child pointer. Otherwise it compiles to draw calls.

*Consequences:* composites become real container objects (24 bytes on a 32-bit target since runtime 0.29.10, against [D-1]'s 16 KB floor); bindable primitives are served by **free draw functions** shared by the firmware and editor targets rather than by per-primitive classes; `components/` and `<component>` are removed; §13.6's inlining survives only as an unobservable optimisation. Schema 0.4.

*Amended 2026-12-06 (E-5):* an element with **both** a `<view>` and a class — a *layout + C++* widget — was declared here but refused by the generator until now. It is built (§6.5): the `<view>` is the widget's initial layout, and its class, deriving from a generated base, reaches every named element of that layout through a typed member and moves, resizes, hides and changes them at run time. It is the canonical widget (§6); layout-only and C++-only are its two simpler cases. No schema change: the vocabulary already allowed `<view>` with `extends`.

### [D-19] Text overflow is a label property, not a widget type

**`u8g2gl_label` carries `long_mode="clip|dots|scroll|scroll_circular"`, default `clip`. `truncate` is deleted and `u8g2gl_scrolling_label` is removed.**

*Full record:* [decisions/d19-label-long-mode.md](decisions/d19-label-long-mode.md).

*Rationale:* the two manifests were identical but for three properties, so six declarations were maintained in two places. Overflow was already expressed twice and inconsistently — as a boolean on one widget, and as an entire second widget for the third behaviour. LVGL's single `lv_label` with a `long_mode` enum is both the familiar model (§1.4) and the correct one.

*Amended 2026-12-24 (M-2 WO1): one tag, two classes.* The element and its one manifest stay as decided. In C++ a label that scrolls is a `u8g2gl_scroll_label`, derived from `u8g2gl_label`, and the generator picks the class from a declaration in the label's manifest (§6.3), so a design with no scrolling label links no scrolling code.

*Cost:* 16 bytes for each label that scrolls, on top of `u8g2gl_label`'s 52 on a 32-bit target, and none for one that does not. **`<u8g2gl_glyph>`** (*DB-2; runtime 0.22, CLI 0.36*) draws one glyph of
its font: either `glyph`, a 16-bit codepoint, or one character of `glyphs`,
a table written as the characters themselves, chosen by `index` (default 0),
which `bind_index` drives from an int or enum subject (§8.1):

```xml
<enum name="weather" values="none,clear,cloudy,rain" />
<u8g2gl_glyph name="sky" x="64" y="44" width="20" height="20"
              font="u8g2_font_unifont_t_symbols" glyphs=" ☀☁☂"
              bind_index="weather" align="center" />
```

The table is UTF-8, one glyph per character, so the index counts characters,
not bytes. A space in it, an index below 0 or past its end, malformed UTF-8,
or a character past U+FFFF (U8G2's `drawGlyph()` takes 16 bits) draws
nothing — `none` above is a space for that reason. `glyph` is no longer
required. **Precedence:** when `glyphs` is written it is drawn and `glyph`
is ignored; with neither, nothing is drawn, as `glyph="0"` always drew
nothing. Writing both, or neither, is not a diagnostic: a rule that exactly
one is written would need either new manifest vocabulary (schema surface,
§1.5) or element names in the validator ([D-17]), and was dropped for this
documented precedence. The widget is zero-copy ([D-1]):
`glyphs` is generated as a string literal the widget points at, and it is
decoded where it is drawn, walking at most `index` characters, rather than
cached, so the widget costs one pointer and one `int32_t` more than before
(`sizeof` 64 → 72 bytes on a 64-bit host, 44 → 52 on wasm32).

**Placement.** The glyph is placed in its box exactly as a one-character
`<u8g2gl_label>` is: horizontally by `align` (default `left`) against the
glyph's width as U8G2 measures it, vertically by `valign` (default `center`)
against the font's ascent less its descent. A box with no width or no height
places the glyph at its `x` or `y` on that axis. This applies to `glyph` as
well as `glyphs`. **It moves an existing glyph:** before runtime 0.22 the glyph
was drawn with its box's top-left as the font's reference point, whatever
`align` and `valign` said, so a glyph in a box taller than its font now
draws centred vertically unless `valign="top"` is written.

*Amended 2027-01-01 (2.7): `wrap` is offered.* It was first left out because labels were single-line. `long_mode="wrap"` is a third class, `u8g2gl_wrap_label`, chosen in the same way, so the other labels do not change (§6.3).

### [D-20] Geometry is bindable; runtime layout belongs to the application

**`x`, `y`, `width` and `height` are bindable like any other property. Anchors resolve at build time against the containing element. There is no runtime layout pass.**

*Full record:* [decisions/d20-bindable-geometry.md](decisions/d20-bindable-geometry.md).

*Rationale:* [D-18] makes composites real containers, which raised two questions [D-7] never had to answer — what `right="0"` means inside a resizable widget, and what happens when something must resize while the firmware runs. The first is answered by the container existing, plus `#parent_width` / `#parent_height` as ordinary constants in the existing arithmetic (§7.2). The second is answered imperatively: the application sets a subject, or a custom widget moves its own children.

A generated per-container `layout()` function was considered and rejected — it would have required amending [D-7], a third phase in §11.3's lifecycle, a forward-reference rule to keep one pass deterministic, and the editor running the identical function to stay pixel-exact. **[D-7] is therefore untouched.**

*Trigger to revisit:* hand-written relayout appearing as friction across three or more real screens — the same trigger [D-7] sets for `<row>`/`<col>`.

**Amended 2026-12-04 (DB1-GAPS Q1a): past the panel is a warning.** An element is bounds-checked against its container (§7.2), and running past it is an error, with one exception: a screen's **top-level** element whose box, or what it draws, runs past the display's far edge, right or bottom, is the warning `U8G2GL_OFF_PANEL`, located at the element and naming the axis and the pixels past the edge. It keeps its declared size, so its children, paging and centring use that size, and `generate` emits it as any other element. The runtime clips its drawing to its box intersected with the panel (§11.3), so nothing is drawn, or written, past the frame buffer. Starting before the display's origin, a negative size, and running past a **parent** container's edge stay errors. *Why:* replicated legacy layouts place rows and clocks partly off the panel on purpose (a list row at y 54 + 13 on a 64-row panel), and cutting the height at the panel changes what the widget centres and pages by.

### [D-21] Static capacities are generated from the document, not configured by hand

**The generator computes every static capacity — objects per screen, bindings per object, total bindings, styles — from the document it is compiling, and emits them as a generated header. Exceeding a capacity is an arithmetic fact at build time, never a silent failure on the device.**

*Full record:* [decisions/d21-generated-capacities.md](decisions/d21-generated-capacities.md).

*Rationale:* [D-20] makes `U8G2GL_MAX_BINDINGS_PER_OBJ = 4` insufficient by construction — binding `x`, `y`, `width` and `height` exhausts the budget with nothing left for `text`. [D-18] makes object counts rise structurally, because composites are now real objects. Neither ceiling was validated, and `add_binding()` fails by returning `false` — a value generated code can ignore, producing a screen that compiles, boots, and silently fails to update one widget. The generator holds the whole document and can count exactly, so it emits the numbers instead of inheriting a guess.

*Consequences:* a generated config header included ahead of `u8g2gl_config.h`, whose `#ifndef` defaults survive for hand-written use; a hard validator error at **254** objects per screen, which is where `uint8_t` parent indices run out ([A-3]); capacities reported in the §18 budget. Generated code need not check binding returns, because the pool was sized from the very bindings being added — the failure stops existing rather than moving earlier.

### [D-22] The board owns the wiring; U8G2GL owns the panel

**`u8g2gl.xml` describes what the UI depends on: the panel (`setup`) and its orientation (`rotation`). The firmware's board layer owns constructing the display and wiring it. The two are tied by a generated, checked contract in `ui.hpp` (§16) rather than a hand-kept copy.**

*Full record:* [decisions/d22-board-owns-the-wiring.md](decisions/d22-board-owns-the-wiring.md).

*Rationale:* One UI project serves every board that carries the same panel, whatever pins each board uses; pins written into the UI project would tie it to one board's wiring, and U8G2GL never constructs the display, so they had no effect. What the layout does depend on — the panel's size after rotation — is generated into the contract, and `ui_display_matches()` lets the board check that what it constructed is what the UI was laid out for. A tool owns the pins only when it owns the whole firmware, as ESPHome does. LVGL Pro's `project.xml` declares each target's display size and colour format and no pins, and SquareLine Studio leaves the driver and pins to the exported template project. U8G2GL is a library inside the firmware, so it is in their position.

*Consequences:* `rotation` is honoured in every layout reader (§5.1), and the contract states it for the constructor. The pin attributes (`cs`, `dc`, `reset`, `address`) and `<bus>` are removed in schema 0.7, each written one refused at every version with `U8G2GL_REMOVED_ATTRIBUTE`, which says where it belongs (§15.4). In their place the constructor snippet (`u8g2gl display <setup> --snippet`, and the designer's target section) shows the board what to write, with a named placeholder for every pin (§16).

### [D-23] The runtime is laid out by module, headers beside their sources

**The runtime lives in `src/`, grouped by area (`core/`, `style/`, `binding/`, `timing/`, `input/`, `draw/`, `editor/`) with one folder per widget (`widgets/<name>/`, holding its `.h`, `.cpp` and manifest). There is no `include/`; include paths are written from `src/`, and `src/u8g2gl.h` is the umbrella for application code.**

*Full record:* [decisions/d23-source-layout.md](decisions/d23-source-layout.md).

*Rationale:* A module in one folder is one place to read, and it is LVGL's layout. The generator finds each framework class's header from where its manifest sits, so no file path is a contract written into the generator. There were no users outside the owner's projects, so the move is a clean break, with no forwarding headers.

*Consequences:* Public and private are marked by name: `core/u8g2gl_private.h` is internal. Generated code still includes exactly the headers it uses (§13.7). Code generated before runtime 0.28 must be regenerated. Arduino's library format can now compile the runtime as it stands ([Q-18]).

### [D-10] The CLI is TypeScript on Node, distributed via npm

*Rationale:* `npx u8g2gl generate` is the lowest-friction install for the target audience and works identically on macOS, Linux, and Windows. It shares the schema, the XML parser, and the Wasm host with the browser preview — one codebase, not two. The alternative (Python) has a worse Windows story and cannot share code with the preview.

---

## 4. Project Structure

```
my_project/
├── u8g2gl.xml               ← Project config: display targets, schema version
├── globals.xml              ← Subjects, constants, styles, fonts, images
├── screens/                 ← One XML file per screen
│   ├── screen_home.xml
│   └── screen_settings.xml
├── widgets/                 ← User-authored elements (optional), one folder each
│   ├── status_bar/          ← a composite: XML only
│   │   └── status_bar.xml
│   └── wd_service_list/     ← a custom element: XML + C++
│       ├── wd_service_list.xml    ← API declaration
│       ├── wd_service_list.hpp
│       └── wd_service_list.cpp
├── fonts/                   ← BDF font sources
├── assets/                  ← XBM/PNG image sources
└── generated/               ← Auto-generated C++ (DO NOT EDIT, DO COMMIT)
    ├── ui.hpp               ← Umbrella header, screen registry
    ├── ui_screen_home.cpp
    ├── ui_screen_settings.cpp
    ├── ui_subjects.hpp/.cpp
    ├── ui_fonts.hpp/.cpp
    └── ui_images.hpp/.cpp
```

`generated/` **is committed to version control.** See §16 — the Arduino IDE cannot run a pre-build step, so committed output is the only way that audience can use the framework at all. It also makes codegen changes visible in review.

The project file is named `u8g2gl.xml` rather than `project.xml` so it is unambiguous in a repository that may contain other tooling.

---

## 5. Core XML Files

### 5.1 `u8g2gl.xml`

```xml
<u8g2gl schema="1.0" name="departures-board" version="1.0">
    <targets>
        <!-- setup names a U8G2 full-buffer constructor; geometry is derived -->
        <target name="wide">
            <display setup="U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI" rotation="0" />
        </target>
        <target name="compact">
            <display setup="U8G2_SSD1306_128X64_NONAME_F_HW_I2C" />
        </target>
    </targets>

    <!-- Optional: generation settings -->
    <output dir="generated" prefix="ui_" />
</u8g2gl>
```

**The first target is the default** (here `wide`). `generate` builds it unless `--target` names another, and the designer shows it until the author switches; there is no `default` attribute. Which target the designer shows is its own view state, kept per browser and never written to the project (ui_spec §6.4).

Per **[D-14]** `setup` is the U8G2 constructor name and is the single source of truth for the target. `width`, `height`, controller, and bus are all *derived* from U8G2's own tables, never typed by hand — so they cannot drift from the hardware. `rotation` remains the user's to set, since U8G2 cannot know how the panel is mounted.

**A target may have no display yet** (2026-12-16, U-1; additive within the unreleased 0.7, no schema bump). `setup` is optional: a target without one is a project not yet finished, not a broken one, because a new project starts this way (`u8g2gl init` without `--display`) and the display is chosen in the designer's display picker, which walks controller, size and wiring so the author need not know a constructor name. Such a target is reported by `validate` as **`U8G2GL_TARGET_NO_DISPLAY`, a warning** at its `<target>` tag ("Target '<name>' has no display yet: choose one in the designer's display picker, or write <display setup="U8G2_…" /> inside the <target>."), and geometry is not checked against it: `validate` says so, as it does for a project with no target. **`generate` refuses** the target it builds when it has no display: the same code at the same place, raised to an **error**, and nothing is written. Another target with no display stays a warning, as any target `generate` is not building would. The designer's canvas draws nothing for an active target with no display, and offers its display picker instead (ui_spec §8).

**The pins are the board's, not the project's** ([D-22]). Schema 0.7 removed `cs`, `dc`, `reset`, `address` and the `<bus>` element. They never had any effect: U8G2GL does not construct the display (§13.10), so it could only record them, and one UI project serves every board that carries the same panel, whatever pins each uses. The firmware's board layer (`board.h` in the foundation) constructs and wires the display. A pin attribute or `<bus>` written in any schema version is refused, once per occurrence at its line, with `U8G2GL_REMOVED_ATTRIBUTE`, whose message says where the wiring belongs and names `u8g2gl display <setup> --snippet` (§15.4). That command, and the designer's target section, print the board-side code that constructs the display, with a named placeholder for each pin the wiring takes (§16).

**Every attribute and child element of every file is checked against one table** (*V-1 WO2B*). A refusal added after 1.0 breaks projects, so everything the CLI does not read is refused now. `core/schema/file-vocabulary.ts` lists each tag of `u8g2gl.xml`, `globals.xml`, the screens and the widget manifests with the attributes and children it takes; the first two come from the project vocabulary (`core/schema/project-vocabulary.ts`) that the designer's forms are built from, so the parser and the forms cannot disagree. An attribute a tag does not take is `U8G2GL_UNKNOWN_ATTRIBUTE`, an **error** at its name, with the nearest spellings as suggestions; `xmlns` gets no exemption, since U8G2GL declares no namespace. A child it does not take, and text between tags, is `U8G2GL_MALFORMED_XML`. A placed element's own attributes are its manifest's, and are checked against that. **Each word has one spelling**: the second spellings and places once read (`default` for a subject's `value`, `ramBudget`, `setup` on a `<target>`, `<entry>`) are refused with the word to write instead. A `setup` and `rotation` on a `<target>`, which every `init --display` before 1.0 wrote, are one error between them, whose message is the `<display>` to write with the author's own values. They are still understood, so the project is checked and the designer draws it at the size its author meant, but `generate` writes nothing until they are moved. A removed pin or `<bus>` keeps its own refusal and is never also reported as unknown. An unknown attribute was never read into the model, so the parsed file is kept beside it and validation goes on; an unknown element, a missing required attribute or an unreadable value withholds it, and then the parse error is the whole report: nothing is said about the placeholder left in its place (no schema version `''`, no "No `<target>` declared"). A test walks the table, so a tag added without its check fails.

**`rotation` is honoured.** It takes U8G2's `R0`…`R3` or the angle `0`, `90`, `180` or `270` (`90` is `R1`), or, from schema 0.7, one of U8G2's two mirrors, `MIRROR` and `MIRROR_VERTICAL`. Unset is `R0`. Six rotations in all, with the four angles as alternative spellings. The layout is resolved against the display as the board constructs it at that rotation:

- **`R1` and `R3` swap the width and height.** A 256×64 panel at `R1` lays out 64 wide and 256 tall: `#screen_width` is 64, bounds are judged against 64×256, and a bounds diagnostic names the size and how it came by it (`display 64×256 (256×64 rotated 90°) is 64px wide`), so the author is not left comparing against a size they never wrote. The designer draws the canvas, the impact preview and a test run at that size.
- **`R0` and `R2` are layout-neutral.** A half turn draws the same layout upside down, so nothing about it is resolved differently.
- **The mirrors are layout-neutral too.** `MIRROR` flips the panel left–right and `MIRROR_VERTICAL` top–bottom, without changing its size, for a panel seen through reflective or head-up-display glass. The designer draws the layout the right way round, as it does for `R2`, and the contract passes `U8G2_MIRROR` or `U8G2_MIRROR_VERTICAL` to the constructor. They are additive: a 0.4–0.6 project writing one is told it needs `schema="1.0"` (`U8G2GL_NEWER_SCHEMA_REQUIRED`).
- **The panel itself is never rotated.** Its own size, framebuffer, tiles, bus and driver are the hardware's at every rotation, so §18's framebuffer line and the catalogue record do not change. One function, `orientedDisplay()` in `core/resolver`, computes the swap, and every layout reader takes its size from it.
- **The generated contract carries it to the board** (§16): `U8G2GL_TARGET_ROTATION` is the `U8G2_Rn` (or mirror) to construct with, and `ui_display_matches()` checks the size the constructed display reports.

*Rotation is not the controller's flip mode.* U8G2's `U8G2_R0`…`U8G2_R3`, `U8G2_MIRROR` and `U8G2_MIRROR_VERTICAL` are software transforms in the u8g2 layer: `u8g2_SetDisplayRotation()` (`u8g2_setup.c`) swaps the drawing callback and recomputes the width and height `getDisplayWidth()` and `getDisplayHeight()` report. `setFlipMode()` (`u8x8_display.c`) is a controller command instead, 180° only, applying the controller's own column offset (for the SSD1322, `u8x8_d_ssd1322.c`), and changes no dimension. U8G2GL emits the rotation the board constructs with; a firmware's own `setFlipMode()` at runtime is a controller-level flip on top of it, which U8G2GL neither sees nor needs to.

### 5.2 The Display Catalogue

Per **[D-14]** the catalogue is generated from U8G2's source. It is shipped as a **machine-readable data file, not merely a CLI feature** — the CLI is one consumer, a skill is another, an agent is a third. Anything that can read JSON can query it without going through a command line.

*Rationale:* §1.2 makes AI-assisted authoring the primary thesis. A tool whose knowledge is reachable only through fixed CLI flags forces every consumer to shell out and scrape text, and limits them to the questions the flags anticipated. Publishing the catalogue as data means a consumer can ask questions the CLI author never thought of.

#### Record schema

Every field is derived from U8G2's own tables — nothing is hand-entered:

```json
{
  "setup": "U8G2_SSD1306_128X64_NONAME_F_HW_I2C",
  "controller": "SSD1306",
  "variant": ["NONAME"],
  "width": 128, "height": 64,
  "tiles": { "w": 16, "h": 8 },
  "framebuffer_bytes": 1024,
  "bus": {
    "family": "i2c", "wiring": "hardware", "raw": "HW_I2C",
    "pins": [{ "name": "reset", "optional": true }, { "name": "clock", "optional": true }, { "name": "data", "optional": true }]
  },
  "x_offset": { "default": 0, "flipmode": 0 },
  "driver": "u8x8_d_ssd1306_128x64_noname"
}
```

`bus.pins` lists the constructor's pin parameters in U8G2's order, without the leading `rotation`, read from `U8g2lib.h` when the catalogue is built; `optional` marks a parameter U8G2 defaults to `U8X8_PIN_NONE`. U8G2GL never knows a pin's value ([D-22]); the list exists so the constructor snippet (§16) can name every argument, and a constructor of any other shape fails the catalogue build rather than being skipped.

`framebuffer_bytes` is exact, taken from the buffer allocator (`u8g2_m_16_8_f` → 16×8 tiles × 8 = 1024), not estimated. Across the catalogue these range from **8 bytes to 25,600 bytes** (80×40 tiles, a 640×320 panel) over 73 distinct sizes — a 3200× spread, which is why the figure has to be reported rather than assumed.

The 13 bus suffixes U8G2 writes normalise to three families. A constructor with no bus suffix (six parallel displays, such as `U8G2_KS0108_128X64_F`) gets the raw label `PARALLEL` from the catalogue builder, not from U8G2, so the catalogue's `bus.raw` has 14 values:

| Family | Raw suffixes |
|---|---|
| `spi` | `4W_HW_SPI`, `4W_SW_SPI`, `2ND_4W_HW_SPI`, `3W_HW_SPI`, `3W_SW_SPI`, `HW_SPI`, `SW_SPI`, `2ND_HW_SPI` |
| `i2c` | `HW_I2C`, `SW_I2C`, `2ND_HW_I2C` |
| `parallel` | `6800`, `8080`, and `PARALLEL` for the bus-less classes |

#### Query modes

The catalogue supports several distinct questions. These are modes of one index, not separate tools, and each accepts `--json`:

**(a) Identify — "I have this device."**

```bash
u8g2gl find "1.3 inch SH1106 128x64 i2c"
u8g2gl find ERC12864
```

Free text matched across controller, geometry, vendor and part-number tokens. Answers *is it supported*, *what do I write*, and *what does it cost me*.

**(b) Source — "What should I buy?"**

Constraint-driven selection, ranked. This is a different question from (a): the user has requirements, not a device.

```bash
u8g2gl find --min-width 128 --height 64 --bus i2c --fits esp32dev
u8g2gl find --max-framebuffer 2048 --controller-family ssd13xx
```

`--fits <target>` is the load-bearing one, and it encodes the judgement in §18 rather than making the user do arithmetic:

```
$ u8g2gl find --min-width 240 --fits esp32dev

  U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI     256x64    2.0 KB   comfortable
  U8G2_ST7586S_S028HN118A_F_8080          240x160   4.8 KB   comfortable
  U8G2_SSD1329_128X96_NONAME_F_4W_HW_SPI  128x96    1.5 KB   comfortable
  U8G2_LS027B7DH01_400X240_F_4W_HW_SPI    400x240  12.0 KB   significant
  U8G2_ST75640_640X320_F_8080             640x320  25.0 KB   check headroom

  Classification is framebuffer vs. what a bare ESP32 can spare alongside
  WiFi and TLS. Note that PSRAM does not help here — the framebuffer must
  stay in internal SRAM.
```

**(c) Compare — "which of these variants?"** Tabulates candidates with only the differing fields, which is the useful view when disambiguating `NONAME` vs `VCOMH0` vs a vendor variant.

**(d) Enumerate — the whole catalogue**, for a skill or agent to index locally: `u8g2gl catalogue --json`.

**(e) One display — "what does my board write?"** `u8g2gl display <setup>` prints one record, with the pins its constructor takes; `--snippet` prints the board-side constructor code for it (§16). An unknown setup exits 1 naming the nearest catalogued setups, and a page-mode one its full-buffer twin.

#### Mode (a) in detail — variant disambiguation and useful failure


Nobody knows 1631 constructor names. The real task is the opposite of browsing a list: **the user is holding a physical module, or looking at a product listing, and needs to know whether it is supported and what to write.** `u8g2gl find` is built for that direction.

```bash
u8g2gl find "1.3 inch SH1106 128x64 i2c"    # from a product listing
u8g2gl find ERC12864                        # from a part number
u8g2gl find "adafruit 128x32 oled"          # from a vendor name
u8g2gl find --controller SSD1309 --width 128 --bus spi   # structured, when known
```

Free text is matched across every token U8G2's own vocabulary provides, which is richer than it first appears. Of 95 distinct variant tokens in the constructor names, most are exactly what a listing gives you:

| Token kind | Examples |
|---|---|
| Vendor | `ADAFRUIT`, `WINSTAR`, `NHD` (Newhaven), `SEEED`, `PIMORONI`, `MIDAS`, `VISIONOX`, `UNIVISION` |
| Part number | `ERC12864`, `JLX12864`, `EA W128128`, `OS128064`, `TK078F288`, `HJR OEL1M0201` |
| Electrical variant | `NONAME`, `VCOMH0`, `ALT0`, `NONAME0`, `1F` |

A result reports what the user actually needs to act:

```
$ u8g2gl find "1.3 oled sh1106 128x64 i2c"

  U8G2_SH1106_128X64_NONAME_F_HW_I2C        128x64   I2C (hardware)
  U8G2_SH1106_128X64_NONAME_F_SW_I2C        128x64   I2C (software/bitbang)
  U8G2_SH1106_128X64_VCOMH0_F_HW_I2C        128x64   I2C (hardware)
  U8G2_SH1106_128X64_WINSTAR_F_HW_I2C       128x64   I2C (hardware)

  framebuffer: 1024 bytes (16x8 tiles)

  note: SH1106 128x64 has 4 electrical variants. NONAME suits most generic
        modules. If the display is shifted horizontally by 2px, try VCOMH0.
```

**Variant disambiguation is the point.** Choosing between `NONAME`, `VCOMH0`, `ALT0` and a vendor variant is the single hardest step for someone wiring up a generic module — they differ in initialisation sequence and column offset, and the symptom of getting it wrong (a display shifted by two pixels, or blank) is not obviously a *variant* problem. Naming the symptom in the output is worth more than listing the options.

**Saying "no" usefully matters as much as saying "yes."** Three distinct negative answers, each actionable:

| Situation | Response |
|---|---|
| Controller supported, that geometry is not | `SSD1309 is supported at 128x64, but not at 128x32. Supported: ...` |
| Controller not in U8G2 at all | `No driver for ST7567A. Closest family: ST7567 (5 variants). Check the controller marking on the module.` |
| Ambiguous free text | Ranked candidates with the discriminating attribute highlighted |

> [!NOTE]
> **[D-2] costs no hardware coverage.** All 221 display definitions in U8G2 2.36.18 have a full-buffer (`_F_`) variant — the full-buffer restriction excludes *zero* devices. It constrains RAM (the buffer must fit, §18), not which displays are supported. A page-mode constructor in `setup=` is still a generate-time error, but it is a typo to correct rather than an unsupported device, and the diagnostic names the `_F_` equivalent directly.

An unrecognised `setup` at generate time produces the same near-match suggestions (§15.1), so the user is never left holding a name that does not work with no route forward.

The catalogue behind all of this, and its query modes, are specified in §5.2.

The `schema` attribute is mandatory. The CLI refuses to generate against a schema version it does not recognise and emits a migration hint (§15.3).

The resolved `width` and `height` of the active target are exposed to XML as the built-in constants `#screen_width` and `#screen_height`, which is what makes a single screen file portable across targets (§7). Because they come from U8G2's `display_info` rather than from the project file, they are correct by construction.

#### The PSRAM interaction is a real trap for mode (b)

A reasonable-sounding plan — *"I'll buy a big display and use an S3 with PSRAM"* — does not work as expected. The framebuffer is rewritten every frame and streamed to the display, so it must live in internal SRAM; PSRAM is markedly slower over SPI/OPI and putting it there is a performance regression ([D-1]). A 25 KB framebuffer is 25 KB of *internal* RAM whether or not PSRAM is fitted.

PSRAM buys headroom for bulk data — large tables, string storage — not for the display. Any tool answering mode (b) must say this, because the assumption is natural and the disappointment is expensive.

### 5.3 `globals.xml`

```xml
<globals>
    <consts>
        <int name="header_height" value="11" />
        <int name="row_height" value="13" />
        <string name="app_name" value="Departures Board" />
    </consts>

    <subjects>
        <int name="temperature" value="0" />
        <string name="station_name" value="" max_len="48" />
        <bool name="wifi_connected" value="true" />
        <time name="system_time" />
    </subjects>

    <styles>
        <style name="header" font="small_9" draw_color="1" />
        <style name="body" font="tall_12" />
        <style name="selected" invert="true" />
    </styles>

    <fonts>
        <bdf name="small_9" src="fonts/custom_9px.bdf" range="0x20-0x7F" />
        <bdf name="tall_12" src="fonts/custom_12px.bdf" range="0x20-0x7F" />
        <bdf name="clock_small_7" src="fonts/clock_7px.bdf" range="0x30-0x3A" />
        <bdf name="weather_icons_11" src="fonts/weather_11px.bdf" range="0xE000-0xE01F" />
        <builtin name="u8g2_font_6x10_mr" />
    </fonts>

    <images>
        <xbm name="icon_wifi" src="assets/wifi.xbm" />
        <xbm name="icon_battery" src="assets/battery.xbm" />
        <convert name="logo" src="assets/logo.png"
                 width="32" height="32" mode="threshold" threshold="128" />
    </images>
</globals>
```

Note `max_len` on string subjects: the framework owns the storage (§8.2), so the capacity must be declared. It defaults to 32 and is reported in the memory budget.

**Each section is written once** (CLI 0.47.19). A second `<consts>`, `<subjects>`, `<styles>`, `<fonts>` or `<images>` is `U8G2GL_DUPLICATE_SECTION`, an **error** at the second one that says which line the first is on. The items of both stay in the model, so nothing that refers to them is reported as unknown. Before, the last one silently replaced the others. The same rule holds wherever a parser read one of several: `<display>` and `<output>` in `u8g2gl.xml` (§5.1), a screen's `<styles>`, `<view>` and `<focus_ring>` (which goes inside the view), and a widget manifest's `<api>`, `<view>` and `<focus_ring>`. `<targets>` is not among them, because the targets of every one are read. An empty `globals.xml` is reported as an empty screen file is; a project with no `globals.xml` is valid.

### 5.4 Screen Files

```xml
<!-- screens/screen_home.xml -->
<screen name="home">
    <styles>
        <style name="footer" font="small_9" />
    </styles>

    <view>
        <status_bar x="0" y="0" width="#screen_width" />

        <u8g2gl_hline x="0" y="11" width="#screen_width" />

        <wd_service_list name="departures"
            x="0" y="13" width="#screen_width" height="38"
            font="tall_12" max_rows="16" max_cell_chars="24"
            scroll_dwell_ms="5000" scroll_duration_ms="1000">
            <column width="24" align="left" />
            <column width="40" align="left" />
            <column width="120" align="left" />
            <column width="16" align="center" />
            <column width="55" align="right" />
        </wd_service_list>

        <u8g2gl_hline x="0" y="51" width="#screen_width" />

        <u8g2gl_scrolling_label name="messages"
            x="0" y="53" width="#screen_width" height="12"
            bind_text="service_message" font="small_9" />
    </view>
</screen>
```

`<view>` takes no explicit dimensions — it is the display, sized by the active target.

---

## 6. The Element Model

Per **[D-18]** there is one kind of thing in a U8G2GL document: an **element**.
Every element — a horizontal line, a label, a composite, a custom C++ widget —
is declared by an `<api>` manifest (§13.1) and instantiated by its tag. The
generator handles all of them the same way.

The four-tier model of earlier drafts is withdrawn. It described the generator's
*output* and leaked that into the author's vocabulary; see [D-18] for the full
reasoning.

**The canonical user widget is layout + C++** (*2026-12-06, E-5*): a `<view>`
that is its initial layout, designed on the canvas, and a C++ class that drives
that layout at run time — moving, resizing, hiding, animating and changing its
elements through the setters they already have (§6.5, *Layout + C++ widgets*).
The two other kinds are its simpler cases, each with one half left out:

| Kind | Manifest | Built from | When |
|---|---|---|---|
| **Layout + C++** | `<view>` and `extends` | the `<view>`, then its class over it | the default: a designed layout with behaviour |
| **Layout** | `<view>`, no `extends` | the `<view>` alone (§6.4) | a static assembly nothing needs to drive |
| **C++** | `extends`, no `<view>` | its class alone (§6.5) | the structure itself depends on run-time data, or the drawing is pixel arithmetic |

The designer's New widget… offers the three, layout + C++ first, and writes a
C++ kind's class as stubs that build as written (ui_spec §7.2).

### 6.1 How an element is realised

> An element gets an **object** if and only if it must remember something
> between frames, or something must hold a reference to it — a focus ring, an
> event, or a parent composite's child pointer. Otherwise it compiles to draw
> calls.

That is the whole rule. It replaces the old primitive/widget split, the six
demotion conditions, and the `animated` manifest attribute.

**The author never chooses.** A `<u8g2gl_box>` nobody binds to compiles to one
`u8g2gl_draw_box()` call and costs no RAM. The same tag with a bound `hidden`
flag compiles to a guarded call — still no object. Bind its `width` to a subject
and it stays a guarded call with an expression in it. It becomes an object only
when something must hold on to it.

**The outcome is reported, never hidden.** §18's budget and `--json` ([D-16])
state, per element, whether it became an object and why — so an author who
expects one and gets a draw call can see the reason rather than guess.

### 6.2 The drawing set

Elements that map directly onto a U8G2 call. These have no state of their own
and, in the ordinary case, no object.

| XML Tag | Attributes | Draw function |
|---|---|---|
| `<u8g2gl_hline>` | `x`, `y`, `width` | `u8g2gl_draw_hline` |
| `<u8g2gl_vline>` | `x`, `y`, `height` | `u8g2gl_draw_vline` |
| `<u8g2gl_line>` | `x1`, `y1`, `x2`, `y2` | `u8g2gl_draw_line` |
| `<u8g2gl_box>` | `x`, `y`, `width`, `height`, `filled`, `radius` | `u8g2gl_draw_box` |
| `<u8g2gl_circle>` | `x`, `y`, `radius`, `filled`, `segments` | `u8g2gl_draw_circle` |
| `<u8g2gl_ellipse>` | `x`, `y`, `rx`, `ry`, `filled`, `segments` | `u8g2gl_draw_ellipse` |
| `<u8g2gl_arc>` | `x`, `y`, `radius`, `start_angle`, `end_angle`, `arc_width` | `u8g2gl_draw_arc` |
| `<u8g2gl_triangle>` | `x0`,`y0`,`x1`,`y1`,`x2`,`y2`, `filled` | `u8g2gl_draw_triangle` |
| `<u8g2gl_polygon>` | `x`, `y`, `points`, `filled` (schema 1.1) | `u8g2gl_draw_polygon` |
| `<u8g2gl_pixel>` | `x`, `y` | `u8g2gl_draw_pixel` |

**`filled` starts as U8g2's own command of that name does.** `drawBox()` and
`drawTriangle()` fill; `drawCircle()` and `drawEllipse()` draw an outline, and
have filled partners of other names. So a box, a triangle and a polygon start filled, and a
circle and an ellipse do not. The two defaults differ on purpose, for a reader
who knows U8g2, and they are fixed: changing one would redraw every shape that
leaves `filled` out.

**These are free functions in the runtime, not classes** ([D-18]). Generated
firmware calls them directly; the editor target's draw-by-name table calls the
same functions. One implementation serves both, which is what [D-9] requires —
a per-primitive class would have needed the editor path anyway and given two
code paths through it.

Adding a drawing element is therefore a manifest entry plus a small free
function. No class, no release, no runtime cost.

**They are bindable like anything else.** Hiding a separator on a flag, or
driving a box's width from a subject, needs no widget:

```xml
<u8g2gl_box name="level_bar" x="4" y="20" height="6" bind_width="level" />
<u8g2gl_hline name="sep" x="0" y="11" width="#screen_width">
    <bind_flag_if_eq subject="compact_mode" ref_value="true" flag="hidden" />
</u8g2gl_hline>
```

**Coordinate convention.** All rectangular elements use `x`, `y`, `width`,
`height` where `x`/`y` is the top-left pixel and the element occupies
`x .. x+width-1` inclusive. v0.1's `<u8g2gl_line x1="0" x2="256">` on a 256-wide
display was off by one and mixed two coordinate conventions in one schema;
splitting axis-aligned lines into `<u8g2gl_hline>`/`<u8g2gl_vline>` fixes both,
and matches the U8G2 API those cases actually compile to. Only genuinely
diagonal lines use the two-point form.

**The arc's angle convention.** `start_angle` and `end_angle` are whole
degrees, **0 at 3 o'clock, increasing clockwise**, as in LVGL and SVG, so 90 is
straight down (the display's y grows downwards). The arc is drawn clockwise from
`start_angle` to `end_angle`; both default to a whole ring (0 → 360). Each must
be within 0–360 when written as a literal (`U8G2GL_OUT_OF_BOUNDS` otherwise).
A sweep of 360 or more draws the whole ring; otherwise both angles are taken
modulo 360, so 135 → 45 sweeps over the top, and equal angles draw nothing.
U8G2's own `drawArc` counts 0–255 per turn anticlockwise; the runtime converts,
rounding each angle to U8G2's nearest step, so a sweep shorter than one step
(about 1.4°) draws nothing. `arc_width` (default 1) is the thickness inward from
`radius`, drawn as concentric rings of radius, radius − 1, …, which U8G2's
Andres circle tiles without holes; it must be at least 1 and at most the radius.
A whole ring is U8G2's full `drawArc`, not `drawCircle`: the two rasterise
differently at most radii. The angles are bindable (`bind_start_angle`,
`bind_end_angle`), which makes a gauge with no widget:

```xml
<u8g2gl_arc name="gauge" x="64" y="40" radius="20" arc_width="3"
            start_angle="135" end_angle="45" />
<u8g2gl_arc name="level" x="64" y="40" radius="16" start_angle="135"
            bind_end_angle="level_angle" />
```

**The polygon's corners** (*2.3, schema 1.1*). `points` lists 3 to 64 corners in
order, each as `x,y`, separated by spaces or commas as in SVG, in whole pixels
from the element's `x` and `y`. It is a prop type of its own, `points`: no
expression, constant or binding goes in it, so the corners are known at build
time, and `x` and `y`, which take all three, move the shape. A mistake in the
list is `U8G2GL_TYPE_MISMATCH`, and a corner off the display is reported by its
number in the list. The generator writes the corners beside the call, as a
`static constexpr u8g2gl_point points[]`: 4 bytes each in flash, no RAM and no
object.

Any shape is filled, dents and crossings included, by the even-odd rule: a part
enclosed twice is left empty. U8g2's own `drawPolygon` fills only shapes without
dents and keeps its corners in RAM, so the runtime has its own routine. The fill
includes the outline, so `filled` never changes a shape's extent, and `xor`
inverts each pixel once.

```xml
<u8g2gl_polygon name="arrow" x="8" y="4" points="0,0 20,10 0,20 6,10" />
```

**`<u8g2gl_text>` does not exist.** It duplicated `<u8g2gl_label>` with a
literal `text` attribute. A label that nothing refers to compiles to `setFont` +
`drawStr` under §6.1's rule, so the optimisation happens without a second tag
for authors to choose between. Under the old §13.5 this promise was unkept —
see §13.5 for why.

### 6.3 Framework elements with state

These ship with the framework, hold state between frames, and therefore always
become objects. The user configures them in XML; the framework implements the
C++.

| XML Tag | Description | Key Properties |
|---|---|---|
| `<u8g2gl_label>` | Text with alignment and overflow handling | `text`, `bind_text`, `bind_text_fmt`, `font`, `align`, `valign`, `long_mode`, `scroll_px_per_sec`, `initial_delay_ms`, `static_dwell_ms` |
| `<u8g2gl_xbm>` | Monochrome bitmap | `src`, `bitmap_mode` |
| `<u8g2gl_glyph>` | Single glyph from an icon font, fixed or chosen from a table by an index | `glyph`, `glyphs`, `index`, `bind_index`, `font`, `align`, `valign` |
| `<u8g2gl_progress_bar>` | Animated progress indicator, as a percentage or in a range (schema 1.1) | `value`, `bind_value`, `min_value`, `max_value`, `fill_style`, `border`, `show_percent_text`, `animate_duration_ms` |
| `<u8g2gl_gauge>` | A value on a dial: a needle over ticks, or an arc that fills (schema 1.1) | `gauge_style`, `value`, `bind_value`, `min_value`, `max_value`, `start_angle`, `end_angle`, `ticks`, `major_every`, `arc_width`, `track` |
| `<u8g2gl_chart>` | A series as a line, bars, or a trace that overwrites itself, on a fixed or an automatic scale (schema 1.2) | `type`, `bind_series`, `scale`, `min_value`, `max_value`, `smallest_range`, `show_range`, `decimals`, `font`, `grid_lines`, `bar_gap`, `peaks`, `peak_fall_px_per_sec` |
| `<u8g2gl_battery>` | A battery that fills pixel by pixel, lying or standing, with a mark when it is low, charging or not known (schema 1.2) | `value`, `bind_value`, `charging`, `bind_charging`, `low_value`, `orientation` |
| `<u8g2gl_signal>` | A signal's strength in four steps, as a fan or as bars. A bound one changes its step only a quarter of a step past the line; with a range below zero, 0 or more is not known (schema 1.2) | `type`, `value`, `bind_value`, `min_value`, `max_value` |
| `<u8g2gl_page_dots>` | A dot for each page, with the current one filled. It takes no input (schema 1.2) | `count`, `value`, `bind_value` |
| `<u8g2gl_spinner>` | Turns while something is happening, as a ring of dots or an arc, in eight steps taken from the clock. It stops by itself while it cannot be seen, in a hidden container too (schema 1.2) | `type`, `turn_duration_ms` |
| `<u8g2gl_clock>` | Time display with blinking colon | `format`, `font`, `secondary_font`, `blink`, `bind_time` |
| `<u8g2gl_switch>` | Toggle indicator | `bind_value` |
| `<u8g2gl_checkbox>` | A box a press ticks and clears, with a caption (schema 1.1) | `text`, `bind_text`, `font`, `value`, `bind_value` |
| `<u8g2gl_slider>` | A track and a thumb for a value in a range, across or upright, adjusted with next and previous (schema 1.1) | `value`, `bind_value`, `min_value`, `max_value`, `step`, `orientation` |
| `<u8g2gl_spinbox>` | A number between two arrows, adjusted the same way. The designer calls it a number stepper (schema 1.1) | `value`, `bind_value`, `min_value`, `max_value`, `step`, `format`, `decimals`, `font` |
| `<u8g2gl_radio>` | One of several choices, a round mark and a caption; those bound to one subject are a group (schema 1.1) | `text`, `bind_text`, `font`, `value`, `bind_value` |
| `<u8g2gl_selector>` | One of several options at a time, between two arrows (schema 1.1) | `options`, `value`, `bind_value`, `cycle`, `font` |
| `<u8g2gl_list>` | Options in rows that scroll, written or filled by the application (schema 1.1) | `options`, `rows`, `max_len`, `value`, `bind_value`, `cycle`, `font` |
| `<u8g2gl_icon_menu>` | Options as a row of icons, images or characters of an icon font, the current one in the middle with its caption under it (schema 1.2) | `options`, `images`, `glyphs`, `icon_font`, `font`, `value`, `bind_value`, `cycle`, `dots`, `icon_gap`, `animate_duration_ms` |
| `<u8g2gl_button>` | Focusable text item | `text`, `bind_text`, `font`, `border`, `focus_style` |
| `<u8g2gl_log>` | Scrolling text console on U8G2's log engine | `font`, `columns`, `rows`, `bind_line` |

**The gauge** (*2.8, runtime 1.2.1*). One element with three styles, so that changing between them in the designer loses nothing else: `needle`, tapered with a hub, is the default; `line` is a needle one pixel wide; `arc` is a band filled from the lowest value, over a thin `track`. Its box holds the largest circle that fits inside the padding. The angles are the arc's (§6.2), 135 to 45 unless written, and two that are equal are no sweep. A size of 0 follows the dial's radius, so a small gauge and a large one can share a look. A value outside the range shows at the nearest end, the needle turns by a sine table in flash, and nothing is animated. The settings of a style not in use are kept and ignored.

**A progress bar's range** (*2.8*). `min_value` or `max_value` compiles the bar to `u8g2gl_range_bar` (a `<variant>`), 4 bytes larger. Its value is in that range, and it keeps only how far through it is, as a whole percentage rounded down: full means the highest value and nothing less. `get_value()` returns that percentage. A bar with neither is the same class, size and pixels as before.

**`<u8g2gl_scrolling_label>` is removed** ([D-19]). Overflow is a property of
the label, not a second widget:

| `long_mode` | Behaviour |
|---|---|
| `clip` | Hard clip at the widget bounds. **Default** |
| `dots` | Shorten to whole glyphs and an ellipsis, aligned |
| `scroll` | Marquee, reversing at each end |
| `scroll_circular` | Marquee, wrapping continuously |
| `wrap` | On as many lines as it needs (schema 1.1) |

**`wrap`** (*2.7, runtime 1.2.1*). A line ends at a line break in the text, or before
the word that does not fit. Spaces there are not drawn. A word wider than the label is
cut between two characters, never inside a UTF-8 one, and without a hyphen; a line holds
at least one. `line_spacing` is added between lines, and may be negative. As many whole
lines are drawn as the height holds, or `max_lines` if fewer, and never fewer than one;
when text is left over the last line is its longest start that fits with `...`, as
`dots` cuts a single line. `align` places each line and `valign` the block, by one
line's arithmetic: a wrapped label is the pixels of one label for each of its lines
(`test/test_wrapped_text.cpp`). `OVERFLOW_CHANGED` says that text started or stopped
being left over. **No text is copied and no break is stored**: they are found again as
each frame draws, so a long text takes the RAM of a short one. It is not offered with
`rotation` or `scale`.

**`rotation` and `scale`** (*2.2*), on a label and on a glyph. `rotation` is 0,
90, 180 or 270 degrees clockwise and `scale` 1 or 2; both are fixed in the
design. The box is as seen on the screen and never turned. `align`, `valign` and
`long_mode` follow the text, by the same arithmetic as level text, along and
across the box. **The rule is exact**: turned text is the level text's pixels
turned, and double-size text has each pixel as four
(`test/test_turned_text.cpp`). One difference is allowed: double-size text is
placed, and scrolls, to the screen pixel and not to the doubled one.
U8g2's own `setFontDirection()` and `drawGlyphX2()` are not used. The second
doubles each letter but not its offset from the line, and ignores the first.
Instead `u8g2gl_turn_scope` stands in for U8g2's display-rotation callback while
ordinary level text is drawn, and maps each horizontal line it receives. So the
font reader, the font modes, the colours and the clipping are U8g2's own.

`truncate` is deleted; `long_mode="clip"` is its replacement and says what it does.

**One tag, two classes** (*M-2 WO1, 2026-12-24; runtime 0.29.4, CLI 0.47.7*).
`<u8g2gl_label>` compiles to `u8g2gl_label`, which clips and shortens, or to
`u8g2gl_scroll_label`, which derives from it and adds the two marquees, its own
16 bytes of state and `SCROLL_CYCLE`. They share their measuring and drawing,
and are separate units, so a design whose labels all stay still links no
scrolling code. The generator chooses, per label:

| The label's `long_mode` | Its class |
|---|---|
| `clip`, `dots`, or not written | `u8g2gl_label` |
| `scroll`, `scroll_circular` | `u8g2gl_scroll_label` |
| Not known when generating: passed through a widget's prop, `long_mode="$mode"` | `u8g2gl_scroll_label` |

`rotation` and `scale` choose by the same rule (*2.2*): `u8g2gl_turned_label`, or
`u8g2gl_turned_scroll_label` for a label that also scrolls, each 4 bytes larger
than the class it derives from. A turned glyph is a `u8g2gl_turned_glyph`, no
larger than a glyph. `long_mode="wrap"` chooses `u8g2gl_wrap_label` (*2.7*), 4 bytes
larger than a label.

- **No class can do everything.** Wrapping goes with neither scrolling nor turning. A
  label that asks for both is `U8G2GL_OVERCONSTRAINED`, and so are the instances of a
  widget with a generated base that ask for them between them. So is `wrap` that
  arrives through a widget's prop, `long_mode="$mode"`: that label was given the class
  that scrolls, before the value was known.
- **Every place the class is named agrees**: the object, its handle in `ui.hpp`,
  the include, a layout + C++ widget's member, the budget.
- **A widget extending the label follows the same rule for its base.** With a
  `<view>`, its generated base derives from `u8g2gl_scroll_label` when any
  instance of it, or of a widget extending it, needs that. Without one, its
  author derives from the class wanted.
- **The scroll properties are unused on a label that does not scroll**, and are
  not generated for it: `u8g2gl_label` has no setter for them. For a C++ widget
  without a `<view>` they are always generated, because only its C++ says which
  class it derives from.
- **A scrolling mode on a plain label does not compile.** The scrolling modes are
  a type of their own, `u8g2gl_scroll_mode_t`, and the message names the fix. To
  turn scrolling on and off from C++, give the label a scrolling `long_mode` in
  the design, or declare a `u8g2gl_scroll_label` by hand, and call
  `set_long_mode()` with any of the four.
- **The editor build always uses `u8g2gl_turned_scroll_label`**, which there derives from
  the wrapping label too, so every mode, turn and size changes live. A scroll label that is not scrolling draws and ticks exactly as a plain
  one (`test_label_classes.cpp`, `test_label_fixture_editor.cpp`).

The choice is data ([D-17]): the label's manifest declares the second class
(§13.1, `<variant>`).

**`dots`** (*DB-2, 2026-12-11; runtime 0.21.0*). A text that fits draws as
under `clip`. A text wider than the label draws as its longest prefix of
**whole UTF-8 glyphs** whose width with `"..."` after it fits the label's
width, followed by `"..."`, and that shortened text is **aligned by `align`**
as a text that fits is: from the box's left, centred, or ending at its right.
The width is the shortened text's drawn width, the one a fitting text is
aligned by, so a glyph is never cut and nothing of a centred or right-aligned
text is lost off the left. If not even `"..."` fits, it is drawn
from the box's left and the clip cuts it. `valign`, colour, font mode and the
clip apply as in every mode. The label stays zero-copy ([D-1]): the prefix
length and the shortened width are measured once per change of text, mode,
size or binding, and each render composes the prefix and `"..."` in a bounded
buffer on its stack. The prefix is at most 64 bytes
(`U8G2GL_LABEL_DOTS_PREFIX_MAX`), enough for a 256 px label at a 4 px advance;
a box that would hold more ends its text there, and aligns what it draws.
Before 0.21.0, `dots` drew the whole text and painted `"..."` over a cleared
patch at the right edge, which could cut a glyph in half and, centred or
right-aligned, lost the text's start.

**A label measures text as it draws it** (*DB-2, runtime 0.25.0*). Every width
a label measures — overflow, the marquee's extent, alignment, and `dots`'
shortened text and its `"..."` — is the text's **drawn width**, from its origin
to its last lit column: the advances of every glyph but the last, plus the last
glyph's x offset and bitmap width, a last glyph with no bitmap (a space) counted
by its advance (`u8g2gl_text_drawn_width()`). It used to be U8G2's
`getUTF8Width()`, which adds the first glyph's left bearing a second time: in a
font whose glyphs have one, `"1 min"` in a 16 px column shortened to `"..."`
alone when `"1..."` fits. It is not the advance sum `drawUTF8()` returns either:
that counts the last glyph's trailing space, so right-aligned text would end
short of its box's last column and centred text sit left. Right-aligned text
ends on its box's last column. **Centred text centres its lit span**, from the
first glyph's left bearing to the drawn width (`u8g2gl_text_left_bearing()`,
`u8g2gl_text_centred_offset()`): the drawn width counts the bearing on the left
only, so centring by it alone would sit the ink a pixel right, where U8G2's
balanced width centres it. The spare columns are split with an odd one to the
right, as for a text with no bearing, which is placed exactly as before; a first
glyph with no bitmap has bearing 0. Fit, `dots` and right alignment use the
drawn width; left alignment uses neither. A glyph, placed as a one-character
label is, measures and centres the same way.

**Every built-in measures text so** (*F-1, runtime 0.26.0*). The measure above
is the one used by `u8g2gl_label`, `u8g2gl_glyph`, `u8g2gl_button` (its text
centred by the lit span over the whole button by default; right-aligned, ending
on the last column inside its border and padding; left-aligned, from the first
column inside them), `u8g2gl_progress_bar` (its percentage centred by the lit
span), `u8g2gl_clock`, and the editor's `measureText` (§9.6). Before 0.26.0 the
button, the bar and the clock used `getUTF8Width()`; since it is the drawn width
plus the first glyph's bearing, centring by it put the ink where the lit span
does except in a box narrower than it, where the truncating halving left the
ink a pixel right, and right-aligned text ended short of its last column by
that bearing. **The clock** keeps its fixed digit columns — each field
right-aligned in a column as wide as `getUTF8Width("00")`, a colon between
with a pixel either side — because they are columns, not ink: they do not
move as the time changes. The group they make is aligned as a label aligns
its text, measured on `"00"` rather than on the time shown: its drawn width
ends where `"00"` would end in the last column (in the seconds' font, for
`HH:MM:SS`), and its lit span starts at `"00"`'s left bearing in the hours
column. Right-aligned, `"00"` in the last column ends on the box's last
column; centred, a `00:00` sits centred. Left alignment is unchanged.

**`valign="top|center|bottom"`** (*DB-2, 2026-12-10; additive within schema
0.7*) places a label's text vertically, default `center`. The text's box is
the glyph box the label measures, ascent to descent, under the reference height
the framework establishes (every glyph of the font, §11.3), so the placement
does not move as the text changes. A label exactly as tall as the glyph box shows
every row of every glyph:

| `valign` | The glyph box |
|---|---|
| `top` | Its top at the label's top edge |
| `center` | Centred in the label's height, an odd spare row below the text. **Default** |
| `bottom` | Its bottom at the label's bottom edge |

It applies in every `long_mode`, the marquee and the ellipsis included. It is a
style property (§10), as `align` is (*DB-2 WO1e, 2026-12-11*): a `<style>` may
set it, `style_valign` overrides it inline, and the label's own `valign` wins
over both by §10's precedence. Every element takes it, as every element takes
`align`, but only labels and glyphs draw by it; others ignore it. The element's look (§10)
holds it only where it is written.

**A progress bar's `border`** (§10) is 1 by default, as a button's is, with the
fill inside it. At 0 the fill uses the whole box: a value of 100 sets every
pixel of it, the fill width scales across the full width, and a bar one or two
pixels high draws. A border of half the box or more fills it and leaves no bar.
Stipple, the percentage text (centred in the box) and the animation behave the
same at any width. The frame is square whatever the `radius`, because the fill
is. Until runtime 0.29.11 this was a switch, `frame` (*DB-2, 2026-12-10*).

**The clock binds to a wall-clock subject and schedules only its colon.** Bound
(`bind_time`) to a time subject that a `u8g2gl_wall_clock` keeps current
(§11.1), `<u8g2gl_clock>` shows each new second within a millisecond of its
boundary with no application code. Its own `tick()` handles only the blink: each
change of the time value shows the colon and restarts the 500 ms cycle, so the
colon appears with every new second instead of drifting against it, and each
toggle is due 500 ms after the previous one's due time. With the blink off it
returns no deadline at all — the wall clock's timer supplies the per-second one.
A time of `U8G2GL_TIME_UNKNOWN` renders as `--:--` (`--:--:--` in `hh_mm_ss`,
the seconds' dashes in the secondary font), in the same digit columns as a real
time so the layout does not jump when the time arrives, with a steady colon.

**The clock applies no time zone.** It shows the seconds it is given, through
`time`, `set_time()` or `bind_time`, so the firmware passes local time, daylight
saving included. The runtime converts nothing: time zones need rules and a
platform's C library, which §11.1 leaves to the host.

**The log is U8G2's log engine, drawn on demand** (*runtime 0.29.1*).
`<u8g2gl_log>` wraps U8G2's C `u8log_t`, not the `U8G2LOG` class, and never sets
its redraw callback: a write marks the element dirty, and the next render calls
`u8g2_DrawLog()` at the box's origin, in the element's font, inside its clip.
Lines append, wrap at `columns` and scroll the oldest away past `rows`; rows the
box is too short for are kept but not drawn, which the CLI cannot check without
font metrics. Its cells are `columns × rows` bytes, the generic instance buffer
of §9.7, so no log costs RAM the firmware cannot see in §18.

- **One byte is one cell.** U8G2 draws each byte as one glyph, so only ASCII and
  Latin-1 show; UTF-8 text, which a label draws, shows one wrong glyph per byte.
- **Use a fixed-width font.** `u8g2_DrawLog()` steps each glyph by its own
  width, so a proportional font misaligns the columns. The manifest marks `font`
  `fixed_width="true"`, and the validator warns
  (`U8G2GL_PROPORTIONAL_FONT`) for a U8G2 built-in whose characters differ in
  width. *2026-12-31:* they are measured (`u8g2-font-widths.json`), not read from
  the name's mode letter, `m` or `8`, which 469 fixed-width fonts lack. A `<bdf>`
  font is never warned, since it is not measured.
- **`bind_line`** appends each new value of a string subject as a line. The
  value it holds when bound is not logged, and a repeat adds none, because a
  string subject notifies only on a change (call `notify()` to log a repeat).
  The newline is written before each line but the first: since U8G2 2.36 a
  newline on the last row scrolls at once, so writing it after would show at
  most `rows − 1` lines.
- **From C++**, `write()`, `print()`, `println()` and a bounded `printf()` with
  no heap (`U8G2GL_LOG_PRINTF_MAX`, 64 bytes). On a real Arduino the log is a
  `Print`, so every `Print` overload works; in the editor and host builds it has
  its own overloads.

**All time-valued properties carry a `_ms` suffix and are milliseconds. All rate
properties name their unit.** v0.1 had `scroll_speed="25"` documented as
frames-per-second in one document, unitless in another, and implemented as
pixels-per-40ms in the prototype. `scroll_px_per_sec` cannot be misread.

**Framework elements are declared exactly as user ones are.** Each ships a
`<widget>` manifest with an `<api>` block ([D-17], §13.1) alongside its
implementation — `u8g2gl_label.xml` beside `u8g2gl_label.h`. The table above is
documentation of those manifests, not a separate hardcoded list inside the
generator.

### 6.4 Composites — an element with a `<view>`

A user-authored element whose body is a `<view>` of other elements. No C++.

```xml
<!-- widgets/status_bar/status_bar.xml -->
<widget name="status_bar">
    <api>
        <prop name="title_subject" type="subject" default="station_name" />
        <prop name="wifi_subject"  type="subject" default="wifi_connected" />
        <prop name="font"          type="font"    default="small_9" />
    </api>

    <view>
        <u8g2gl_label name="location"
            x="0" y="0" right="52" height="#parent_height"
            bind_text="$title_subject" font="$font" long_mode="scroll" />

        <u8g2gl_xbm name="wifi_icon"
            right="40" y="0" width="12" height="#parent_height"
            src="icon_wifi">
            <bind_flag_if_eq subject="$wifi_subject" ref_value="false" flag="hidden" />
        </u8g2gl_xbm>

        <u8g2gl_clock name="clock"
            right="0" y="0" width="40" height="#parent_height"
            format="hh_mm" font="clock_small_7" blink="true"
            bind_time="system_time" />
    </view>
</widget>
```

A composite **is a real container object** ([D-18]). It has bounds, so
`right="0"` and `#parent_height` inside it mean what they appear to mean; it
gets a framework clip window like any other object (§11.3); and its size is set
where it is placed:

```xml
<status_bar name="bar" x="0" y="0" width="#screen_width" height="11" />
```

Instantiating it twice yields two independent containers with distinct
identifiers (§13.4). Its children are reachable from C++ through generated typed
member pointers ([D-6]), never by name lookup.

**On `type="subject"` props.** A prop declared `type="subject"` receives the
*name* of a subject, so `bind_text="$title_subject"` means "bind to whichever
subject the caller named". This is a two-level indirection resolved statically
during generation — the emitted code binds directly to the concrete subject —
but it must be documented, and the validator must report a clear error when a
caller passes a name that is not a declared subject.

### 6.5 Custom elements — an element with C++

For custom rendering algorithms, state machines, or data structures that a
`<view>` cannot express.

```
widgets/wd_service_list/
├── wd_service_list.xml          ← API declaration (props, child elements, capacity)
├── wd_service_list.hpp          ← Public class
└── wd_service_list.cpp          ← tick/render implementation
```

```xml
<widget name="wd_service_list" extends="u8g2gl_obj">
    <api>
        <prop name="font"               type="font" />
        <prop name="max_rows"           type="int" default="16"
              help="Row capacity. Determines allocated RAM." />
        <prop name="max_cols"           type="int" default="6" />
        <prop name="max_cell_chars"     type="int" default="24"
              help="Usable characters per cell; a longer cell is truncated." />
        <prop name="scroll_dwell_ms"    type="int" default="5000" />
        <prop name="scroll_duration_ms" type="int" default="1000" />

        <element name="column" access="add_column" help="One column, left to right.">
            <arg name="width" type="int" />
            <arg name="align" type="enum" values="left,center,right"
                 emit="U8G2GL_ALIGN_{VALUE^^}" />
        </element>

        <data name="rows" access="add_row" capacity="max_rows" help="One departure per row.">
            <field name="cells" type="string" repeat="max_cols" max_len="max_cell_chars" />
        </data>
    </api>
</widget>
```

#### Static children: `<element>`

An `<element>` declares a child the widget takes in the screen XML as
configuration of itself, a **static child**: the `<column>`s of §5.4's service
list. A static child is not an element. It has no name and no geometry, never
joins the element tree, and costs no object; at construction the generated init
calls the declared `access` method once per child, in document order, after the
widget's setters, with one argument per `<arg>` in declaration order
(`ui_obj_departures.add_column(24, U8G2GL_ALIGN_LEFT)`). An enum argument is
spelled through its `emit=` pattern exactly as a setter's value is.

- *Arguments.* An `<arg>` is `int`, `bool`, `string` or `enum` (an enum lists
  `values`, and may give `emit`): what a literal in the screen XML can be. Every
  argument is required, because the method takes every one; an unknown
  attribute, a missing argument and a value of the wrong type are errors at the
  child, and an unknown child of a widget that declares static children is an
  error naming the ones it takes. A static child is the widget's own: `<element>`
  is not inherited through `extends`.
- *Where.* An `<element>` belongs only to a manifest with a C++ class of its
  own: a C++-only widget or a layout + C++ widget, never a layout-only widget or
  a drawing element (the same test as a `<data>`'s); its `access` must be a C++
  identifier. *2026-12-12 (DB-2 A12):* a layout + C++ widget's instance gets
  exactly what a C++-only widget's does (one access call per child, the scene's
  calls, the editor's add-by-name entry), and its calls are made in init's
  "properties" step, after its setters and before its `<data>` rows and
  `on_view_ready()`, so the class has them from that hook on. Its `<view>`'s
  elements are configured after its calls, so a layout the class derives from
  them is applied in `on_view_ready()`.
- *Parsing.* Only a manifest can say that `<column>` is a static child, so every
  loader parses the manifests before the screens and passes their `<element>`
  names to the screen parser (the CLI's `loadProject()` and `--fix-names`, the
  designer's project model, which re-parses screens when a manifest's
  `<element>` list changes). Without them, a `<column>` would be an unnamed
  element. A name is never generated for a static child.
- *Both targets.* The editor builds the same calls through the registry's
  add-by-name entry (§13.7), and the property panel lists the children as a table
  (ui_spec §9.5).

#### Run-time data: `<data>` (schema 0.7)

A `<data>` declares the rows the widget takes **at run time** through its own
hand-written ingestion API, §9.2's `begin()`, the `access` method once per row,
`commit()` (`begin` and `commit` are not declared). One `<field>` per argument of
the access method, in its parameter order:

| `<field>` | Takes | Passed to the method as |
|---|---|---|
| `type="int"` | `min`, `max` | `int32_t` |
| `type="bool"` | — | `bool` |
| `type="string"` | `max_len`: bytes of text, as a string subject's | `const char*` |
| `type="enum"` | `values` | `const char*`: the text, which the widget interprets |
| `repeat="N"` on a string field | — | `const char* const*` and `size_t`: the array and its count |

`capacity`, `repeat` and `max_len` are each an int literal or the name of an int
`<prop>` of the same widget, so the capacity an instance declares
(`max_rows="10"`) is the one the RAM budget reports. A widget may declare more than
one `<data>`. A `<data>` belongs only to a manifest with a C++ class of its own:
a C++-only widget or a layout + C++ widget, never a layout-only widget or a
drawing element; its `access` must be a C++ identifier. *2026-12-12 (DB-2
A10):* a layout + C++ widget's instance gets exactly what a C++-only widget's
does (storage, facade, `attach_rows()`, the editor's fill entry), and its rows
are attached in init's "properties" step, after its setters and before
`on_view_ready()`, so the class can use them from that hook on.
Each rule is reported at the attribute at fault as
`U8G2GL_INVALID_DATA_DECLARATION` (§15.3).

**The row encoding.** A `<data>`'s row has a fixed byte layout, derived from its
`<field>`s alone, in declaration order, each repeated `repeat` times (once when
absent), its repeats contiguous:

| `<field>` | Bytes per repeat | Aligned to |
|---|---|---|
| `type="string"` | `max_len + 1`, NUL-terminated, `max_len` resolved per instance | 1 |
| `type="int"` | 4: an `int32_t` | 4 |
| `type="bool"` | 1 | 1 |
| `type="enum"` | 1: the value's index in `values` | 1 |

The row is padded to 4 bytes. The service list above, with its defaults, is six
cells of 25 bytes: 150, padded to a 152-byte row. The train formation's
carriage is `number` at 0, `class_type` at 4, `wheelchair` and `bike` at 5 and 6,
`loading_pct` aligned to 8: a 12-byte row. Because the layout follows from the
manifest, the generator knows it exactly without assuming anything about a
class's `sizeof` (§13.7). A `string` field with no `max_len`, a `<data>` with no
`capacity`, or a count naming a prop the instance leaves unset with no default
cannot be stored, and is `U8G2GL_UNSIZED_DATA`: a warning in `validate`, an
error in `generate`, naming the widget, the `<data>` and the field.

**The storage is the framework's** ([Q-19], closed by PR-08). A collection widget
declares no row arrays of its own. The generator allocates one buffer per
instance per `<data>`, capacity × row bytes from that instance's props, and
hands it to the widget at init, after its setters and static children, through
`u8g2gl_obj::attach_rows(index, rows)` — `index` the `<data>`'s declaration
index, `rows` a `u8g2gl_rows`, a non-owning view over the buffer and its
generated `constexpr` layout, with a typed accessor per field and repeat index
and the capacity in rows. The default `attach_rows()` does nothing. A widget
keeps the view, writes rows in place from its access method and publishes the
count at `commit()`; with no view attached its capacity is 0 and its access
method returns `false`. The editor target allocates the same size when it
builds the instance, from the layout the scene carries, and frees it with the
scene, so both targets size from one layout. Both departures widgets are
written this way.

**The handle and the facade.** Every named object a screen writes gets a handle
in `ui.hpp`, `extern wd_service_list& ui_departures_services;` (§9.2, §13.7), and
each `<data>` on each instance a generated collection facade,
`ui_departures_services_rows`, whose typed `add_row()` takes the fields above in
declaration order. An application fills a collection through the facade, never
by reaching for the object.

The fields are also what lets the designer fill a widget by name with sample
rows (§9.4, ui_spec §11), and what the editor build checks against the C++: the
generated registry `static_assert`s that the declared fields can call the
access method, so a manifest out of step with its widget fails the editor
build, naming the widget and the data.

**An element may have a `<view>`, C++, or both.** A widget that declares both
gets its children built from the `<view>` and its behaviour from its class:
the canonical widget (§6), described next.

#### Layout + C++ widgets

*2026-12-06 (E-5).* A manifest with both a `<view>` and `extends` is a
**layout + C++** widget. The worked example is
[`wd_status_bar`](../cli/test/fixtures/status-bar-project/widgets/wd_status_bar/):
a title, a Wi-Fi icon and a clock laid out on the canvas, and a class that,
while the device is offline, hides the icon and slides the title into its place.

```xml
<widget name="wd_status_bar" extends="u8g2gl_obj">
    <api label="Status bar" />
    <view>
        <u8g2gl_glyph name="wifi" x="0" y="1" width="8" height="8"
                      font="u8g2_font_open_iconic_embedded_1x_t" glyph="80" />
        <u8g2gl_label name="title" x="10" y="0" width="70" height="10"
                      font="u8g2_font_6x10_mr" text="Home" />
        <u8g2gl_clock name="time_of_day" right="0" y="0" width="30" height="10"
                      font="u8g2_font_6x10_mr" format="hh_mm" />
    </view>
</widget>
```

**The generated base class.** For each such widget the generator writes
`<name>_view.hpp` into `generated/`, a class `<name>_view` deriving from the
class `extends` names, with one **protected typed member** per named element of
the `<view>` that has a class — `u8g2gl_label* title`, and for a nested widget
its own class, `wd_meter* inner` — nested elements included, in document order.
The author's class derives from it (`class wd_status_bar : public
wd_status_bar_view`) and reaches its elements by those names, never by a lookup
([D-6]). The base is rewritten on every build, so an element added to the
`<view>` is a member at once, and one renamed or removed fails the C++ build at
the line that uses it. A drawing element (§6.2) has no object and so **no
member**, named or not: `<u8g2gl_hline name="rule">` in a `<view>` is drawn,
but the class cannot reach it. An element the class must move or hide is given a
class-backed tag (a box drawn as an `u8g2gl_obj` with a border, say). The name
`<name>_view` is reserved by the widget: another element so named is
`U8G2GL_GENERATED_NAME_COLLISION`.

**Construction order.** Generated init, per instance:

1. constructs the widget's object and every element of its `<view>` as objects;
   the members are **null while the widget's constructor runs**, so a
   constructor must not touch them;
2. hands the widget its elements (`u8g2gl_attach_view()`, generated; never
   called by hand), before anything is configured, so the widget's own setters
   may already reach them;
3. configures the widget, then each element, with its designed geometry and
   properties, as for a layout widget; the widget's own configuration is its
   geometry, its setters, its static children (one `access` call per child,
   §6.5's `<element>`), then each `<data>`'s rows (`attach_rows()`, §6.5's
   run-time data), so the calls are made and the rows attached before the
   next step;
4. calls **`on_view_ready()`** last, once the whole of init is done: the first
   point at which the class may change its elements from the designed state.
   A layout + C++ widget nested in another is ready before its container.

`on_view_ready()` is a virtual of `u8g2gl_obj` (default: nothing), declared
there rather than on each generated base so the editor host, which builds
objects by class name, can call it through any `u8g2gl_obj*`. It adds a vtable
slot and no per-object bytes.

**Its props.** A layout + C++ widget is both kinds at once ([D-18]: one
vocabulary), so its own `<api>` props follow both rules. A `$name` in its
`<view>` is substituted, as for a layout widget (§6.4). A prop that declares
`setter=` also has its setter called on the class, as for a C++ widget, in
step 3: after `u8g2gl_attach_view()` and before `on_view_ready()`, so the class
sees the value when the hook runs. A prop may do both. A prop that declares no
`setter=` gets none invented: it is a template parameter only. As for any
setter, a value the author leaves at the default is not restated, so the
class's own initial state must be the manifest's default. The elements are not
yet configured when the setter runs, so a setter that changes them stores the
value and applies it from `on_view_ready()`, as the status bar's
`set_connected()` does. On the editor target the registry gives the class a
set-by-name thunk per setter prop, as for any classed element, and the host
calls them in the same order. The canvas's Layout only builds the widget as
the class it extends, which has no such setters, so it calls none of them:
the scene lists them in the widget's `view` for that reason.

**Its bindings.** A prop with a setter may also be bound, with no C++ for the
binding: `<bind name="bind_signal" type="int" prop="signal"/>` in the `<api>`
makes the generator write `bind_signal()` and its observer into the generated
base, and the observer calls `set_signal()` on the class with the subject's
value (§13.1). Init registers it with every other binding, after step 3 and
before step 4, so its first call reaches a configured view. Layout only binds
none of the class's own bindings, for the same reason it calls none of its
setters; the scene lists them in the widget's `view` too.

**Run-time geometry.** The class moves and resizes its elements with their own
setters (`set_x`, `set_coords`, `set_hidden`, …), from `on_view_ready()`,
`tick()`, or a method the application calls. Element coordinates are
stored absolute, as for every object, and moving an element moves everything
inside it (§7.1): a class that slides a container of its `<view>` moves only
the container, and its objects and its drawn elements keep their places in it.
From init, `tick()` and the collection facades this holds whichever screen is
shown, because each opens its screen's tree. A method the application calls by
hand on a widget of a screen that is not shown moves the container alone,
unless the application opens that screen's scope for the call
(`u8g2gl_event_scope`) or the move is made in `tick()` (§7.1).
Anchors stay build-time ([D-7]): a `right="0"`
is resolved once, against the designed size. A widget whose elements must
follow its own size at run time overrides **`on_size_changed()`**, which runs
whenever the widget is resized, including once during init, while the members
are set but the elements not yet configured — so it checks them for null and
expects init to apply the designed geometry after it.

**Both targets, and the canvas.** The editor target builds the same widget with
its class and the same generated base: its registry entry hands the members
over by tag and the scene records each widget's members and the screen's
ready order, so the canvas draws the `<view>` with the class running, as the
device does, and Run checks it at parity. The canvas's **Layout only** toggle
draws the `<view>` alone (ui_spec §7.2).

**The budget cost.** Every member is an **object** whatever its tag
(realisation reason `typed_child_pointer`, §13.5): a label that would otherwise
compile to draw calls costs its object. The base class adds one pointer per
member to the widget's own object (4 bytes each on a 32-bit target). The budget
report names each such element and why.

**Where the line actually falls.** A `<view>` is a *static* structure: the
generator resolves it at build time, so it can express "three carriages" but not
"N carriages". Reach for C++ when the structure itself depends on runtime data —
a variable row count, a mode machine, content-dependent sizing — or when the
drawing is pixel arithmetic rather than composition. That is a sharper line than
"custom pixel math", and it is testable.

**The `<api>` block is also the generator's manifest** ([D-17], §13.1). It is
the single declaration of what the element accepts: the schema validates against
it, the generator emits setter calls from it, and diagnostics quote it. A custom
element is therefore a first-class citizen — adding one requires no generator
change and no framework release.

There is no `_parser.c` bridge file. v0.1 carried one over from LVGL Pro, which
needs it because LVGL Pro supports *runtime* XML loading in its editor. U8G2GL
has no runtime XML path, so the generator emits the setter calls directly and
the bridge is dead weight.

The `extends` attribute is real C++ inheritance, which is what makes
`wd_scrolling_message_pool extends u8g2gl_label` work without reimplementing
marquee rendering. Its class derives from `u8g2gl_scroll_label`, the label's
class that scrolls (§6.3).

**`extends` must name an element that has a manifest** — a built-in such as
`u8g2gl_obj` or `u8g2gl_label`, or another custom element. This matters
because the parent's `<api>` declares the properties a child inherits. It is
`u8g2gl_obj`'s manifest that tells the generator a custom element accepts `x`,
`hidden` and `font`, and that gives the editor's property panel something to show
([D-17]). A C++ class with no manifest declares no API to inherit, so the
generator could not emit its setters and the editor could not display them.
Naming such a class in `extends` is a validation error. To extend one, give it a
manifest — an `<api>` with no new props is enough.

**`extends` must name an element that has a manifest *and a class*.** A drawing
element (§6.2) has no class — it is served by free functions ([D-18]) — so
extending one is refused: the generated code would call methods on a type with
no such members. An element that wants box-like drawing has two routes, and
neither of them extends the box. Declare a drawing element of its own (`draw=`
props, no `extends`), or extend `u8g2gl_obj` and draw from your own class.

#### Child events for C++ extensions

*2026-12-12 (owner, DB-2 WO4, A8).* A C++ class can hear what happens to the
elements inside it, through one hook every element has:

```cpp
virtual bool on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event);
```

It is declared on `u8g2gl_obj` and returns `false` by default. It is a vtable
slot only: no element grows by a byte (the sizeof tests prove it, host and
wasm32). A layout + C++ widget overrides it to react — a message carousel can
change its message when the message's label ends a cycle — instead of polling
its elements every tick or asking for an XML attribute only C++ would use. The
generator's `events-project` fixture is the worked example: its `wd_ticker`
hears the cycles of a label nested in a container of its `<view>`, compiled
(`test/test_child_event_fixture.cpp`) and on the designer canvas.

**Delivery.** An event on an element is offered to that element's parent, then
the parent's parent, and so on, until a hook returns `true` or the root is
passed. The element itself is never offered its own event; a container with no
override passes it on. One protected helper, `offer_child_event()`, does the
walk, and every firing site calls it.

The hierarchy is the screen's flat object array and its `parents[]` table
([A-3]); an element holds no parent pointer. So the walk runs over the **tree
in scope**: `ui_handler()` opens a scope on the active screen around its tick
and around its render, `u8g2gl_dispatch()` and the focus calls open one on the
screen they act on, and the editor's bridge opens one on the canvas's tree. An
element's own `render_animation_update()` (the escape hatch, §11) opens the
scope already open, or the active screen. Events are therefore detected where
a scope is open — in tick, render and input, never in a setter — and an event
whose state no longer differs by the time it is detected is not fired. The
scope type, `u8g2gl_event_scope`, is framework-internal: a class handles events
and never opens one.

A handler may change state at once. During a tick or input that is ordinary;
during a render, `ui_handler()` has already cleared the screen's dirty flag
before drawing, so an element the handler marks dirty is drawn on the next
frame, and the frame in progress is never redrawn under it.

**The events.** All are values of `u8g2gl_trigger_t`, the enum the input
triggers already used, extended; the three input events keep their XML
`event_cb` triggers, and no new event has one.

| Element | Event | Fires when |
|---|---|---|
| Any element | `PRESS`, `LONG_PRESS` | A press or long press reaches it while it has focus — offered after its own response and its `event_cb` callbacks |
| Any element | `FOCUS_GAINED`, `FOCUS_LOST` | The focus ring moves onto it or off it (`set_focused()`); never for a re-focus of the same element. Leaving a screen loses its focus; entering one gains it |
| Switch | `VALUE_CHANGED` | Input toggles it — after its `event_cb` callbacks |
| Label | `SCROLL_CYCLE` | `scroll_circular` text wraps round; `scroll` text is back at its start; text that fits ends each `static_dwell_ms` (a dwell of 0 is one cycle). Every cycle; a new text, mode or size restarts the count |
| Label | `OVERFLOW_CHANGED` | Its measured text starts or stops being wider than its box, in any `long_mode`, where the measurement happens (render) |
| Progress bar | `ANIMATION_DONE` | Its animated fill reaches its target; not for an instant change (`animate_duration_ms` 0) |
| Clock | `MINUTE_CHANGED` | The minute it shows changes, including when its time first becomes known |
| Clock | `TIME_UNKNOWN` | Its known time becomes unknown (`--:--`); not repeated while it stays so |

**Each manifest declares the events its class fires** (*2026-12-22, owner, D-1
WO2b: "Add events to manifests"*), one `<event>` per event in its `<api>`, as
the name of a `u8g2gl_trigger_t` value without its `U8G2GL_TRIGGER_` prefix:

```xml
<widget name="u8g2gl_clock" extends="u8g2gl_obj">
    <api>
        <event name="minute_changed"
               help="The minute it shows changed, including when its time first became known." />
        <event name="time_unknown"
               help="Its known time became unknown (--:--); not repeated while it stays so." />
    </api>
</widget>
```

An element fires its own events and those of every element it extends, so the
press and focus events are declared once, on `u8g2gl_obj`. A declaration
documents: it generates nothing, and the generated reference
(`docs/reference/elements/`) and the designer's property panel list it. A test
(`cli/test/manifests/manifest-events.test.ts`) holds the built-ins to the
runtime both ways: every event a class fires is declared on its manifest, every
declaration is fired, and the declared names are exactly the enum.

**A custom element with C++ declares its events the same way.** Only a manifest
with a class of its own may (a layout-only widget fires nothing, so `<event>`
there is `U8G2GL_INVALID_DATA_DECLARATION`); a name the runtime does not have is
`U8G2GL_INVALID_ENUM_VALUE`, with the closest names suggested; the same event
twice is `U8G2GL_DUPLICATE_NAME`. `<event>` widened schema 0.7 before its
release, so it needed no schema bump.

**New events are added to this table and to the firing class's manifest.** The
general rule (§1.5) is to add an event only when a widget needs it; for this first set the owner chose to list
the obvious ones for the controls that exist, now, so an extension finds them
already there. An element that changes only when the application or a binding
changes it (a glyph's index, any element's visibility) has no event, because
the application already knows.

#### Fonts and images: exactly two routes

*2026-11-20 (owner, E-2k2, K5).* A widget gets a font or an image in one of two ways:

- **A prop.** A `type="font"` or `type="image"` prop. U8G2GL handles it end to end:
  the project declares it, the generator emits it, and the designer injects it
  into the editor Wasm (§9.5).
- **Owned by the widget.** A U8G2 font (`u8g2_font_…`) or the widget's own bitmap,
  named in its C++ and compiled with the widget, in the firmware and the editor
  build alike.

**Anything else is an error.** In practice that is widget source naming a generated
project symbol — `ui_font_…`, `ui_fontdata_…` or `ui_image_…` — which exists only in
one project's firmware build, and which the editor build (compiling no project font or
image) cannot link. One check (`cli/src/core/validator/widget-asset-symbols.ts`) reports
`U8G2GL_WIDGET_ASSET_SYMBOL` at the symbol, and `validate`, `generate` and the editor
build all run it, so a widget cannot pass on the device and fail only in the designer.
Comments and string literals are skipped. Application code may use the generated
symbols freely, and is never scanned.

#### What the designer's Run checks

The designer's canvas draws a custom element through the **editor target**: the
scene, the generated editor registry, and the element's own C++ compiled into the
project editor Wasm. The device runs the **firmware target**: the generated
`ui_init()` and `ui_handler()` calling the same C++. [D-9] says the two draw the
same pixels, and **Run** (⌘↵, Ctrl+Enter) checks it. It generates the firmware
target from the text the canvas shows, saved or not, compiles it with the
project's widgets, the runtime and U8G2 at `-O3`, runs the real frame loop on a
memory display at t = 0, 16, 100, 250, 500, 1000, 2000 and 5000 ms, and
compares each frame with the canvas's at the same time, pixel for pixel.

What a pass tells a widget author: the element draws identically through its
generated setters and through the editor's property thunks; its `tick()` and
`render()` produce the same frames when driven by `ui_handler()`'s dirty gating
as when the canvas redraws every frame; and the optimiser changes nothing. What
it does not: anything about a real panel, a real clock or sample data, which the
check does not use. A mismatch is a framework bug, not the author's. The
designer marks the differing pixels, shows both frames' SHA-256 hashes, and
saves a bug report (both frames as PBM, the scene, the text tested and the
versions) to attach to an issue.

Run needs the toolchain and the U8G2GL source tree, and is unavailable while the
canvas shows placeholders or the document does not parse, since there is then no
comparable frame.

#### Where the toolchain comes from

*2026-12-06 (T-1, the owner's decisions Q1a, Q2a and Q3a).* The project editor
Wasm and Run are compiled with **Emscripten 5.0.3**, pinned with its emsdk commit
in `cli/src/node/toolchain/toolchain-paths.ts`, because a widget compiled by any
other Emscripten is not the same renderer. That Emscripten is **U8G2GL's own**:
`u8g2gl toolchain install` clones emsdk at the pinned release into the user's cache
directory, checks the checkout against the pinned commit, and has emsdk install
and activate it. Nothing outside that directory is touched, and an emsdk the user
installed for something else is never modified.

**The `PATH` rule.** The managed install is the default and the only source
unless one is asked for. An `em++` on `PATH` is used only when
`--toolchain path` (on `design`, `toolchain status` and `toolchain path`) or
`U8G2GL_TOOLCHAIN=path` asks for it, and only at exactly the pinned version. There
is no fallback either way: a requested `PATH` copy that is missing or another
version selects nothing, and with the managed install missing an `em++` that
happens to be on `PATH` is reported, as ignored, and not used. So a machine with
another project's Emscripten on `PATH` builds the designer's renderer with the
compiler U8G2GL pinned, not with whatever came first. `toolchain status` names
the source it would use and why.

**Getting it.** The CLI's `toolchain install` asks first, giving the size. The
designer offers the same install where it shows placeholders (ui_spec §6, *Install
toolchain…*), behind a confirmation stating size, source and destination, and
rebuilds when it is done. The repository's own builds reach the same install
through `scripts/with-toolchain.mjs`, which runs a command in the environment the
CLI's detection selects: `npm run build:wasm` builds the framework Wasm with it,
packaging and `scripts/check-package.mjs` need no Emscripten on `PATH`, and CI
installs with `u8g2gl toolchain install --yes`, cached on the pin it reads from
the built CLI (§17.3).

#### Worked examples, built and rendered

Two custom elements exist as reference implementations, written against this
section and rendered through the Wasm harness during G-PROBE-2 (2026-10-18).
They are the answer to "how do I actually write one", and they are the shortest
route to the four things a widget author currently has to discover for
themselves — text positioned by its glyph box's top row (§11.3), declaring columns as
`<column>` static children (§6.5, schema 0.7 onwards; before it, they had to be
configured in C++), XOR for contrast, and rebuilding the Wasm target. The
departures fixture's copies (`cli/test/fixtures/departures-project/widgets/`)
also declare their `<data>`.

| Example | What it demonstrates |
|---|---|
| [`wd_service_list`](../cli/test/fixtures/departures-project/widgets/wd_service_list/) | §9's declared-capacity collection — the manifest, the `begin()`/`add_row()`/`commit()` API, its rows in the generated storage it is handed through `attach_rows()` (§9.2), no heap. (G-PROBE-2's evidence copy predates generated storage and keeps its own arrays, which [Q-19] retired) |
| [`wd_train_formation`](../cli/test/fixtures/departures-project/widgets/wd_train_formation/) | Pixel arithmetic that belongs in C++ — twelve carriages, per-carriage indicators, proportional fill gauges. The case this section's "reach for C++" rule exists for. Its carriages, too, live in generated storage |

The full screen they compose is
[`WIDGET-PATH.md`](../.agents/skills/principal-architect-workspace/g-probe2-widgets/WIDGET-PATH.md):
15 lines of XML over 808 lines of C++, with the two widgets reusable at one line
of XML per placement.

### 6.6 Naming

Framework element tags carry the `u8g2gl_` prefix ([D-12]). User element tags
are unprefixed or carry `wd_` by convention; `u8g2gl_` and `ui_` remain
reserved (§13.4). All user elements live under `widgets/`, one folder each,
whether or not they contain C++.

---

## 7. Layout & Coordinates

### 7.1 Pixel Positioning Is Primary

On a 480×320 colour TFT a 1px rounding error is invisible. On a 128×64 monochrome panel:

- Every pixel is deliberate — no anti-aliasing or sub-pixel rendering to hide error.
- Fractional distribution rounds visibly. `gap: 3` across 5 items in 64px does not divide evenly.
- Font metrics are coarse — 6px, 8px, 10px. There is no 12.5px.
- 2px of unwanted padding on an 80px-tall display is 2.5% of the screen.

Absolute positioning is therefore the model. What v0.1 got wrong was concluding that *no* positional arithmetic is acceptable.

**Children are placed relative to their container, and stay there when it moves** (*DB-2, runtime 0.25.0*). An element's `x` and `y` are written relative to its container, resolved to absolute positions at build time, and stored absolute: `get_x()` and `get_y()` are display coordinates, and no object holds a parent pointer or a relative position ([A-3]). Moving an object at run time — `set_x()`, `set_y()`, or `set_coords()` with a changed corner — moves every descendant by the same delta, objects at once and drawn elements at their next draw, so what was placed inside a container stays where it was placed. A resize (`set_width()`, `set_height()`, or `set_coords()` with the same corner) moves nothing else. The move finds the descendants in the screen's tree, `objs[]` and `parents[]` (§13.3): the tree in scope (`u8g2gl_event_scope`), otherwise the active screen. Every generated entry point that runs widget code which can move geometry opens its own screen's tree for the call — a screen's init, its `tick()`, and each collection facade's `begin()`, `add_row()` and `commit()` (§9.2) — as do `ui_handler()`'s tick and render and the editor's build, so a class that moves a container while taking rows carries its contents whether or not its screen is shown, and inside another screen's scope too, which the facade's replaces for the call and then restores. An object on neither tree moves alone, which is safe, because nothing walks a tree that isn't there. That is reached by an object built by hand in no screen, and by **a hand-written call on an object of a screen that is not shown**: a setter, or a class method that moves a container, called from application code outside that screen's scope moves the object alone and leaves its contents where they were. The caller opens the screen's scope for the call (`const u8g2gl_event_scope scope(&ui_screen_away);`), or makes the move from that screen's `tick()`. The same holds for a subject set while its screen is not shown when the binding calls a class setter that moves a container: subject setters are global and open no screen's tree. A descendant with a bound position keeps it relative to the container: the move shifts the binding's origin with it, so the next value lands inside the moved container. The shift reaches only bindings already registered; a binding registered after its container has moved takes the container's corner as it is then (§7.2). The cost is one scan of the tree, paid only on a move. It is translation, not layout ([D-7]).

### 7.2 Build-Time Layout Helpers

Per **[D-7]**, these resolve to literal integers during generation. Nothing ships to the device.

**Anchors are measured against the containing element** — the screen, or the composite an element sits inside ([D-20]). Before [D-18] a composite left no container behind, so "the parent's edge" had no referent inside one; it does now.

**Anchors.** Any element may use `right` / `bottom` instead of `x` / `y`, measured from the container's opposite edge:

```xml
<u8g2gl_clock right="0" y="0" width="40" height="11" />
<!-- On a 256-wide target the generator emits x=216; on 128-wide, x=88 -->
```

Supplying two of `{x, width, right}` determines the third. Supplying all three is a validation error.

**Anchors apply only to rectangular elements** — those whose manifest declares
`x`, `y`, `width` and `height`. A line, pixel, circle, ellipse or arc has no box for
`right`, `bottom`, `hcenter` or `vcenter` to measure against, so using an anchor
on one is a validation error. The rule reads the manifest rather than a list of
element names ([D-17]), so a custom element becomes anchorable just by declaring
those four properties. Anchor semantics for non-rectangular primitives are
deferred until a real screen needs them (§1.5).

**Every element must end up fully positioned.** If `x` or `y` can't be worked
out from what's supplied — `width` with neither `x` nor `right`, say, or a
constant that never resolves — that's a validation error, never a silent zero.

**`hcenter` and `vcenter` are booleans** — `true` or `false`, nothing else.

**Built-in constant names are reserved.** `screen_width`, `screen_height`,
`parent_width` and `parent_height` can't be declared as user constants; doing so
is an error, not a silent shadow. Constants are validated where they're declared,
not only where they're used.

**Bounds are checked for the target being generated**, not only the default
target, because a screen that fits one display can overflow another (§7.3).

**Past the panel's far edge is a warning, at the top level only** ([D-20] as
amended by DB1-GAPS Q1a). A screen's top-level element whose box, or what it
draws, runs past the display's right or bottom edge is `U8G2GL_OFF_PANEL`, a
warning: it keeps its declared size and draws only its part on the panel.
Before the display's origin, a negative size, or past a parent container's
edge is still `U8G2GL_OUT_OF_BOUNDS`, an error.

**Elements that aren't rectangles are bounds-checked by what they actually
draw**: a pixel by its 1×1 box, a line by the box around its endpoints, a
triangle or polygon by the box around its vertices, a circle or ellipse by the box
around the segments it draws, and an arc by the box around the pixels its sweep
draws. Checking a partial arc against its whole circle would reject valid
designs, such as a quarter-circle corner at the edge of the display, where every
pixel drawn is inside it.

**An arc's box is U8G2's, pixel for pixel.** The resolver ports U8G2's
`u8g2_draw_arc` to integers (the arctan approximation's unsigned arithmetic
included) and takes the union of the rings `arc_width` draws, so the box is
exactly what the panel lights; a committed table of real-U8G2 boxes over a grid
of radii, widths and angles holds the port to it. The rule is keyed by the
manifest's `start_angle` and `end_angle` attributes, not by the tag ([D-17]). An
angle or a thickness that is bound, or not a resolved literal, is measured as
the whole circle, because any sweep may be drawn at run time; an empty sweep
draws nothing and has no box.

**Bound coordinates are container-relative, like literal ones.** `bind_x="offset"`
on a child of a container at x=40 puts the child at 40 + offset. The origin is
the container's position, resolved at build time, and it moves when the
container moves (§7.1): an object child's binding origin is shifted with it
whenever the move carries the child (on a screen that is not shown, only inside
that screen's scope, §7.1), and a drawn element's bound position is added to the
container's current corner when it is drawn (§13.5). This needs no runtime layout ([D-7], [D-20]).

**A container whose own position is bound may have children** (*F-1, CLI 0.41.0, closing Q-16*). Its children are placed relative to it, as in any container, and follow it when the binding moves it: a move carries every descendant by the same delta (§7.1), objects at once and drawn elements at their next draw (§13.5). The container's size is fixed, so anchored and centred children resolve once against it at build time, as anywhere else. A bound axis written with no literal is built at 0 — the object's rectangle passes it as 0 — and its children are placed against that 0; the binding registers last in init (§13.7) and moves the container to the subject's value, carrying them. A composite instance counts as a container: its view's elements are its children. **A child whose own position is bound, inside a container bound on the same axis**, takes its origin from its container's corner as it is when the binding registers, not from the designed corner: init registers bindings in document order (§13.7), so the outer binding has already moved the container, and that move could not shift an origin not yet registered (§7.1). The generator spells it `bind_x(&ui_subject_s, ui_obj_panel.get_x())`, the nearest container's corner, which holds every move made above it, so it is right at any depth; the editor scene (format 8) gives the binding `container` and `axis` in place of `origin`, and the canvas reads the same corner. Every other position binding keeps its literal origin. What still holds is the bound-**size** rule (§8.4): a container whose width or height is bound may not have anchor-positioned children, because they would need re-resolving whenever the binding changed, which is reflow. Until F-1 a bound position with children was an error, `U8G2GL_BOUND_POSITION_HAS_CHILDREN`; that code is retired, reserved and never emitted. This accepts more of schema 0.7's existing vocabulary and changes the meaning of nothing already accepted, so the schema version did not move.

**Centring.** `hcenter="true"` / `vcenter="true"` centre within the parent. Odd remainders round down, deterministically and identically in preview and firmware.

**Container size.** `#parent_width` and `#parent_height` give the containing element's size, so a composite can lay out relative to whatever size it is given:

```xml
<!-- inside widgets/status_bar/status_bar.xml -->
<u8g2gl_label name="location" x="0" y="0" right="52" height="#parent_height" />
```

These are ordinary constants inside the arithmetic below, **not** a percentage syntax. `width="#parent_width / 2"` needs no new grammar and is strictly more expressive than `50%` would be — `#parent_width - 52` has no percentage equivalent. Per §1.5 percentages wait for demonstrated need.

At screen level the container is the display, so `#parent_width` and `#screen_width` coincide.

**Constant arithmetic.** Coordinate attributes accept integer expressions over constants and literals: `+ - * /` with parentheses, evaluated as integers at build time.

```xml
<u8g2gl_label y="#header_height + 2" width="#screen_width - 8" />
```

**Stacking sugar — *Deferred to Phase 2*.** `<row>` and `<col>` would place children adjacently by summing explicit sizes — pure integer accumulation, no growth, no distributed remainders.

```xml
<row y="0" height="11" gap="2">          <!-- NOT in schema 0.4 -->
    <u8g2gl_scrolling_label width="192" ... />
    <u8g2gl_xbm            width="12"  ... />
</row>
```

*Why deferred:* per the deferral rule (§1.5), the cost is not generator complexity — summing widths is trivial. It is **schema surface**. Once `<row>` ships, XML in the wild depends on it and changing it is a breaking change. The design is also not settled: it is unclear how `gap` should interact with an anchored child, or what `right="0"` means inside a row. Anchors, centring and constant arithmetic already solve the multi-target problem that motivated adding layout helpers at all (§7.3); stacking is convenience on top. Real usage should inform its design rather than the reverse. *Prior art:* UiUiUi ([concept.md §4.2](concept.md)) built exactly the runtime preferred-size layout that [D-7] rejects, and its own README calls that calculation "clumsy" and a candidate for refactoring. Whoever designs `<row>`/`<col>` (PR-08b) should study its `UIExpansion` and `UIEnvelope` first, as a record of where the complexity ends up.

Anchors, centring, container constants and constant arithmetic are **in schema 0.4**. Stacking is not.

*Trigger to build it:* hand-maintained accumulation appearing as friction across three or more real screens during PR-07 or PR-10. Until then, `<consts>` arithmetic supplies the single-point-of-change property that motivated it — `x="#bar_title_w + #bar_icon_w"` — without new schema.

### 7.3 Multi-Target Portability

Together with `#screen_width` / `#screen_height`, the above means **one screen file can usually serve several display sizes**. Where a layout genuinely cannot scale — a 256×64 board versus a 128×32 — a screen may declare per-target overrides rather than duplicating the file:

```xml
<screen name="home">
    <view>
        <status_bar x="0" y="0" width="#screen_width" />
        <wd_service_list x="0" y="13" width="#screen_width" height="38">
            <target_override target="compact" height="18" />
        </wd_service_list>
    </view>
</screen>
```

*[Q-1] Is `<target_override>` sufficient, or do sufficiently different displays need whole alternative `<view>` blocks selected by target? Defer until two real targets exist to test against.*

---

## 8. Data Binding — Scalars

### 8.1 Subject Types

| Type | Declaration | Generated Setter | Notes |
|---|---|---|---|
| `int` | `<int name="temperature" value="0" />` | `ui_set_temperature(22)` | 32-bit signed |
| `string` | `<string name="station" max_len="48" />` | `ui_set_station("Euston")` | Framework-owned buffer, see §8.2 |
| `bool` | `<bool name="wifi" value="true" />` | `ui_set_wifi(false)` | |
| `time` | `<time name="system_time" />` | `ui_set_system_time(epoch_secs)` | Unix seconds in local time, since the clock applies no time zone; consumed by `<u8g2gl_clock>`. The value `U8G2GL_TIME_UNKNOWN` means the time is not known, and a clock draws it as `--:--`; a `u8g2gl_wall_clock` (§11.1) keeps the subject current from the host's time function, and sets it to `U8G2GL_TIME_UNKNOWN` while that function reports no time |
| `series` | `<series name="outside" type="int16" length="96" />` | `ui_add_outside(205)`, and two more | A list of readings, schema 1.2; see below |

The `time` type is new in 0.2. v0.1 used `bind_time="system_time"` in examples without ever declaring the type it referred to.

#### Enum subjects

An `<enum>` subject is a value from a fixed list of names (schema 0.7, runtime 0.22, CLI 0.36):

```xml
<subjects>
    <enum name="weather_condition" values="none,clear,partly_cloudy,rain" value="none" />
</subjects>
```

**It is an int subject, not a fifth type.** At run time it is an int subject holding the index of its value, `none` 0, `clear` 1 and so on, so it costs exactly what an int subject with as many observers costs, and it binds wherever an int subject binds — a `bind_value`, a `bind_text` with `%d`, a `<u8g2gl_glyph>`'s `bind_index`. There is no runtime enum type.

What the generator adds is the names. `ui.hpp` declares a C++ enum of the values and a setter that takes it, and only it:

```cpp
enum ui_weather_condition_t : int32_t {
    UI_WEATHER_CONDITION_NONE = 0,
    UI_WEATHER_CONDITION_CLEAR = 1,
    UI_WEATHER_CONDITION_PARTLY_CLOUDY = 2,
    UI_WEATHER_CONDITION_RAIN = 3,
};
void ui_set_weather_condition(ui_weather_condition_t value);
```

The type is `ui_<name>_t`, as a collection facade's is (§9.2), and each enumerator is `UI_`, the subject's name and the value's, upper-cased, as the runtime spells its own (`U8G2GL_ALIGN_LEFT`). It is `int32_t`-based because the subject holds an `int32_t`. The subject is stored as `u8g2gl_subject_int_n<N>`, constructed with its value's enumerator.

| Rule | Diagnostic |
|---|---|
| `values` is written | `U8G2GL_MISSING_REQUIRED` |
| at least two values (one would be a constant) | `U8G2GL_MISSING_REQUIRED`, at `values` |
| each value a C identifier | `U8G2GL_INVALID_NAME`, at `values` |
| no value twice | `U8G2GL_DUPLICATE_NAME`, at `values` |
| no enumerator with `__`, which C++ reserves | `U8G2GL_INVALID_NAME`, at `values` |
| no two enumerators the same once upper-cased (`rain,RAIN`), nor the same as another generated name | `U8G2GL_NAME_COLLISION`, naming both |
| `value`, when written, one of the values — a name, never an index; absent, the first | `U8G2GL_INVALID_ENUM_VALUE`, at `value` |

**In a flag directive** (§8.4) an enum subject's `ref_value` may name a value, `ref_value="rain"`, which the generator resolves to its index; an index is still accepted. A name the enum lacks is `U8G2GL_INVALID_ENUM_VALUE` naming its values.

**In a sample set** (ui_spec §11) an enum subject's value is its value's name, `"weather_condition": "rain"`; a number or a name it lacks is a problem naming the allowed values. The designer sets the canvas by index, and a test run sets the firmware through the typed setter, `ui_set_weather_condition(UI_WEATHER_CONDITION_RAIN)`.

Reordering `values` changes what each index means: an application that stores or transmits the index, rather than the enumerator, must be rebuilt with the new order.

#### Series

A `<series>` is the newest readings of one thing: a day of temperatures, or the bands of an equalizer (schema 1.2, runtime and CLI 1.3.0, [D-8]):

```xml
<subjects>
    <series name="outside" type="int16" length="96" />
</subjects>
```

```cpp
void ui_add_outside(int32_t reading);                           // the newest; when full, the oldest drops off
void ui_set_outside(const int16_t* readings, size_t count);     // replace them all, oldest first
void ui_clear_outside();
```

- **`type`** is how each reading is stored: `int8`, `uint8`, `int16` or `int32`. A decimal is a whole number of a smaller unit: 20.5 °C is 205 tenths.
- **`length`** is how many readings it holds, 2 to 16383. A series boots empty, so it takes no `value`.
- **A missing reading** is added as `U8G2GL_NO_READING`, and read back as it. It is stored as the lowest value the type holds, so an `int16` reading runs from -32767. A `uint8` series has no value to spare: it holds 0 to 255, and adding a missing reading to it does nothing.
- **A reading the type cannot hold** is stored as the nearest it can, by `ui_add_<name>()`. `ui_set_<name>()` takes an array of the series's own type, copies it as it is, and keeps the last `length` of a longer one.
- **Only a binding declared `type="series"` takes one** (§6.5). Every binding of one value, a condition included, refuses it with `U8G2GL_TYPE_MISMATCH` and says to declare an `<int>` for the latest reading.
- **It costs** `length` readings, and 24 bytes with one observer, on a 32-bit device. The report gives the readings of each series a line of its own (§18).

| Rule | Diagnostic |
|---|---|
| `type` and `length` are written | `U8G2GL_MISSING_REQUIRED` |
| `type` one of the four | `U8G2GL_INVALID_ENUM_VALUE`, at `type` |
| `length` from 2 to 16383 | `U8G2GL_VALUE_OUT_OF_RANGE`, at `length` |
| `schema` 1.2 or later | `U8G2GL_NEWER_SCHEMA_REQUIRED` |

**How it is stored.** `u8g2gl_series_n<T, Length, N>` keeps its readings in a ring. It is privately an int subject whose value is the ring's position and count, so observing it uses the binding code every int uses, and a program with no series gains nothing.

### 8.2 String Subject Storage

Setting a string subject **copies** into a framework-owned fixed buffer sized by `max_len`. The caller's buffer may be freed or reused immediately.

**`max_len` is bytes of UTF-8 text, excluding the terminator.** The framework allocates `max_len + 1` bytes. A subject declared `max_len="16"` therefore stores up to 16 ASCII characters, fewer when some take two bytes or more, and costs 17 bytes. This was ambiguous in v0.2 and produced a real off-by-one in the first implementation, which read it as total buffer bytes; the wording is now explicit because the value appears in the §18 budget report and in generated storage declarations, where an off-by-one is silent.

**The declared value sizes the allocation, not merely the truncation point.** A generator emitting storage for a string subject must emit exactly `max_len + 1` bytes; a runtime that allocates a fixed maximum regardless of the declaration makes the §18 budget report untrue, which §1.3 forbids.

*Rationale:* The alternative — storing the caller's pointer — creates exactly the lifetime hazard §9 exists to eliminate. Copy cost is trivial for scalars; the RAM is declared, bounded, and reported (§18). A declared `value` or a sample value longer than `max_len`, or than the default of 32 when none is written, is refused (*V-1 WO2B*), so the default is fixed: raising it would cost every project RAM. Truncation at `max_len` is silent at runtime but produces a build-time warning if a `bind_text_fmt` format string can provably exceed it.

### 8.3 Sigils

| Sigil | Meaning | Where valid |
|---|---|---|
| `#name` | Constant reference | Any attribute value |
| `$name` | Element prop reference | Inside a `<widget>` body |
| bare | Subject name | Only inside `bind_*` attributes and `subject=` |

Bare subject references are unambiguous because they are only legal in positions that accept nothing else. The validator enforces this.

**`$name` outside a view.** A `$name` is a template parameter, and only a `<widget>`'s `<view>` has a template. Written anywhere else — in a screen, or in a widget's own `<api>` declarations — it can only be a mistake, and it is `U8G2GL_UNSUBSTITUTED_PROP`, at the attribute, naming the reference (D-1 WO2a). Before that a screen's `$name` validated silently outside geometry, which caught it only as `U8G2GL_UNRESOLVED_VALUE`.

**Naming.** v0.1 stated a `subject_*` prefix convention that none of its own examples followed. The convention is withdrawn: subjects are named plainly (`temperature`), and the generator prefixes the emitted C++ symbol (`ui_subject_temperature`). The convention lives in the generated code, not in the author's XML.

### 8.4 Binding Forms

**Value binding:**
```xml
<u8g2gl_label bind_text="station_name" />
<u8g2gl_label bind_text="temperature" bind_text_fmt="%d°C" />
<u8g2gl_progress_bar bind_value="loading_percent" />
```

`bind_text_fmt` uses `printf` syntax. The generator type-checks the conversion against the subject's type and rejects mismatches at build time. The runtime passes `snprintf()` one `int`, so a format has exactly one of `%d %i %u %x %X`, with flags, width and precision, and any number of `%%`; a length, a `*` or a second conversion would read an argument that is not there. A format with no `bind_text` is refused (*V-1 WO2B*).

**A format is what links `snprintf()`** (*runtime 0.29.6*). An int subject bound with no format is drawn as a plain decimal by a small routine of the runtime's own, which also writes the clock's fields, the progress bar's percentage and `u8g2gl_log`'s `print()` of a number. A binding with `bind_text_fmt`, or a call to `u8g2gl_log::printf()`, brings `snprintf()` in: about 1.3 KB of flash on RP2040, and nothing on ESP32, whose framework already links it. Neither costs RAM: the binding's slot (§16) holds the function that formats it.

**`bind_text` is only for the elements that draw bound text:** `<u8g2gl_label>` and `<u8g2gl_button>`, and the widgets extending them (*2026-12-22, owner, D-1 WO2b: "Only text elements"*). Until then `u8g2gl_obj` declared it, so every class-backed element offered it — a clock or a switch took `bind_text` and drew nothing with it. Each declares it once per subject type it accepts: a `string` subject's text is shown as it is, and an `int` subject's is formatted by `bind_text_fmt`, `%d` without one. Written on any other element it is `U8G2GL_UNKNOWN_ATTRIBUTE`, whose message names the elements that take it and the bindings this one does. The runtime's `u8g2gl_obj::bind_text()` is unchanged; only the manifests narrowed.

**Geometry binding.** Per **[D-20]** `x`, `y`, `width` and `height` bind like any other property:

```xml
<u8g2gl_label name="title" x="0" y="0" height="11" bind_width="title_width" />
<u8g2gl_box   name="bar"   x="4" y="20" height="6"  bind_width="level" />
```

This is the whole of runtime layout. There is no layout pass and no reflow: an element that must move or resize is driven by a subject the application sets, or by a custom element that owns it and calls `set_width()` directly. [D-7] is untouched.

Note the asymmetry this creates with the drawing set — a bound `<u8g2gl_box>` needs no object, because a full-frame redraw ([D-4]) reads the subject at draw time (§13.5). A bound `<u8g2gl_label>` does, because it carries state regardless.

**A container whose own size is bound may not have anchor-positioned children.** Its children would need re-resolving whenever the binding changed, which is reflow. Absolute coordinates only, enforced as a diagnostic (`U8G2GL_BOUND_GEOMETRY_ANCHORED_CHILD`). A bound *position* moves the container without changing its size, so its anchored children resolve once and follow it (§7.2).

**Conditional flags:**
```xml
<u8g2gl_xbm src="icon_wifi">
    <bind_flag_if_eq subject="wifi_connected" ref_value="false" flag="hidden" />
</u8g2gl_xbm>
```

Variants: `bind_flag_if_eq`, `_if_not_eq`, `_if_gt`, `_if_lt`. Flags: `hidden`, `disabled`.

**Several conditions on one flag: it is set while any of them holds** (*2026-12-29, V-1 WO2c*), for an object and a drawn shape alike. An object's conditions are found again in the binding pool when one of their subjects changes, so this costs no RAM; before, each set or cleared the flag by itself and the last to run won. A literal `hidden="true"` or `disabled="true"` always holds, so a condition beside it on the same flag is reported (`U8G2GL_INERT_ATTRIBUTE`) and generates no binding. A call to `set_hidden()` or `set_disabled()` on an object with conditions on that flag lasts until one of their subjects next changes.

An int subject takes all four variants and an integer `ref_value`; an enum subject (§8.1), being one, takes them too, and its `ref_value` may also name one of its values. A bool subject takes `_if_eq` and `_if_not_eq`, and its `ref_value` is `true` or `false`; the generator always emits it as a C++ `bool`, `0` as `false` and `1` as `true` (§13.8).

**C++ callback escape hatch:**
```xml
<u8g2gl_switch name="backlight" bind_value="backlight_on">
    <event_cb trigger="value_changed" callback="on_backlight_changed" />
</u8g2gl_switch>
```

`value_changed` fires only when input changes an element's value, and in schema 0.7 only a focused switch's toggle does (§12.3), so the switch must be a member of a `<focus_ring>`. The same callback on a `<u8g2gl_label>` could never fire, and is reported as `U8G2GL_VALUE_CHANGED_UNREACHABLE`.

The generator emits an `extern` declaration; the user provides the definition. A missing definition is a link error with a comment in the generated header explaining the expected signature.

---

## 9. Collection Data

Per **[D-8]**, collections are not subjects. A list of plain numbers is not a collection: it is a series (§8.1). This is the most substantially redesigned section.

### 9.1 The Problem With v0.1

```c
wd_service_list_data_t data;      // stack local
data.rows[0].cells[0] = "1";      // pointers to ... what, exactly?
u8g2gl_set_departures(&data);     // widget stores &data
```

The widget retained a pointer into a stack frame that died on return, and the cell pointers had no defined lifetime. It also required the controller to include the widget's private header and know its struct layout — tighter coupling than the imperative API it was replacing.

### 9.2 The v0.2 Model — Declared Capacity, Framework Storage

The widget declares its capacity in XML. The generator allocates the storage
statically, emits a typed API, and reports the RAM cost. Built by PR-08; the names
below are the generator's own, for the departures fixture.

```xml
<wd_service_list name="services" ... max_rows="10" />
```

```cpp
// generated/ui.hpp — emitted from the XML above
class wd_service_list;
...
extern wd_service_list& ui_departures_services;     // the element's handle

// services <data name="rows">: begin(), add_row() per row (the widget's add_row()), commit()
struct ui_departures_services_rows_t {
    void begin() const;
    bool add_row(const char* const* cells, size_t cells_count) const;
    bool add_row(std::initializer_list<const char*> cells) const;
    void commit() const;
    size_t capacity() const { return 10; }
};
extern const ui_departures_services_rows_t ui_departures_services_rows;
```

```cpp
// generated/ui_screen_departures.cpp — the storage, sized for this instance
// services <data name="rows">: 10 rows × 152 bytes (cells: 6 × string, 25 bytes each, ...) = 1520 bytes
static constexpr u8g2gl_rows_field ui_rows_services_rows_fields[] = {
    {0, 25, 6, U8G2GL_FIELD_STRING},  // cells
};
static constexpr u8g2gl_rows_layout ui_rows_services_rows_layout = {ui_rows_services_rows_fields, 152, 1};
alignas(4) static uint8_t ui_rows_services_rows[1520];
...
    // in init, after the setters and the static children:
    ui_obj_services.attach_rows(0, u8g2gl_rows(ui_rows_services_rows, 10, &ui_rows_services_rows_layout));
```

```cpp
// user controller
ui_departures_services_rows.begin();
for (const auto& svc : services) {
    ui_departures_services_rows.add_row({ svc.time, svc.dest, svc.platform, svc.status });
}
ui_departures_services_rows.commit();
```

- **The handle.** Every named object written in a screen is reachable as
  `ui_<screen>_<element>`, a typed reference `ui.hpp` declares and the screen's unit
  binds to its `static` object; the object itself stays `static`. A drawing element
  has no object and no handle, and an element expanded out of a composite's template
  is not written in the screen and gets none. The class is forward-declared, so
  `ui.hpp` still includes no widget header.
- **The facade.** Each `<data>` on each instance gets `ui_<screen>_<element>_<data>`,
  a `const` object of type `…_t` whose `begin()`, `add_row(…)` and `commit()` forward
  to the widget's own `begin()`, declared access method and `commit()`, and whose
  `capacity()` is the instance's declared capacity. `add_row`'s parameters are the
  `<field>`s in declaration order, typed exactly as the editor's fill thunk passes
  them (§6.5); a repeated field is a pointer and a count, with an
  `std::initializer_list<const char*>` overload beside it. The facade adds no state
  and no RAM.
- **The storage** is §6.5's row encoding, allocated per instance per `<data>` as
  capacity × row bytes and handed to the widget through `attach_rows()`.

**Properties of this design:**

- **No lifetime hazard.** `add_row` copies each field into the framework's buffer. The caller's strings may be transient.
- **Bounded and visible.** `10 × 152 = 1520 bytes` for `max_rows="10"`, and `152` for `max_rows="1"`, declared in XML, reported by the build (§18). No hidden allocation, no heap.
- **Declared, not capped.** The defaults suit the baseline; they are not limits. A project on a part with room to spare may declare `max_rows="500"` and the framework neither knows nor cares — it allocates what was asked for and reports the cost ([D-1]).
- **Overflow is explicit.** `add_row` returns `false` past capacity rather than corrupting memory: the widget refuses a row its storage has no room for, and the facade returns that refusal. The CLI can also warn when a screen's declared capacity exceeds a configured RAM budget.
- **No inverted dependency.** `globals.xml` knows nothing about widget internals. v0.1's `<data name="departures" type="wd_service_list_data" />` made the global subject registry depend on a widget's private header.
- **Atomic.** `begin`/`commit` bracketing means the widget never renders a half-populated table: one buffer, written in place, the count published at `commit()`.
- **Checked names.** A handle or facade is composed from two author-written names, so two can meet where no written name does (screen `a_b`'s element `c` and screen `a`'s element `b_c`); that, or a composed name meeting one of §13.4's, is `U8G2GL_GENERATED_NAME_COLLISION`, an error naming both sources.

### 9.3 Zero-Copy Escape Hatch — *Deferred*

For very large datasets where 2 KB of copies is unacceptable, a pull model (the widget calls back for cell `(row, col)` at render time) avoids the copy entirely at the cost of a lifetime contract the user must honour. Not in v1. Recorded so the door stays open.

### 9.4 The editor fill path (schema 0.7)

**The designer fills a collection widget by name, through the widget's own API.**
A widget's `<data>` (§6.5) declares the shape of its rows, and the editor target
generates, per `<data>`, a fill entry in the class registry (§13.7): the field
rules, the capacity, and a thunk that calls the widget's `begin()`, its access
method once per row, and `commit()`, exactly as a controller does on the device.
The editor bridge's `applyCollectionData()` takes
`{ "<element name>": { "<data name>": [ rows ] } }`, each row an object keyed by
field name, and checks every row before any widget is called: more rows than the
instance's capacity are refused naming the element and the capacity (as `add_row`
returns `false` on the device), and a bad row naming the element, the row index
and the field. A widget that refuses a row itself (its access method returns
`false`) stops the fill there; the rows it took stay, as on the device, and the
call says so. The live loop applies the rows after every scene, as it applies
sample values; sample sets and the per-set test run are §9.6's.

**The firmware ingestion API is §9.2's facade** (PR-08). The fill path is editor
target only ([UD-4]): firmware compiles none of the registry, and fills a
collection through its generated `ui_<screen>_<element>_<data>` facade instead.
Both reach the same widget methods with the same argument types, and the widget's
rows live in storage the editor host allocates from the scene exactly as firmware
allocates it (§6.5).

### 9.5 The editor's fonts and images: injection

*2026-11-20 (E-2k2).* **The editor Wasm compiles in no project font or image; the
designer injects their bytes.** The editor target's `ui_editor_asset()` (§13.7) is
emitted empty, and an editor build neither compiles nor hashes `ui_fonts.cpp` or
`ui_images.cpp`. Before it applies a scene, the designer hands the bridge every
font and image the project declares (`injectFont()`, `injectImage()`): a `<bdf>`
and every image are what `compileProjectAssets()` produced in the page; a
`<builtin>` comes from the design server's `GET /api/font/builtin?name=`, which
reads the packaged `u8g2_fonts.c` once, on the first request, into a name → bytes
index (large fonts included), and keeps it. Each is exactly the bytes the firmware
links, so the canvas cannot differ from the device; `wasm/test/asset-injection.test.mjs`
proves an injected built-in, BDF font and image render pixel-identically to the same
asset compiled in, and the parity corpus compares injected editor frames with the
firmware harness's.

The injected table lives until `clearInjected()`, never cleared by `applyScene()`,
so the designer re-injects only when the project's assets change. The bridge looks a
name up there first, then in `ui_editor_asset()`. A font it has nowhere is drawn in
`u8g2_font_4x6_tr`, not refused, and `getLastError()` carries a warning naming it,
which the status bar shows; an image it has nowhere still refuses the scene. A font
whose own U8G2 structure runs past the bytes given is refused at injection.

**Consequences.** A font or image change never rebuilds the editor Wasm: only widget
code and `u8g2gl.xml` request a build. A project with no widgets draws any font on
the framework Wasm the designer ships, with no toolchain at all. A project editor
Wasm cached by an older CLI, which lacks the exports, draws the fonts it was built
with, and the status bar says so.

### 9.6 Sample sets and the per-set test run

*2026-11-24 (E-3b, Q1a).* **A sample set is never compiled, and `generate` and
`validate` ignore `samples/`** (ui_spec §11): a project with sets generates the
same files as one without. The designer applies the active set to the canvas
after every scene — its values over the initial ones through `applySampleData()`,
its rows for the drawn screen through `applyCollectionData()` (§9.4) — and a test
run checks the firmware against every set, not only against the initial values.

**The firmware half applies a set as an application applies data.** The test run
([D-9], §17) boots the generated firmware code unmodified, so a set reaches it only
through public calls. The test-run stage writes one C++ unit beside the screen
table, `u8g2gl_harness_samples.cpp`, holding one function per set:

```cpp
// typical
void ui_sample_set_0() {
    ui_set_platform("4");
    ui_set_box_fill(int32_t{3});
    {  // departures.formation: carriages, 1 row
        ui_departures_formation_carriages.begin();
        ui_departures_formation_carriages.add_row(int32_t{1}, static_cast<const char*>("first"), false, false, int32_t{40});
        ui_departures_formation_carriages.commit();
    }
    {  // departures.services: rows, 1 row
        ui_departures_services_rows.begin();
        static const char* const row_0_cells[] = {"10:15", "Reading", "3", "On time"};
        ui_departures_services_rows.add_row(row_0_cells, size_t{4});
        ui_departures_services_rows.commit();
    }
}
```

- **Scalars** go through `ui_set_<subject>(value)`.
- **A collection** goes through its generated facade (§9.2),
  `ui_<screen>_<element>_<data>`: `begin()`, `add_row()` per row and `commit()`,
  which forward to the widget's own `begin()`, declared access method and
  `commit()`. Arguments are typed as the facade declares them, which is how the
  registry's fill thunk passes them (`int32_t`, `bool`, `const char*`, and a
  repeated field as `const char* const*` and `size_t`), so both halves call the
  widget's method the same way. The facade is named, not indexed, so the unit
  needs no object index and no guard against one drifting: the `objs[i]` route
  and its guard retired with PR-08.
- **Wiring.** The unit also defines `u8g2gl_harness_apply_sample_set()` and the
  harness exports that choose a set (`selectSampleSet()`, `getSampleSetCount()`,
  `getSampleSetName()`). `wasm/harness.cpp` makes one call to it, after `ui_init()`
  and before the first frame; with no set selected it does nothing, so a run with
  no sets is exactly the run before sets existed.

**The editor half** applies the same set as the canvas does, through
`applySampleData()` and `applyCollectionData()`, so the two halves are given the
same data and fill it by different routes: the editor through its registry's fill
thunk, the firmware through the generated facade. The designer sends each set
as it applies it — its checked values, and its rows by screen name, element and
data name — so a set's problems (ui_spec §11.1) are left out of both halves alike.

**Every screen, every set.** A run boots a fresh harness instance for every screen
with the initial values, then for every screen with each set, and the result's
`runs` holds each case's frames. The designer compares each with its own and
reports parity per set and per screen; the bug report records the mismatching
case's screen and set. The CLI's `sample-set-parity.test.ts` checks the departures
fixture across its four conventional sets, and that each set's frame draws what it
holds (empty services are blank, the worst case's are fuller than typical's), so
two blank frames cannot pass by agreeing.

**A widget on its own** (ui_spec §7.2; E-4b, 2026-12-01). In the designer's
element context, Run checks a widget's frame: the one shown, or every gallery
tile. A frame is drawn as a synthetic screen, one instance named `preview` at
0,0 at the frame's size, with the frame's prop values and a usage's static
children (`previewScreen()`, `core/preview/`). The test run builds the firmware
target from a copy of the staged project whose screens are replaced by one such
screen per frame, written as screen files (`previewScreenXml()`; screens
`widget_frame_<i>`), so the harness generates and runs exactly the instance the
canvas draws; the project is never written, and `generate`'s output for the
project is unchanged. A frame's rows go through one set, `frame`, by synthetic
screen and identifier, the same route a sample set takes. The firmware draws on
the first target's display, so the designer crops both halves to the frame
before comparing, and refuses a frame larger than that display. The verdict is
per frame.

**The staged unit takes the facade route an application takes.** It is test-run
plumbing, never part of the firmware target or of `generate`'s output, and it
fills each collection exactly as an application does: through §9.2's generated
facade, which `generate` does emit.

**`measureText(font, text)`**, a bridge export (editor target only), gives a
string's width in pixels in a loaded font as the runtime measures it, its drawn
width (`u8g2gl_text_drawn_width()`, §6.3's label measurement; before runtime
0.26.0 U8G2's `getUTF8Width()`), so the designer can make the *full, longest*
set's widest text (ui_spec §11.3) and its fit checks agree with the device.

### 9.7 Instance buffers (`<buffer>`, schema 0.7)

**A widget that needs working memory at a size its instance declares does not
allocate it: its manifest declares a `<buffer>`, and the framework sizes,
allocates and reports it per instance.** `<data>` (§9.2) is for rows a
controller fills; a `<buffer>` is raw bytes the widget lays itself out over,
such as a console's `columns × rows` characters. It is generic: nothing in
the CLI or the editor host names a widget that uses one.

```xml
<api>
    <prop name="columns" type="int" default="25" help="..." />
    <prop name="rows" type="int" default="8" help="..." />
    <buffer name="cells" bytes="columns*rows" help="One byte per character cell." />
</api>
```

- **`name`** (required) is a C++ identifier, unique among the widget's buffers.
  It names the generated array and the §18 line.
- **`bytes`** (required) is factors separated by `*`. Each factor is a
  non-negative integer literal or the name of one of the widget's own `int`
  props. An instance's size is the product, each prop factor taken from the
  instance's attribute or, unwritten, the prop's default. An unknown factor, one
  naming a prop that is not `int`, or an empty one is a manifest error
  (`U8G2GL_INVALID_DATA_DECLARATION`). Any bounds on the factors are the props'
  own to state. **A framework manifest may also name** a `bool` prop, which is 1
  or 0, or a `series` binding, which is how many readings the series an instance
  is given holds, 0 with none (*3.2*): the chart's peak marks are
  `bytes="peaks*bind_series"`. Nothing is declared or reported for a prop that is
  off. In a project's widget those are refused as any other unknown factor is.
- **`help`** is the reference page's description.
- Only a widget with a C++ class of its own may declare one. The
  schema version is unchanged.

**Firmware.** The generator emits one `alignas(4) static uint8_t` array per
buffer per instance, sized by the product, and generated init hands it to the
object through `u8g2gl_obj::attach_buffer(buffer_index, bytes, size)`, once per
buffer in declaration order, after every setter, the static children and the
`<data>` storage, before any binding. The props the size came from are therefore
final when the block arrives. A buffer of 0 bytes gets no array and no call. An
instance whose factor has no value (a prop with no default, left unset) is
`U8G2GL_UNSIZED_DATA`, at the instance.

```cpp
// generated/ui_screen_board.cpp
// console <buffer name="cells">: columns 25 × rows 8 = 200 bytes
alignas(4) static uint8_t ui_buffer_console_cells[200];
...
    // in init, after the setters, static children and <data> storage:
    ui_obj_console.attach_buffer(0, ui_buffer_console_cells, sizeof(ui_buffer_console_cells));  // <buffer name="cells">
```

**The editor.** The class registry (§13.7) lists each buffer's factors, each a
literal or a prop with its default, as a `<data>`'s capacity is listed. The
bridge sizes each block from the props it set on the object, allocates it on the
host's heap (not the screen's arena, because it may be re-sized later), and
attaches it after the properties, as generated init does. A later property
change that a factor names re-sizes that buffer: the new block is attached
before the old one is freed, so the object never holds a freed pointer. The
designer's property edits rebuild the scene, which allocates afresh.

**The widget's contract.** `attach_buffer()` is a no-op on `u8g2gl_obj`. A widget
declaring a buffer overrides it and keeps the block: it outlives the object, or
lasts until the next call for the same index. The editor may call it again with
a new block, which the widget must then use alone; the old block is still valid
during the call, so the widget may copy from it.

**Reported.** §18 lists each array as a measured `instance buffer` line named
`screen.element.buffer`, with its derivation (`columns 25 × rows 8 = 200
bytes`). The reference page of an element with buffers lists them.

---

## 10. Styling

Monochrome collapses the styling domain to a small set:

| Property | Values | Description |
|---|---|---|
| `font` | Font name | Typography |
| `draw_color` | `0`, `1`, `xor` | Pixel value |
| `invert` | `true` / `false` | XOR region (selection highlighting) |
| `padding` | int px | Space between a button's side and its text, when that is left or right aligned; other elements ignore it |
| `border` | int, 0 to 255 | width in pixels of a frame on the element's box, 0 for none — see below |
| `radius` | int px | Rounded corners. Bounded: `2 · radius ≤ min(width, height)` — see below |
| `align` | `left` / `center` / `right` | Text alignment |
| `valign` | `top` / `center` / `bottom` | Vertical text alignment; labels and glyphs draw by it (§6.3) |
| `font_mode` | `solid` / `transparent` | Text background |
| `bitmap_mode` | `solid` / `transparent` | XBM background |

**A rounded box's corner radius satisfies `2 · radius ≤ min(width, height)`.** The validator refuses a radius beyond it **however it is configured** — as an attribute, as `style_radius`, or through a named style — whenever the element's width and height are literal, and the diagnostic names which of the three the value came from. Precedence is the one `init` applies: attribute, then `style_radius`, then the last named style in scope. The runtime clamps to the same bound whatever survives to run time — a bound size, or a style resolved late — so both paths agree.

The check runs for any element whose manifest declares `radius`, not only those that draw a rounded shape. **A label inherits `radius`, draws nothing round of its own (only its `border` outline, below, is rounded by it), and is refused an oversized one too.** That is deliberate: the alternative is a rule conditioned on what an element *happens* to draw, which the manifest does not say and the validator cannot know. Measured (`test/test_radius_honoured.cpp`, 18 sizes × every radius): the button and the switch pass the requested radius to U8G2 unchanged exactly when `2 · radius ≤ min(width, height)`, and substitute `min/2` beyond it — the same boundary, so one rule covers every element that reads the property. At equality the corner discs meet and the shape is a capsule. That is intended, and it is what `u8g2gl_switch` draws by default.

Past the bound, the band U8G2 draws between the corner discs — `w - r - r`, `u8g2_box.c:121-123` — wraps in `u8g2_uint_t`, the `>= 3` guard that follows still passes, and the box paints across the display.

**This bound was measured, not derived.** An earlier Chief Architect ruling set `radius ≤ min(width, height) − 1` by reasoning from the corner-centre arithmetic, and missed that the band wraps first: measurement refused it, because 30 of 68 radii it accepted drew outside the box — a 10×10 box at `r=6` set 1310 pixels outside itself. It is recorded here so the looser bound is not reintroduced by the same reasoning. `RealU8g2RoundedBoxBound.*` links U8G2's own C sources and sweeps 14 sizes across both primitives, so a dependency bump that moves the boundary fails the build rather than the display.

**`border` is the one word for a frame, a width in pixels, on every element** (*V-1 WO2c, runtime 0.29.11: it was a switch, beside the button's `border_width` and the progress bar's `frame`*). The framework draws it, so no widget needs code of its own to honour it:

- **What is drawn.** A frame of that many pixels on the element's own box `(x, y, width, height)`, inside its edge, in the style's `draw_color`. Its outer corners take the `radius`, clamped by the bound above (`u8g2gl_coord_corner_radius()`), and its inner ones what is left of it. It is one U8G2 frame per pixel, each one further in with a radius one smaller: `drawRFrame` when that radius is above 0, and `drawFrame` when it is 0. Never `drawRFrame` at radius 0, which plots each corner twice, so that under `xor` the corners cancel and stay unlit (`test/test_square_frame.cpp`).
- **Thick rounded corners are solid.** Two U8G2 circles whose radii differ by one leave pixels unlit between them, so each layer after the first is also drawn stretched by a pixel, which covers exactly those (`u8g2gl_draw_styled_border()`). Under `xor` it is not, because a pixel drawn twice is erased: a rounded shape in `xor` has unlit pixels at its corners at any width, as U8G2's own circles do.
- **Half the box or more fills it.** A border of at least half the shorter side leaves nothing inside, and draws as a filled box with the same corners.
- **What wins.** The element's own attribute, then `style_border`, then the named styles, then the element's default: 1 for a button and a progress bar, 0 for the rest. A style that sets 0 takes a button's border away; one that does not mention `border` leaves it. `set_mask` already records the difference, so the default costs no RAM (`u8g2gl_style::border_or()`), and the button and the bar no longer hold a width of their own.
- **What it costs.** A radius above 0 in a style the firmware keeps is what links U8G2's circle code: `set_radius()` and `with_radius()` store the rounded drawing's address in the style beside the radius (*runtime 0.29.10*), so a constant style that is never run still brings it, and an unused one does not. A design with no radius links none of it. That is why the radius is read with `get_radius()` and cannot be written directly. A C++ widget that passes a radius to `u8g2gl_draw_box()` or `u8g2gl_draw_frame()` needs no style: the call itself links the code.
- **When.** In `u8g2gl_render_object()`, right after the element's `render()`, and in `u8g2gl_repaint_object()` at the same point, so the blocked-loop repaint ([D-5]) draws the same outline as the frame.
- **The clip.** It is drawn inside the element's effective clip and state guard (§11.3), like everything else the element draws: an outline partly outside a container or off the display draws only its visible part, and no draw colour leaks to the caller.
- **Children draw over it.** It belongs to the element's own slot in document order, and children render after their container, so a child overlapping a container's outline draws over it, exactly as it draws over anything else the container drew.
- **Elements that frame their own box draw it themselves.** Three do, and each answers true to `u8g2gl_obj::draws_own_outline()`, so the framework draws none for it. A second frame on the same edges is invisible in draw colours 0 and 1, but under `xor` the second pass erases the first:
  - **the button** draws its `border` under its caption, and a left or right aligned caption starts inside it;
  - **the progress bar** draws its `border` with the fill inside it, square whatever the `radius`, because the fill is;
  - **the switch** has a rounded track on its box, with radius `height / 2` when the style sets none. It takes no `border`, which is reported on it (`U8G2GL_INERT_ATTRIBUTE`).

`border` is set like every style property: as an attribute, as `style_border`, or through a named style, with the precedence above. It does not move an element's content to make room, except inside a button and a progress bar, and `padding` does not grow to clear it. `test/test_style_border.cpp` pins all of this against real U8G2 pixels.

```xml
<styles>
    <style name="header" font="small_9" draw_color="1" />
    <style name="selected" invert="true" />
</styles>

<u8g2gl_label text="Title"><style name="header" /></u8g2gl_label>
```

Inline overrides use the `style_` prefix: `style_invert="true"`. Inline overrides are restricted to the ten properties in the table above: `style_` tells a reader "this is styling", and a general per-element override of any property that happens to have a setter is a different feature, which §1.5 says waits for a demonstrated need.

**An element's own attributes win over a named style**, and so do its inline `style_` overrides: an attribute on the element is the more specific statement of intent, the same rule CSS and LVGL use. That applies to a `focus_style` (§12) too: it must not overwrite a property the element set itself.

**Styles are constants in flash; an element holds two pointers** (*M-3 WO1, runtime 0.29.10, CLI 0.47.23*). Until then each object embedded a 20-byte resolved style, a base pointer and a mask, all of it RAM for what a design rarely changes.

- **The look.** The generator works out each element's complete style at generate time, by the precedence above: named styles in order, then `style_` overrides, then the element's own attributes. It writes it as a `constexpr` in `ui_styles.cpp`, once for all the elements that look the same, and a named style's own constant (`ui_style_<name>`) is used wherever it is equal. `init` calls `set_look()` with it. An element that says nothing about its style is given none and has the defaults.
- **The applied style.** `apply_style(s)` lays `s` over the look and `clear_style()` takes it off. There is one: a second `apply_style()` replaces the first. It is C++'s way to change how an element looks. The runtime has no setter for one property of an element. A call to one of the ten it used to have is a compile error saying to apply a style. The setters of `u8g2gl_style` itself stay.
- **The focus style** goes over both, only while the element has focus. It is not stored in the element: it is read from the entry `focus_pos` names in the active screen's ring, so losing focus leaves nothing to undo. An attribute the element sets itself wins over its `focus_style`, so where the two overlap the generator writes a reduced copy of the focus style for that ring entry, without the properties the element set. An applied style has no such protection: focus goes over it.
- **`get_resolved_style()`** answers with the result, by value. Only the properties a style sets are taken from it. Two results held at once are independent. An element with neither an applied nor a focus style copies its look and combines nothing.
- **Leaving a screen** while an element has focus takes focus from it, and returning gives it back (§12.3), so it is drawn in its focus style again. An applied style is the element's and stays through both.
- **`const` or variable.** A `const` style costs flash alone. A variable one is passed the same way; after changing it the program applies it again, and the element is measured and drawn again, because the pointer cannot show that the contents changed. Applying the `const` style an element already has does nothing. A temporary is refused at compile time.
- **Any change of look, applied style or focus style measures again** whatever depends on the font. Before, a label drawn once kept its old measurement when its font changed, and was cut off or misplaced.
- **What links the combining code.** It is reached through a pointer that `apply_style()` and `set_focused()` install, so a firmware that uses neither has none of it.
- **An unused style is not in the firmware**, nor is a font only it names: each is an unreferenced constant, which the linker drops. `test/feature_link/` holds this.
- **Cost.** 16 bytes less RAM for every element on a 32-bit target, and 20 bytes of flash for each distinct look. Measured there: `sizeof(u8g2gl_style)` 20, `u8g2gl_obj` 40 → 24, `u8g2gl_label` 52 → 36, `u8g2gl_scroll_label` 68 → 52. `test/footprint/RESULTS.md` has whole firmwares.
- **In the editor** each object has a variable style of its own as its look, in the editor Wasm and not in the runtime, and the style properties write to it, so live editing and undo change one property at a time as before.

**Omitted from LVGL Pro** (no monochrome meaning): `bg_color`, `bg_opa`, `bg_grad_*`, `shadow_*`, `text_color`, `<bind_style>`. `transform_rotation` and `transform_scale` exist as `rotation` and `scale`, on labels and glyphs only (*2.2*).

**Part+state selectors are omitted, with one exception.** §12 introduces a `focused` state, and focusable widgets accept a `focus_style` attribute naming a style applied while focused. This is deliberately not a general part+state system — it is one state, one hook, because focus rendering is the single case where monochrome UI genuinely needs conditional styling.

---

## 11. Rendering Model & Widget Lifecycle

This section is authoritative and supersedes the treatment in `docs/research/`.

### 11.1 The Frame — [D-15]

**The application owns the loop; U8G2GL owns the scheduling and reports when it next needs attention.** This follows LVGL 9's model directly.

```cpp
void setup() {
    u8g2gl_set_tick_cb(millis);      // pull time source; millis is the Arduino default
    ui_init();
}

void loop() {
    uint32_t idle_ms = ui_handler(u8g2);   // tick, and render if anything changed
    read_my_buttons();
    do_my_other_work();
    delay_or_sleep(idle_ms);               // app decides what to do with the hint
}
```

`ui_handler()` runs any due timers (below), ticks every widget, renders if the frame is dirty (§11.2), and **returns the number of milliseconds until it next has work to do** — the next timer, colon blink, scroll step, or animation frame. `UINT32_MAX` means no timer is pending, nothing is animating, and only a subject change will require a redraw.

```cpp
// generated ui_render(), called by ui_handler() when dirty
u8g2.clearBuffer();
ui_screen_home_render(u8g2);   // every visible element, in document order
u8g2.sendBuffer();
```

Per **[D-4]** every visible element draws every frame. Elements may overlap; document order is draw order.

#### How LVGL does it, and what to copy

Verified against LVGL 9.5.0:

| Concern | LVGL 9 | U8G2GL |
|---|---|---|
| Time source | `lv_tick_set_cb(cb)` — LVGL *pulls* the app's clock. `lv_tick_inc()` remains for ISR-driven *push* | `u8g2gl_set_tick_cb(cb)`, defaulting to `millis()`. Pull only |
| Pump | `uint32_t lv_timer_handler(void)` — *"Call it periodically... @return time till it needs to be run next (in ms)"* | `uint32_t ui_handler(U8G2&)`, same contract |
| Convenience | Three tiers: `lv_timer_handler()`, `lv_timer_handler_run_in_period(period)`, `lv_timer_periodic_handler()` | One: `ui_handler_run_in_period(u8g2, period_ms)`, which returns what is left of the period when it skips |
| Timers | `lv_timer_create(cb, period, user_data)` — allocated by LVGL and kept on a list it owns | `u8g2gl_timer_init(&timer, cb, period_ms, user_data)` on storage the caller owns (LVGL's `_init` convention, as `lv_style_init`) |
| Output | App supplies `flush_cb`; LVGL never touches hardware | App owns the `U8G2` instance and its constructor |
| Waking a sleeping loop | `lv_timer_handler_set_resume_cb(cb, user_data)`; `lv_timer_handler_resume()` runs it from every timer call that gives a timer work and from a display's refresh request | `u8g2gl_set_resume_cb(cb, user_data)`; fired by the same timer calls, and when the active screen goes from clean to dirty |

**The decisive borrowing is the return value.** v0.1 and earlier drafts of this spec had a boolean `ui_needs_render()`, which tells the application *that* something changed but not *when* the next thing will. Returning a deadline is strictly more useful and costs nothing to compute — every animating widget already knows its own next deadline, so the framework returns the minimum across them.

This matters more here than it does for LVGL. Monochrome projects skew towards battery and low-power work — e-paper dashboards, sensor displays, handhelds — where the ability to sleep precisely until the next visible change is worth more than it is on a mains-powered colour TFT.

**Deliberate divergences from LVGL:**

1. **Pull-only time.** LVGL keeps `lv_tick_inc()` for ISR-driven ticking because it must support platforms with no cheap monotonic clock. Every target in [D-1] has `millis()` or equivalent. Supporting both doubles the porting surface for no benefit here.
2. **One convenience wrapper, not three.** LVGL's three tiers exist because it is ported to an enormous range of OS and bare-metal environments. U8G2GL's audience is narrower, and each extra entry point is another contract to document, test, and keep consistent.
3. **Timer storage is the host's, and there is no heap.** The host declares each `u8g2gl_timer` — a static, or a member of its own object — and U8G2GL links them intrusively, keeping only a head pointer: no pool, no capacity setting, no allocation ([D-1]). A fixed pool would need a count, and unlike objects and bindings ([D-21]) timers are created by host code the generator never sees. A timer's destructor unlinks it, so one that leaves scope is never run. `u8g2gl_timer_init()` also gives `ui_handler()` the handler that runs due timers, so firmware that initialises no timer links none of the timer code.
4. **Timers are scheduled from their due time.** LVGL records `last_run = lv_tick_get()` when a callback runs, so every late wake pushes all later runs back and a 1 s timer runs slow. U8G2GL's next run is due one period after the previous *due* time; a timer a whole period or more late runs once and resyncs to one period from now, rather than running repeatedly to catch up.
5. **A subset of the timer calls.** `init`, `delete`, `pause`, `resume`, `set_period`, `ready`, `reset`, `set_repeat_count` and `get_user_data`, with LVGL's names and meanings — except that an exhausted repeat count pauses the timer, as there is no heap to auto-delete it from. Auto-delete, external data, global enable, idle statistics and list walking are omitted: each is a heap or OS artefact, or surface no U8G2GL use needs.
6. **The resume callback fires on the transition, not on every write.** LVGL resumes its refresh timer, and so calls the resume callback, on every invalidation. A subject write here would be that call per write, a storm of wake-ups for a frame that is already owed; U8G2GL fires it only when the active screen goes from clean to dirty (through `u8g2gl_mark_dirty()`, the frame-dirty observer, or `u8g2gl_set_active_screen()`), and not again until the frame has been drawn. It is also silent inside `ui_handler()`, where the loop is awake by definition.

#### Timers and the wall clock

**A timer whose callback writes a subject is how time-dependent data stays fresh.** It is LVGL's idiom — LVGL has no data-source concept, and refreshes such data from a timer callback that sets a subject — and it needs nothing new from widgets: the subject notifies its bound widgets, they mark the frame dirty, and the frame is drawn. `ui_handler()` runs due timers *before* ticking widgets, so a value a timer writes is drawn by the same call, and it runs them even with no screen active, because timers are data rather than screen state. Their deadline joins the widgets' in the value `ui_handler()` returns. Widgets themselves keep their `tick()` deadlines (§11.3) rather than becoming timers, a known difference from LVGL.

```cpp
static u8g2gl_timer s_battery_timer;            // host-owned storage

static void on_battery_timer(u8g2gl_timer* t) {
    auto* level = static_cast<u8g2gl_subject_int*>(u8g2gl_timer_get_user_data(t));
    level->set(read_battery_percent());          // bound widgets redraw
}

u8g2gl_timer_init(&s_battery_timer, on_battery_timer, 5000, &ui_subject_battery);
```

The library supplies the mechanism and one generic helper, `u8g2gl_wall_clock`: an object the host declares, containing a timer, that publishes a time subject on each second boundary. The host supplies only a time function, `bool (*)(uint32_t* epoch_seconds, uint16_t* millis_into_second)`, which returns false while the time is unknown (before NTP has synced, say) and otherwise the **local** epoch to display — the library applies no time zone. Each run sets the subject to the time and re-aims the timer at the next boundary, `1000 − millis_into_second` ms away; while the time is unknown it sets `U8G2GL_TIME_UNKNOWN` and retries a second later. A developer who adds a clock writes no seconds logic:

```cpp
u8g2gl_wall_clock_init(&s_wall_clock, &ui_subject_time, read_time);
```

Concrete sources — NTP time, system information, event bridges — belong to the host project, not to U8G2GL, which stays free of NTP, RTC and platform calls and works without them.

#### The resume callback

`void u8g2gl_set_resume_cb(u8g2gl_resume_cb_t cb, void* user_data)` registers a function that wakes a loop sleeping on the deadline `ui_handler()` returned (`nullptr` clears it). It is `lv_timer_handler_set_resume_cb`, and it fires where LVGL's `lv_timer_handler_resume()` does: from `u8g2gl_timer_init`, `_resume`, `_set_period`, `_ready` and `_reset`, and when the frame becomes dirty, which is LVGL's subject, widget, invalidate, refresh-timer-resume chain. It runs **synchronously, in the caller's context**; U8G2GL defers nothing, so the function must only do what is safe wherever it was triggered (give a semaphore, send a task notification, set a flag). It is **suppressed inside `ui_handler()`**: a timer callback or a render that writes a subject is running while the loop is awake, and the call's return value (0 when it leaves the frame dirty, the timers' deadline otherwise) already says not to sleep. LVGL does not suppress; here that would turn every such write into a spurious wake.

```cpp
static void wake_ui_task(void* sem) { xSemaphoreGive(static_cast<SemaphoreHandle_t>(sem)); }

u8g2gl_set_resume_cb(wake_ui_task, s_ui_wake);   // then block on s_ui_wake for idle_ms
```

#### Threads

U8G2GL is single-threaded, as LVGL is without `LV_USE_OS`. Subjects, timers and `ui_handler()` are used from one thread, the one that calls `ui_handler()`. Data produced on another task is handed to that thread (a queue or a task notification) and written to the subjects there; it is never written from the producing task. The resume callback is the hook for waking the UI thread out of its own sleep when something needs a frame sooner than the deadline it is sleeping on.

`ui_handler()` must not be called from a timer callback: the handler would be running inside itself, and the timer list it is walking, its run-this-pass marks and its resume suppression are not re-entrant.

There is no locking. If these rules are violated, the behaviour is **undefined**: a subject or timer touched from a second thread can corrupt an observer count or the timer list, lose a notification, or leave the dirty flag out of step with the display, and a re-entrant `ui_handler()` can run a timer twice, follow a freed list link, or clear its own suppression early. The library does not detect it.

### 11.2 Dirty Tracking Gates the Frame, Not the Widget

A frame is rendered only if a widget reported a visual state change during its tick. Subject observers, animation state, and visibility changes all set the flag.

`ui_handler()` **clears the flag before it draws**, not after `sendBuffer()`. A subject written during the render (an observer, a widget's render path) then sets it again and the change is drawn by the next call; cleared afterwards, that write would be erased with the flag and the display would stay stale until something unrelated dirtied the frame. A frame left dirty when `ui_handler()` is about to return is work already pending, so it **returns 0** rather than the deadline: the caller must not sleep through the redraw. The dirty flag's clean-to-dirty transition is also what fires the resume callback (§11.1).

This saves the **`sendBuffer()`** — the expensive part, since it is the full SPI/I²C transfer — not the buffer drawing. An idle screen costs one tick pass and nothing else. This is the correct and achievable form of the optimisation v0.1 mis-specified as per-widget skipping.

Applications wanting a fixed frame rate can bypass the gate and call `ui_render()` directly, ignoring `ui_handler()` entirely.

### 11.3 Widget Lifecycle

```
uint32_t tick(now_ms)          → ms until this widget next needs a tick
├── Update animation state (scroll position, blink phase, lerp progress)
├── Consume any pending subject notifications
├── Call mark_dirty() if visual state changed
└── Return own next deadline (UINT32_MAX if idle)

render(display)
├── Framework constructs u8g2gl_state_saver (RAII: saves the caller's state,
│   establishes the glyph box's top as the font position,
│   setFontRefHeightAll() and direction 0)
├── Framework calls setClipWindow(x, y, x+w, y+h) — far corner excluded
├── Widget draws
└── StateSaver destructor restores the caller's state
```

Two phases, not three. Widgets do not clear their own background — `clearBuffer()` already did (**[D-4]**).

**A third hook, outside both phases: `on_size_changed()`.** `u8g2gl_obj` calls it when an element's width or height changes, which under [D-20] can happen at run time through a bound dimension. A widget that caches anything derived from its own size must recompute there. The scrolling label is the case that forced it: it precomputes a scroll extent from its width, and a resize left that extent stale, so the text scrolled against the old geometry. A widget with no size-derived state does not override it.

**A move is not a hook.** Moving an element (§7.1) carries its descendants inside the setter, in whichever phase it happens — `tick()`, `on_view_ready()`, a binding, init, or the application between frames — and marks each of them dirty, so the next render draws them in place. No built-in moves itself: the marquee, the clock, the progress bar and focus change what they draw, never their own position, so none relied on its children staying put.

`tick()` returns its own next deadline, and `ui_handler()` returns the minimum across all widgets ([D-15]). A widget knows this cheaply: a clock blinking at 500 ms returns the remainder to the next toggle (the blink is locked to changes in the clock's time value, and those per-second changes come from the wall clock's timer (§11.1), not from the clock's own `tick()`), a scrolling label returns the time left until its next step is due (never 0, and measured from the previous due time rather than from when the step ran, so the scroll holds its configured rate), a static label returns `UINT32_MAX`. Widget authors who do not care may return `UINT32_MAX` and lose nothing but the sleep hint.

**The clip window's far corner is excluded.** `u8g2.h:352/354` document `clip_x1`/`clip_y1` as "(excluded)", so an element occupying `x .. x+w-1` is clipped with `setClipWindow(x, y, x+w, y+h)`; the `x+w-1` form of earlier drafts lost the last column and row. **The state saver is the boundary between the application's U8G2 state and the framework's: U8G2GL's state inside each object's render, the caller's at every other moment.** On entry it captures draw colour, font, font mode, bitmap mode, font position, reference-height mode and (where U8G2 is built with font rotation) font direction — each readable from U8G2's state struct (`u8g2.h`) though U8G2 offers getters for few of them — and establishes the framework's text baseline, which every text widget assumes: the font position is the glyph box's first row (`u8g2gl_font_calc_vref_box_top()`), `setFontRefHeightAll()` and direction 0. The position is the framework's own function, not `setFontPosTop()`: U8G2's top is one pixel above the reference glyph's upper edge, so text drawn with it starts a row below its y, and until runtime 0.29.3 a label exactly as tall as its font lost its last row. The reference height is all, not U8G2's default text mode, because every text widget centres on `getAscent() - getDescent()` and clips to its own box, so the height it centres on must cover every glyph the font can draw rather than `A` and `g`. Font, colour and the font and bitmap modes are not established: widgets set them from their style. Each item is compared before it is set, on entry and on exit, so a caller already in the framework's state pays a load per item; the font position alone is stored on entry without comparing. On exit it restores everything it captured, the font before the reference-height mode: each height-mode setter recomputes the reference ascent and descent from the current font (`u8g2_UpdateRefHeight()`), so the last computation is the caller's font in the caller's mode. A null font (a display that has had `begin()` but no `setFont()`) is written back directly, because `u8g2_SetFont()` would read a font header at address 0; the height-mode setters read nothing on a null font. Nothing allocates. It does not save the clip window, which has owners of its own: the render wrapper sets the clip before a widget draws and resets it afterwards (`u8g2gl_clip_scope`), and a widget that clips part of its own drawing narrows it and restores it with `u8g2gl_nested_clip` (below). A widget's blocked-loop repaint ([D-5]) runs inside the same guard, through `u8g2gl_repaint_object()`, clipped to the widget's own bounds.

The clip window is set by the framework, not the widget. It is containment insurance: a widget that miscalculates a text width cannot corrupt its neighbours. It costs two comparisons per drawn pixel and is worth it.

**Clipping inside a widget: `u8g2gl_nested_clip`** (*DB-2, 2026-12-10; runtime 0.20, C++ only*). A widget that draws sub-areas of its own box (the rows of a list, the cells of a table) clips each one inside the clip the framework set for it, and must leave that clip as it found it: the rest of its `render()`, and the style outline drawn after it, still need it. U8G2 has no clip getter function, but its state struct holds the window, so the runtime reads it: `u8g2gl_get_clip(display)` returns the window in force as a `u8g2gl_rect` in `u8g2gl_apply_clip()`'s convention (far corner excluded, clamped to the display), so applying it sets the same window back; with no clip set it is the whole display. `u8g2gl_nested_clip` is the guard built on it. Constructed with a rect, it reads the window, narrows it to the intersection, and on destruction applies the window it read, so the clip only ever narrows and guards nest, each restoring the one outside it. `drawable()` is false when the intersection is empty, and the window is then untouched. Both the narrowing and the restore go through `u8g2gl_apply_clip()`, which stays the one caller of `setClipWindow()`. A widget clipping its rows:

```cpp
void my_list::render(U8G2& display) {
    for (uint8_t row = 0; row < row_count_; ++row) {
        const u8g2gl_rect cell = {x_, static_cast<int16_t>(y_ + row * row_h_), w_, row_h_};
        u8g2gl_nested_clip clip(display, cell);  // the cell, within the widget's clip
        if (!clip.drawable()) {
            continue;                            // this row is outside the clip
        }
        display.drawUTF8(x_, cell.y, rows_[row]);  // a long row stops at its cell
    }                                            // the widget's clip is back here
}
```

`u8g2gl_clip_scope`, the framework's own guard around an object, is unchanged: it sets an object's clip from the tree and resets to the full display, and scopes do not nest. Widget code uses `u8g2gl_nested_clip`; it does not read `u8g2_t`'s clip fields itself.

**`overflow="clip|visible"`** (*DB1-GAPS Q3a, 2026-12-04; additive within schema 0.7*). An optional attribute on every element with a box (every element that extends `u8g2gl_obj`; a drawing element has no clip of its own to change), default `clip`, and an unknown value is an error at the attribute. `clip` is the rule above: the element's box intersected with every ancestor's (`u8g2gl_content_clip()`). `visible` sets the element's clip to its **parent's** clip instead (`u8g2gl_effective_clip()`): it can draw past its own box, but never past its container, and at the top level never past the panel. Its children clip as they always do, to their own boxes within their ancestors', and a draw call inside it is clipped to its box, where an object child would be (`u8g2gl_clip_scope`'s content region). The runtime keeps it in a flag bit (`U8G2GL_FLAG_OVERFLOW_VISIBLE`, `set_overflow()`), so an object grows by nothing. The generator emits `set_overflow()` only where the attribute is written, so a project that writes none generates exactly as before; the editor Wasm and the test-run harness apply the same runtime rule, so the canvas and Run agree. *Why:* a firmware clock draws its digits past its box on some legacy layouts, and the only escape was a widget resetting U8G2's clip window itself, which the framework cannot see or check.

### 11.4 The Escape Hatch

```cpp
virtual void render_animation_update(U8G2& display, uint32_t now_ms) {}
```

Per **[D-5]**, this exists only for when the main loop is blocked and the display must still move — a firmware download, a long synchronous fetch. The application calls it explicitly from inside its blocking operation. It is not part of the normal frame.

An implementation must:
1. Call `tick(now_ms)` and check whether state actually changed (deduplication — otherwise it saturates the bus).
2. Redraw only its own region into the buffer, **clearing its bounding box first** — the buffer was not cleared on this path, which is the one place `blankArea()` semantics are genuinely required.
3. Call `u8g2gl_partial_refresh(display, x, y, w, h)`.

**Tile arithmetic.** `updateDisplayArea` takes 8-pixel tile units. The framework provides the helper because the obvious formula is wrong:

```cpp
inline void partial_refresh(U8G2& d, int x, int y, int w, int h) {
    int tx = x / 8, ty = y / 8;
    int tw = ((x % 8) + w + 7) / 8;   // NOT (w + 7) / 8
    int th = ((y % 8) + h + 7) / 8;
    d.updateDisplayArea(tx, ty, tw, th);
}
```

Every widget in the reference implementation uses `(w + 7) / 8`, which under-covers whenever `x` is not tile-aligned. A widget at `x=6, w=12` refreshes pixels 0–15 but occupies 6–17, leaving two columns stale. Centralising the helper fixes this once.

**Tiles are shared.** A widget at `y=0..10` and a separator at `y=11` occupy overlapping tile rows, so a partial refresh of one re-blits the other's pixels. That is harmless — the buffer is coherent — but it means partial refresh is never truly isolated, and two widgets animating in the same tile row will each push the other's pixels. Documented so nobody debugs it twice.

---

## 12. Input, Focus & Navigation

v0.1 listed trigger events (`button_press`, `encoder_cw`, …) and a `<screen_load_event>` tag, but had no focus model — so "a button press on this label" had no defined meaning, because nothing determined which label received it. This section supplies the missing model. It is implemented since PR-09 (runtime 0.17.0, CLI 0.28.0); its PA rulings 1–7 are what this section states.

### 12.1 Boundary

**The framework does not own GPIO, interrupts, or debounce.** The application reads its own hardware and injects semantic events:

```cpp
ui_dispatch(U8G2GL_EVENT_ENCODER_CW);
ui_dispatch(U8G2GL_EVENT_ENCODER_CLICK);
ui_dispatch(U8G2GL_EVENT_BUTTON_LONG_PRESS);
```

*Rationale:* Button wiring, active-high versus active-low, debounce timing, and encoder decoding are all board-specific and already solved by libraries the user has chosen. A framework that tried to own them would be wrong on most boards.

**The events** (`u8g2gl_event_t`, `u8g2gl_types.h`):

| Event | Does |
|---|---|
| `ENCODER_CW`, `BUTTON_NEXT` | Move focus forward, or raise the value being adjusted (§12.5) |
| `ENCODER_CCW`, `BUTTON_PREV` | Move focus back, or lower the value being adjusted |
| `ENCODER_CLICK`, `BUTTON_PRESS` | Fire the focused element's `press`, or start or finish adjusting it |
| `ENCODER_LONG_CLICK`, `BUTTON_LONG_PRESS` | Fire its `long_press`, or stop adjusting it |

**The application times long presses**; the framework never times input. `ui_dispatch()` is generated in `ui.cpp` for a project with a ring or an event, and calls the runtime's `u8g2gl_dispatch()`. Dispatch is synchronous, allocates nothing, and returns whether the event did something (focus moved, or a press reached a focused element). It is not re-entrant: a callback must not dispatch.

**`U8G2GL_UI_HAS_INPUT`** (*CLI 0.47.20*) says whether the project has `ui_dispatch()`. `u8g2gl_generated_config.h` always defines it, 1 or 0, from the condition that emits the function, so firmware shared between UIs guards its call with `#if U8G2GL_UI_HAS_INPUT`. It is a macro alone and links nothing. Emitting an empty `ui_dispatch()` instead would hide a UI that was meant to take input and does not.

### 12.2 Focus Ring

A screen declares an explicit, ordered focus ring.

```xml
<screen name="settings">
    <view>
        <u8g2gl_button name="btn_wifi"     x="0" y="0"  width="128" height="12"
                     text="Wi-Fi"     focus_style="selected" />
        <u8g2gl_button name="btn_display"  x="0" y="14" width="128" height="12"
                     text="Display"   focus_style="selected" />
        <u8g2gl_button name="btn_back"     x="0" y="28" width="128" height="12"
                     text="Back"      focus_style="selected" />

        <focus_ring wrap="true">
            <focus name="btn_wifi" />
            <focus name="btn_display" />
            <focus name="btn_back" />
        </focus_ring>
    </view>
</screen>
```

- **Membership is opt-in and author-curated** (Q1a). The ring is exactly the `<focus name>` entries written, in their order; an element left out never takes focus, and **a screen with no `<focus_ring>` ignores input**. Any named element written in the screen may be a member, and being one makes it an object (§13.5). An element inside a composite's template is not written in the screen, so it cannot be one; a composite's own `<focus_ring>` is refused until a later PR. *2027-01-02 (owner's decision, 1.2.3):* the format and the generator infer nothing, but the designer writes the entry for a control when it is dropped on a screen (ui_spec §9.6).
- **On activation**, focus goes to the ring's first visible, enabled member (`U8G2GL_FLAG_FOCUSED`, set and cleared only by the runtime). With none, nothing is focused, and the next move takes the first that has become focusable.
- **Moving** skips a member hidden by itself or by an ancestor, or disabled. With `wrap="false"` moving past either end does nothing; `wrap` is `true` when absent. A focus change marks both objects dirty.
- **What focus looks like.** One rule for every built-in. While an element is not disabled, it draws inverted when either its resolved style sets `invert` (its own or named style, or its `focus_style` merged in while focused, §10), or it is focused and its ring entry has no `focus_style`. Inversion is the default focus cue; a `focus_style` that does not set `invert` (a `border` frame, a bold `font`) is the cue on its own, with no inversion forced on top. A disabled element never draws inverted. The runtime records whether focus came with a style in `U8G2GL_FLAG_FOCUS_STYLED`, set and cleared with `U8G2GL_FLAG_FOCUSED`, so the rule costs no byte per object.

  | Focused element | Looks like |
  |---|---|
  | no `focus_style` | inverted (every built-in) |
  | `focus_style` that sets `invert` | inverted, plus whatever else the style sets |
  | `focus_style` that does not set `invert` (e.g. only `border`, or only `font`) | that style alone, **not** inverted |
  | disabled | never inverted |

  *2026-12-24, D-1 WO5c (owner's decision, runtime 0.28.3):* focus alone inverts every built-in, not only the button and the switch, and a `focus_style` decides the focused look alone. It replaces the rule of Q3a, under which only a button or switch inverted on focus, with or without a `focus_style`: a button or switch whose `focus_style` does not set `invert` now stops inverting when focused.
- **The checks** (Pass 11), each naming the element: the same element twice in one ring is an error (`U8G2GL_DUPLICATE_FOCUS_ENTRY`), as is a `<focus>` naming no element written in the screen (`U8G2GL_UNKNOWN_WIDGET`). **A ring member with no events, whose value input does not change, is a warning** (`U8G2GL_INERT_FOCUS_STOP`): focus stops on it and a press does nothing, which is right for a highlight-only stop shown by its `focus_style` and wrong otherwise. **A `focus_style` that can never apply is a warning** (`U8G2GL_INERT_FOCUS_STYLE`, at the attribute): only a ring member is ever focused, so it does nothing on an element no ring lists, which includes every element inside a composite's `<view>`, nor on a drawing element, which has no object to focus (D-1 WO2a).

*Rationale for an explicit ring rather than inferred tab order:* with absolute positioning there is no reliable reading order to infer from, and an explicit list is both readable and diffable.

### 12.3 Actions

```xml
<u8g2gl_button name="btn_wifi" text="Wi-Fi">
    <screen_load_event screen="screen_wifi" trigger="press" />
</u8g2gl_button>

<u8g2gl_button name="btn_back" text="Back">
    <screen_back_event trigger="press" />
</u8g2gl_button>

<u8g2gl_button name="btn_reset" text="Reset">
    <event_cb trigger="press" callback="on_reset_pressed" />
</u8g2gl_button>
```

**Triggers.** `press` and `long_press` fire on the focused element only, so an element with either that no ring lists can never fire it (`U8G2GL_PRESS_UNREACHABLE`, a warning). `value_changed` fires when **input** changes an element's value — never a binding, never the application's own `ui_set_…` (Q2a); every built-in control but the button can, and so can a composite with a class of its own whose `<api>` declares `<event name="value_changed">`; elsewhere it is a warning (`U8G2GL_VALUE_CHANGED_UNREACHABLE`). An unknown trigger is an error (`U8G2GL_UNKNOWN_TRIGGER`).

**A press, in order:** the focused element's own response first — **a focused switch or checkbox toggles, and a radio button is chosen**, and when bound it writes the subject through its ordinary setter, so every other binding of that subject updates (the one place a binding works both ways) — then its `press` events, then, if the press changed its value, its `value_changed` events. A `press` callback therefore sees the new value. An element's events run in document order and **stop as soon as one changes the active screen**: the rest belong to a screen no longer showing.

**`<screen_load_event screen>`** pushes the active screen and its focus position, then activates the target; its target must be a screen in the project (`U8G2GL_UNKNOWN_SCREEN`). **`<screen_back_event>`** pops the stack and activates that screen, restoring its focus position, or the ring's first focusable member if that one is no longer focusable; on an empty stack it does nothing. The stack is static, `U8G2GL_SCREEN_STACK_DEPTH` entries (default 4, set at compile time); a load onto a full stack drops the oldest. Deeper navigation is the application's. `u8g2gl_set_active_screen()` leaves the stack as it is, and `u8g2gl_screen_stack_clear()` forgets it.

**`<event_cb callback>`** calls the application's function, declared in `ui.hpp` and defined by the application:

```cpp
void on_reset_pressed(u8g2gl_obj& target, u8g2gl_trigger_t trigger);
```

One callback may serve many elements and triggers; the arguments say which. A missing definition is a link error naming it. The name must be a C identifier (`[A-Za-z_][A-Za-z0-9_]*`), not a C++ keyword and not in the runtime's `u8g2gl_` namespace (`U8G2GL_INVALID_CALLBACK`), and it joins the generated-name collision check (`U8G2GL_GENERATED_NAME_COLLISION`).

**What is generated** (ruling 6): for each screen whose ring lists an object, its ring (each stop's object index and focus style, read from here while the stop has focus, §10), its event table (object, trigger, action, target screen, callback) and the `u8g2gl_screen_input` that joins them, all constants, which the screen's `u8g2gl_screen_desc` points at (§13.12). Any other screen ignores input, so it gets none of them. `u8g2gl_screen_input`'s constructor also names the functions that give and take focus, so a project with no ring links no focus code. Nothing is registered at run time and nothing allocates. §18 counts the entries (and the screen stack); their bytes are `sizeof` the runtime's structs, which §13.7 keeps from the generator.

**In the designer** (ruling 7) the scene carries the same ring and events, and the editor Wasm runs the runtime's own dispatch on them, so focus moves on the canvas exactly as on the device; a load switches the designer's screen, and a callback is shown, never run (ui_spec §8, §9.6).

### 12.4 Screen Lifecycle

```cpp
void ui_screen_home_init();       // once, at boot
void ui_screen_home_activate();   // on becoming active
void ui_screen_home_deactivate(); // on switching away
uint32_t ui_screen_home_tick(uint32_t ms);   // returns next deadline ([D-15])
void ui_screen_home_render(U8G2& d);
```

*2027-01-02, schema 1.2, runtime 1.3.0.* **`on_open` and `on_close` on `<screen>`** name functions the application defines, `void name(u8g2gl_screen& screen)`, which the generated activate and deactivate call. Neither is registered: a screen that names none has the empty bodies it had, and a project that names none links nothing for it.

- **Order, on a change of screen:** the old screen gives up focus; no screen is active; its `on_close` runs; the new one is made active and its `on_open` runs; the new one takes focus. So every opening has one closing, before the next opening, and a value set while opening is in the first frame.
- **A change of screen from `on_open`** takes effect at once, and the screen it left is not given focus afterwards. **From `on_close`**, the change already under way wins: the screen asked for is opened and then closed again. Because no screen is active meanwhile, nothing is closed twice and it cannot recur.
- **Loading the active screen** does nothing (§12.3), so it calls neither.
- The names follow `<event_cb>`'s rules (§12.3). One may serve many screens and both moments; one that is an `<event_cb>`'s too is refused (`U8G2GL_INVALID_CALLBACK`), since the arguments differ.
- **In the designer** the input preview lists the calls and runs none of them, as for callbacks.

**Getters** (*2027-01-02*). Each single-valued subject has `ui_get_<name>()` beside its setter, an enum's returning its own type. It is defined inline in `ui.hpp`, so one never called adds nothing to the firmware. A series has none: it has many values. The name cannot collide, since `get` is a reserved screen name (§13.4).

No transition animations. A full-screen transition on a monochrome SPI panel is slow enough to look worse than an instant cut.

### 12.5 Adjusting

*2026-12-31, runtime 1.2.0.* Next and previous can change the focused element's value instead of moving focus. A press starts it and a press finishes it.

| Event | Focus is moving | The element is being adjusted |
|---|---|---|
| Next, encoder clockwise | Next member | `U8G2GL_ADJUST_UP` |
| Previous, encoder anticlockwise | Previous member | `U8G2GL_ADJUST_DOWN` |
| Press | `U8G2GL_ADJUST_START`; if the element answers false, an ordinary press (§12.3) | `U8G2GL_ADJUST_FINISH`, then `press`, then `value_changed` if it was written |
| Long press | `long_press` | `U8G2GL_ADJUST_STOP`; no event |

- **One hook.** `virtual bool u8g2gl_obj::on_adjust_input(u8g2gl_adjust_t what)`, false by default, so an element that does not override it behaves as before. For `UP`, `DOWN` and `FINISH` it returns whether the value was written, and `value_changed` fires each time it was. A slider writes on each step; a list moves a highlight and writes on `FINISH`.
- **The state is the screen's**, `u8g2gl_screen::adjusting`, in a byte that was padding: there is one focused element, so one flag. No RAM. An element asks `is_adjusting()` to draw itself differently.
- **The press that starts it is used up**: it fires no `press`.
- **A step past the end is used up too**, so focus never moves by surprise. One event is one step; the framework does not time input (§12.1), so faster turning is the application sending more events.
- **It ends** without a `FINISH` when the element is hidden, by itself or an ancestor, or disabled, or when the screen is left. The element is sent `STOP`. What it has written stays written.
- **A ring of one** has nowhere to move to, so its member is asked as soon as it has focus and stays adjusting: a press finishes and carries on, and a long press puts back what was not chosen and still fires `long_press`, which is the way out of such a screen.
- **The slider and the number stepper adjust.** Each step writes the bound int subject, or the element's own value when nothing is bound, so what it controls changes as the encoder turns. The checkbox and the switch have two states, so a press is enough.

**The range.** Both have `min_value`, `max_value` and `step`, whole numbers, 0, 100 and 1 when left out. Steps count from the lowest value, and the last one stops at the highest even if it is short. A subject holding a value outside the range is shown at the nearest end and is not written back until a step moves it. The checks: a lowest value that is not below the highest, or a starting `value` outside them, is `U8G2GL_OUT_OF_BOUNDS`.

**How each looks.** Focus inverts the element, as any other (§12.2), and adjusting adds a mark: the slider's thumb fills, and so do the stepper's arrows. While inverted the thumb is a pixel smaller on every side, so that a filled one at an end does not run into the background; a thumb that would be left under 3 by 3 keeps its size. The stepper shows arrows only while it has focus, and leaves one out where there is no further to go.

**The number's format** (`format`) is text with one `%d` or `%i`, which may have `+`, `0` and a width; `%%` is a percent sign. `decimals` places a point: the value stays a whole number, so 215 with one decimal is 21.5. Anything else is `U8G2GL_FORMAT_MISMATCH`. This is less than `bind_text_fmt` takes, because the runtime writes these numbers itself and links no `snprintf()`. The widest number in the range has to fit beside its arrows (`U8G2GL_NUMBER_TOO_WIDE`, a warning).

### 12.6 Choosing

*2026-12-31, runtime 1.2.0.* Three elements choose one of several things and write an int subject, or an enum one (§8.1), which is an int subject holding its value's position.

- **A radio button** has a `value` of its own and is on while the subject holds it; a press writes it. The buttons on one subject are the group, so none is declared, and exactly one is on, or none when the subject holds something else. A press on the one that is on fires `press` and no `value_changed`. It takes one press, so it is never adjusted.
- **A selector and a list** hold the position of the chosen option, from 0, and are adjusted (§12.5). `UP` and `DOWN` move a highlight and write nothing. `FINISH` writes the subject, so `value_changed` fires only when the option is another one; `press` fires either way, before it, with the new value readable. `STOP` puts the highlight back. The ends stop, or lead round with `cycle`. A subject changed by the application moves the highlight, and one outside the options is shown at the nearest and written only by a choice.
- **Options** are one string with a bar between them; `\|` is a bar in one and `\\` a backslash, and any other backslash is itself. The runtime reads them where they are, in flash, and holds no table of pointers. One longer than 63 bytes is refused.
- **An enum subject's names** serve as the options when none are written, and may be written for `value`. Expansion replaces both (§13.6), so the passes after it, the firmware and the canvas see numbers and options.
- **A list the application fills** has `rows` above 0. Its rows are the collection `items` (§9.2), one string of `max_len`, stored and filled as any widget's. It compiles to `u8g2gl_row_list`, so a list with written options links none of that. When it is filled again with fewer rows, a highlight past the last moves to it and the value stays. Rows belong to `<u8g2gl_list>` itself: `<data>` is not inherited, so a widget extending it cannot have them.

- **An icon menu** (*3.4*) is a list with an icon for each option. The current icon is always in the middle and the row moves under it, so nothing scrolls. `dots` show the highlight, not the value, and are drawn only when some icon can be out of sight, whichever is the current one: a menu that always shows them all needs none. With `animate_duration_ms` the icons slide to their new places while the caption changes at once, and a turn during a slide carries on from where the icons are. Going round with `cycle`, each icon is drawn once, on whichever side is nearer, so a few small icons can leave a space at one end. What draws an image, a character or the dots is linked only by the setter that asks for it.

**How each looks.** A selector is drawn as the number stepper is, with its arrows. A list draws whole rows, each two pixels taller than the font, and scrolls only as far as brings the current one into view; when there are more than fit, a thin bar at the right shows where it is. The current row has a frame, and is filled while the list is adjusted. Then the rest of the list is not inverted, which is the one exception to §12.2: a list alone on its screen is always being adjusted, and would otherwise be a lit panel. A style's `invert` still inverts it. An icon menu marks its current icon in the same way, and is the same exception.

The checks are `U8G2GL_CHOICE_OPTIONS`, `U8G2GL_CHOICE_UNBOUND` and, for a `value` outside the options, `U8G2GL_OUT_OF_BOUNDS`.

---

## 13. The XML-to-Code Contract

This section is **normative**. It is the interface between the generator and the runtime — the two are built by separate work packages, and everything either side may assume about the other is stated here. Where earlier sections describe *what* an XML construct means, this one defines *exactly what code it becomes*.

### 13.1 How the generator knows what an attribute means — [D-17]

Every other decision in this section depends on this one. Given `<u8g2gl_label font="small_9">`, how does the generator know that `font` is valid on a label, what type it takes, and what to emit?

Three models were considered:

| Model | Mechanism | Verdict |
|---|---|---|
| **Direct setters, hardcoded** | Generator holds a built-in table of widget → setter signatures, emits `lbl.set_font(...)` | Readable output, zero runtime cost — but adding a widget means editing the generator, so custom elements (§6.5) become second-class |
| **Runtime property table** | Emit `u8g2gl_obj_set_property(&lbl, U8G2GL_PROP_FONT, v)`; classes register descriptors, as `lv_obj_property` does | Uniform and extensible, but pays runtime dispatch and type erasure for a lookup we can do at build time |
| **Build-time manifest, direct setters** ✅ | Each class *declares* its properties as data the generator reads; the generator emits direct setter calls | Extensible like the property table, emits code like the hardcoded model, costs nothing at runtime |

**Decision: the third.** Widget classes ship a declarative property manifest that the generator consumes at build time; the generated code contains direct, type-checked setter calls.

*Rationale:* LVGL needs `lv_obj_property` at *runtime* because LVGL Pro can load XML on-device in its editor. U8G2GL has no runtime XML — §6.5 already deleted the parser-bridge file for exactly this reason. We need the property *descriptor*, not the property *dispatch*. Paying for runtime lookup would buy nothing, and hardcoding the generator would make the custom-widget tier a fiction.

**The manifest is the `<api>` block that §6.5 already defines.**

**Two generation targets.** The same manifest drives both, mirroring LVGL Pro's `compile --target editor|cli`:

| Target | Emitted from the manifest | Cost |
|---|---|---|
| `firmware` | Direct setter calls (§13.7) | None beyond the calls themselves |
| `editor` | A class registry (construct-by-name), property thunks (set-by-name), static-child thunks (add-by-name) and, per `<data>`, a fill entry (fill-by-name, §9.4), compiled under `#ifdef U8G2GL_EDITOR` | Zero in firmware — compiled out |

The editor target exists because the designer must render arbitrary XML without running a C++ compiler in the browser ([ui_spec.md §UD-4](ui_spec.md)). It is the first real consumer of [PD-3]'s virtual base, and it is why the object model was specified as *ready for* dynamic construction even though firmware never uses it. Built-in widgets ship the same `<api>` declaration as custom ones — `u8g2gl_label.xml` sits beside `u8g2gl_label.hpp`. This unifies Tier 2 and Tier 4: they differ in *who wrote them*, not in how the generator handles them. The generator's knowledge of widgets is data, not code, and adding a widget requires no generator release.

```xml
<!-- runtime/widgets/u8g2gl_label.xml — ships with the framework -->
<widget name="u8g2gl_label" extends="u8g2gl_obj">
    <api>
        <prop name="text"      type="string" setter="set_text" default="" />
        <prop name="font"      type="font"   setter="set_font" required="true" />
        <prop name="align"     type="enum"   setter="set_align"
              values="left,center,right" default="left"
              emit="U8G2GL_ALIGN_{VALUE^^}" />
        <prop name="long_mode" type="enum"   setter="set_long_mode"
              values="clip,dots,scroll,scroll_circular" default="clip"
              emit="U8G2GL_LONG_{VALUE^^}" />
        <bind name="bind_text" type="string" setter="bind_text" fmt="bind_text_fmt"
              help="Sets the text shown to a string subject's value, as it is." />
        <event name="scroll_cycle" help="A scroll completed a cycle." />
    </api>
</widget>
```

`emit` gives the enumerator spelling. `required` drives a §15 diagnostic rather than a silent default. A `<bind>` takes `help`, as a `<prop>` does: what the binding does, in plain words, which the generated reference and the designer show. Every built-in binding has one. `<event>` declares a child event the class fires (§6.5): `name`, a `u8g2gl_trigger_t` value without its prefix, and `help`; it is inherited down `extends` as props are, and emits nothing.

`bind_text` is declared by `u8g2gl_label.xml` and `u8g2gl_button.xml`, not by `u8g2gl_obj.xml` (§8.4), so an element extending `u8g2gl_obj` inherits only the geometry bindings.

**`<variant>`: an element with more than one class** (*M-2 WO1*). A **framework** manifest may declare a second class that an instance compiles to for some values of one prop. One of the label's:

```xml
<variant class="u8g2gl_scroll_label" when="long_mode" values="scroll,scroll_circular"
         props="scroll_px_per_sec,initial_delay_ms,static_dwell_ms" />
```

`class` derives from the element's own class, and its header sits beside the manifest, as every framework class's does ([D-23]). `when` is the enum prop that chooses and `values` those of its values only this class takes; a value not known when generating chooses it too. `props` are the props only this class has setters for. A test holds all four to the headers. **Without `values`** (*2.1*), any value but the prop's own default chooses the class, which suits an attribute that is a number: `<variant class="u8g2gl_shadow_button" when="shadow" props="shadow" />` on the button. **Several conditions** (*2.2*): a class with more than one `<variant>` answers each of them, and an instance takes the first class, in the manifest's order, that answers all it asks for. So the label lists its scrolling class, its turned one, and last the one that is both, which the editor uses. A value not known asks for its own prop's first condition only. One prop may be a condition twice, for other values of it (*2.7*): `scroll` and `wrap` are both `long_mode`. An instance that asks for what no one class has is an error. **It is not part of the schema**: a project's manifest that declares one is refused, as for any unknown element, because a project's class is its tag ([D-12]).

**`<range>`: three props that are one constant** (*2.5*). A framework manifest names the props that make up a range and the setter they share. The slider's:

```xml
<range setter="set_range" min="min_value" max="max_value" step="step" value="value" />
```

The generator writes one call for whichever of them the author wrote, `ui_obj_volume.set_range(u8g2gl_range_of<0, 10>::value);`, with the declared default for the rest, and no call when none is written. The constant is named by its numbers, so equal ranges anywhere in the firmware are one constant of 12 bytes in flash, and an element holds only a pointer. `step` is left out by an element that is not adjusted. `value` is the prop checked against the range. An extending widget inherits it; a prop of its own with one of the names and another setter is no longer part of the range. Like `<variant>` it is not part of the schema, and neither is `number_format` on a `<prop>`, which marks the format above and names the prop with its decimals.

**`<constant>`: props that are one constant** (*2.8, runtime 1.2.1*). An element that shows a value has settings its design fixes, and a byte each in every object is RAM spent on nothing that changes. A framework manifest names them, in the order the constant takes them, and the setter they share. The gauge's:

```xml
<constant setter="set_dial" type="u8g2gl_dial" draw="gauge_style"
          props="start_angle,end_angle,ticks,major_every,tick_length,major_length,needle_length,needle_width,arc_width,track" />
```

The generator always writes the call, `ui_obj_speed.set_dial(u8g2gl_dial_of<u8g2gl_gauge_needle>::value);`, and leaves off the trailing settings that are at their defaults. Equal ones are one constant, and the object holds a pointer. `draw` names the enum prop whose value is a **function**, through its `emit`: the constant points at the code that draws that style, so the linker leaves out every style no gauge uses. The cost is that a program changes the value and not the look. The template's defaults are the manifest's, and a test holds them equal. The designer keeps a constant of its own for each object and rebuilds it as a setting changes. Inheritance and the schema are as for `<range>`.

**Where a new element's settings go.** What only the design decides goes in flash, by one of these two; RAM is for what changes while the program runs.

**`animated` is gone.** It existed solely to license static demotion, which §13.5 now replaces with the realisation rule ([D-18]). A manifest no longer declares whether its element animates; the generator determines per instance whether an object is needed.

#### `setter=` and `draw=` — the two emission targets

Per [D-18] an element may be realised as an object or as draw calls, so a manifest declares how each property reaches the display:

| Attribute | Meaning | Emitted as |
|---|---|---|
| `setter="set_text"` | A method on the element's class | `ui_obj_lbl.set_text("Hi");` |
| `draw="u8g2gl_draw_box"` | A free function taking the element's geometry and properties | `u8g2gl_draw_box(d, 4, 20, 96, 8, true, 0);` |

**The ten style properties are the exception** (*M-3 WO1*). Every element inherits them, their `setter=` names a `u8g2gl_style` setter, and they emit no call of their own: they go into the element's look (§10), `ui_obj_lbl.set_look(ui_looks[0]);`. A widget class that declares a function by one of those names in its own manifest is called like any other setter.

A manifest declaring `draw=` and no class is a drawing element (§6.2); it can still be bound, in which case the generated call carries an expression or a guard rather than a literal. A manifest declaring `setter=` has a class and produces an object when §6.1's rule calls for one.

**This resolves a real ambiguity.** The shipped manifests currently spell both as `setter=` — `u8g2gl_box.xml` uses `setter="drawBox"`, naming a U8G2 method, while `u8g2gl_label.xml` uses `setter="set_text"`, naming a runtime method. The same attribute meant two different things.

Two constraints apply to a `<bind>` declaration.

**A binding onto geometry must use [D-20]'s name for that axis** — `bind_x`,
`bind_y`, `bind_width`, `bind_height` — whether the prop is inherited or the
element's own. [D-20] resolves a bound coordinate's origin, its clamp and its
anchor by the binding's *name*, so a geometry prop reached under any other name
silently receives none of them.

**A binding that re-declares a setter already bound in its `extends` chain must
use the inherited binding's name**, and must declare a `type` that setter — or,
on a drawing manifest, the target prop — accepts. `<bind name="bind_when"
setter="bind_x" />` is refused on both counts.

Otherwise a manifest names its own bindings freely. Both constraints are checked
on widget and composite manifests alike, because a manifest is data ([D-17]) and
unvalidated data is a crash with extra steps. The diagnostic is
`U8G2GL_BINDING_ALIAS`; the type mismatch reuses `U8G2GL_TYPE_MISMATCH`.

#### `type="color"` on a drawing element's `<prop>`

The nine shapes take `draw_color` (*2.1*). It is not an argument of the shape's
function. The generator writes a scope around the call, which sets the colour and
puts the old one back:

```cpp
{
    const u8g2gl_color_scope color(display, U8G2GL_COLOR_0);
    u8g2gl_draw_box(display, 4, 4, 12, 8, true, 0);
}
```

Left out, the call is as it was. In `xor`, a shape U8G2 draws with some pixels
twice would put those back, so it gets `u8g2gl_invert_scope` instead: for each
64x8 tile the shape touches it collects the pixels the shape draws, then flips each
once. The manifest says which shapes those are, with `overlaps` on the prop:
`always`, `radius` (when the corners are round) or `!filled` (an outline). `overlaps`
is a framework manifest's only. The value is a literal, never bound, so a design
that inverts no curve links none of that code.

#### `prop=` on `<bind>` — a generated binding for a layout + C++ widget

A layout + C++ widget (§6.5) binds one of its own props with `prop=`, and writes
no C++ for the binding:

```xml
<prop name="signal" type="int" default="0" setter="set_signal" />
<bind name="bind_signal" type="int" prop="signal" />
```

The generator writes `bind_signal()` into the widget's generated base
(`<name>_view.hpp`), with a private observer that calls the prop's setter on the
class with the subject's value: at once when the binding registers, and on every
change. The class declares the setter, as it does for any setter prop, and
declares neither the bind method nor the observer. The setter marks the frame
dirty as every setter must (§11.2). An instance binds it like any binding,
`<wd_wifi bind_signal="wifi_signal"/>`, and generated init calls it with the
other bindings, last.

The class derives from its generated base, so it is incomplete where the base is
declared. The bind method and its observer are therefore templates whose
parameter defaults to the class, instantiated where init calls them, after the
class's header is included. The base stays one header: no generated `.cpp`, no
virtual call, and the binding costs what a hand-written one does, one pool slot
and one observer.

| Rule | Diagnostic, at the attribute at fault |
|---|---|
| `prop=` on a manifest that is not a layout + C++ widget. A plain class writes `setter=` naming a bind method it declares; a drawing element's `setter=` names its own prop (Q-9); a layout-only widget has no class | `U8G2GL_INAPPLICABLE_BIND_PROP`, at `prop=` |
| `prop=` and `setter=` on one `<bind>`: the method is generated under the binding's name | `U8G2GL_OVERCONSTRAINED`, at `setter=` |
| `prop=` naming no prop of the widget's own `<api>` | `U8G2GL_UNKNOWN_PROP`, at `prop=`, suggesting the closest props with a setter |
| `prop=` naming a prop with no `setter=` | `U8G2GL_MISSING_REQUIRED`, at `prop=` |
| A `type` the prop does not take: an `int` prop takes an `int` subject (an enum subject is one, §8.1), a `bool` a `bool`, a `string` a `string`; a prop of any other type is not bindable | `U8G2GL_TYPE_MISMATCH`, at `type=` (or at `prop=` for a prop no subject carries) |
| A binding name the class it extends already has, which the generated method would hide | `U8G2GL_DUPLICATE_NAME`, at `name=` |

`setter=` on `<bind>` keeps every meaning it has today, on every kind of
manifest.

#### Palette metadata on `<api>` — schema 0.5

`<api>` itself takes three optional attributes, read by the designer's Palette
([ui_spec.md §6](ui_spec.md)) and by nothing else:

| Attribute | Value | Limit |
|---|---|---|
| `label` | The element's display name, plain text — `"Label"` | 32 characters |
| `category` | The heading the Palette files it under, compared exactly, case included — `"Text"` | 24 characters |
| `description` | One line saying what it is | 120 characters |

```xml
<widget name="wd_service_list" extends="u8g2gl_obj">
    <api label="Service list" category="Text"
         description="A table of departures, one service per row, scrolling page by page when the rows do not fit.">
        …
    </api>
</widget>
```

Values are trimmed. An empty value, a value over its limit, or one running over
more than one line is `U8G2GL_INVALID_PALETTE_METADATA`: an author who writes the
attribute means something by it. **None is inherited through `extends`** — they
describe the element that declares them, and a widget extending `u8g2gl_obj` is
not an "Object". **None reaches generated code**: adding, rewording or removing
one changes no generated byte (§13.9), which the CLI's tests check. Every
framework manifest carries all three, and every drawing element's category is
`Drawing`.

#### The icon on `<api>` — schema 0.6

`<api>` also takes an optional `icon`, the Palette tile's icon, read by the
designer and by nothing else:

| Attribute | Value | Limit |
|---|---|---|
| `icon` | A [Lucide](https://lucide.dev) icon name from the vendored set (`cli/src/data/icons.json`), or one of Lucide's aliases for a renamed icon — `"train-front"` | Lowercase kebab-case, 48 characters |

```xml
<widget name="wd_train_formation" extends="u8g2gl_obj">
    <api label="Train formation" category="Indicators" icon="train-front"
         description="The carriages of a train in order, each drawn as a labelled frame.">
        …
    </api>
</widget>
```

The value is trimmed. An empty value, one that is not lowercase kebab-case or is
over 48 characters, or a name the vendored set has neither as a name nor as an
alias is `U8G2GL_INVALID_ICON`. An unknown name carries the one close match as
its suggestion ("did you mean `train-front`?") when exactly one name is within
two edits; with several, none is guessed. Aliases validate so that a manifest
written against an icon Lucide later renamed keeps validating after the vendored
set is updated. Like the palette metadata, **the icon is not inherited through
`extends`** and **reaches no generated code**, which the CLI's tests check.
Every framework manifest declares one. A Palette tile shows the element's own
icon, else its category's, else a generic one ([ui_spec.md §6](ui_spec.md)).

*Why the code names appear here and not in a list.* §15.3 makes diagnostic codes a stable contract, and the CLI's `DIAGNOSTIC_CODES` is where they are defined. A catalogue of them in this document would be a second copy that drifts, which is the argument this programme applies everywhere else. A code is named beside the rule that raises it, as `U8G2GL_UNKNOWN_FONT` is in §15.3.

**What an element does not use** (*V-1 WO2B*). Every element with a box inherits
the same style properties, and each draws with only some of them. `unused` on
`<api>` lists the others (`unused="padding,bitmap_mode"` on a label), so writing
one is `U8G2GL_INERT_ATTRIBUTE`, a warning, and the designer does not offer it.
The list is the element's own and is not inherited: a class that extends another
draws for itself. `excludes="<prop>"` on a `<prop>` names another that cannot be
written beside it, because only one of the two could be drawn (`glyph` and
`glyphs`): both written is `U8G2GL_OVERCONSTRAINED`. A name in either that is not
a property of the element is `U8G2GL_UNKNOWN_ATTRIBUTE`.

**The size it starts at.** `start_width="16"` and `start_height="9"` on a framework
manifest's `<api>` are the size the designer gives the element when it is added.

**What depends on another attribute** (*3.2*). Three more marks, in a framework
manifest only:

- `used_when="type=bar"` on a `<prop>`: it does nothing unless that prop has that
  value, written or by default. Writing it otherwise is
  `U8G2GL_INERT_ATTRIBUTE`, and the designer offers it only when it holds.
- `needs="font"` on a `bool` prop: `true` needs that other prop to have a value,
  its own or a style's, or it is `U8G2GL_MISSING_REQUIRED`.
- `column_each="type=bar"` on a series `<bind>`: while it holds, each place in the
  series needs a column of pixels, and a width with fewer is
  `U8G2GL_SERIES_TOO_LONG`, a warning.

**Icons for a choice** (*3.4*). Three more, in a framework manifest only:

- `type="images"` on a `<prop>`: names of images with a bar between them,
  `alarm|sound`. Each is a reference of its own, checked, found and renamed as an
  `image` prop's is. The images have to be one size, or it is
  `U8G2GL_IMAGE_SIZE_MISMATCH`. The setter takes one constant,
  `u8g2gl_images_of<16, 16, ui_image_alarm, ui_image_sound>::value`, so the same
  list in two menus is in flash once.
- `drawn_in="icon_font"` on a `string` prop: its characters are drawn in the font
  that prop names, not in `font`. Characters without it are
  `U8G2GL_MISSING_REQUIRED`, and it without characters is
  `U8G2GL_INERT_ATTRIBUTE`.
- `icons="images,glyphs"` on `<choice>`: the props that may hold an icon for each
  option. None written, or a number that is not the options', is
  `U8G2GL_CHOICE_OPTIONS`, and the designer's options editor moves, adds and
  removes an icon with its option.

### 13.2 Type mapping

| `<prop>` type | XML value | Emitted C++ | Validation |
|---|---|---|---|
| `int` | `12`, `#const`, expression | `int32_t` literal — **`int16_t` for coordinates** | Resolved to a literal at build time (§7.2). A **resolved coordinate** must fit `int16_t`, then is bounds-checked against its container. A manifest's `min` and `max` bound any other, and are written wherever the setter holds less than `int32_t` |
| `time` | Unix seconds, `0` to `4294967295` | `uint32_t` literal | As far as a `<time>` subject reaches (*V-1 WO2B*) |
| `bool` | `true` / `false` | `true` / `false` | — |
| `string` | text | `"..."` escaped, `PROGMEM` where the setter takes a `__FlashStringHelper` | Escaped for C++ string literals |
| `enum` | one of `values` | enumerator via `emit` pattern | Must be a member of `values` |
| `font` | font name | `ui_font_<name>` | Must exist in `globals.xml` `<fonts>` |
| `image` | image name | `ui_image_<name>` | Must exist in `<images>`. Marked `exact_size="true"`, the element must be the image's size and may bind neither side, because it passes its own size to U8g2 as the bitmap's (*V-1 WO2B*) |
| `subject` | subject name | `&ui_subject_<name>` | Must exist in `<subjects>`; type must match the binding |
| `style` | style name | `ui_style_<name>` | Must exist in a `<styles>` block in scope |
| `color` | `0`/`1`/`xor` | `U8G2GL_COLOR_*` | Monochrome set only (§10) |

All numeric coordinate attributes resolve to literal integers before emission ([D-7]) — no expression survives into generated code.

**Coordinates are `int16_t`.** That covers `x`, `y`, `width`, `height`, and any
anchor or constant they resolve from, because `u8g2gl_obj` stores them as
`int16_t`. Build-time arithmetic may use wider intermediate values, but a result
that doesn't fit `int16_t` is a validation error, never silently truncated. Other
`int` properties stay `int32_t`: a clock's epoch time (`set_time(uint32_t)`)
needs that width. The two checks are separate. Fitting `int16_t` asks whether the
value is representable at all; the bounds check (§7.2) asks whether it lies
inside its container.

### 13.3 The object tree — flat array with parent index

Per [A-3], XML nesting is a build-time construct. The generator flattens it.

1. **Expand composites first** (§13.6). The tree the flattener sees contains only concrete elements.
2. **Walk depth-first in document order.** Each object receives its index in emission order — which is therefore also draw order ([D-4]).
3. **Record the parent index**: the index of the enclosing object, or `U8G2GL_NO_PARENT` for objects directly under `<view>`.
4. **Emit the parent table** as a static array beside the object array.

```cpp
// Objects, in document order — index is draw order
static u8g2gl_label            statusbar_title;   // 0
static u8g2gl_clock            statusbar_clock;   // 1
static u8g2gl_label            body_message;      // 2

static u8g2gl_obj* const ui_screen_home_objs[] = {
    &statusbar_title, &statusbar_clock, &body_message,
};
static const uint8_t ui_screen_home_parents[] = {
    U8G2GL_NO_PARENT, U8G2GL_NO_PARENT, U8G2GL_NO_PARENT,
};
```

The parent index is `uint8_t`, and `U8G2GL_NO_PARENT` takes one of its values, so a screen holds at most **254** objects. Exceeding that is a hard validator error; the index does not widen. [D-21] considered `uint16_t` and rejected it: it would cost a byte on every object to serve screens nobody authors for a 128×64 display. Effective visibility and clipping are computed by walking *up* the parent chain at render time — depth is 2–4 in practice, so the walk is a handful of comparisons and no child lists are stored.

**A move walks the same table down** (*DB-2, runtime 0.25.0*). Moving an object carries its descendants (§7.1): the setter finds itself in the tree in scope, or the active screen's, and moves every later object whose parent chain reaches it, since a parent always precedes its children. [A-3] is unchanged — no child lists, no parent pointer, positions stored absolute — and the scan is paid only on a move, never per frame.

### 13.4 Identifier mangling

XML names are author-facing; C++ identifiers are generated. The mapping is total, deterministic, and collision-checked.

| Kind | XML | Emitted |
|---|---|---|
| Screen function | `<screen name="home">` | `ui_screen_home_init()` etc. |
| Screen-level object | `name="title"` | `ui_obj_title` (static, screen's TU) |
| Composite child | `title` inside instance `statusbar` | `ui_obj_statusbar_title` |
| Nested composite | instance `bar` → instance `clk` → `digits` | `ui_obj_bar_clk_digits` |
| Subject | `<int name="temperature">` | `ui_subject_temperature`, `ui_get_temperature()`, `ui_set_temperature()` |
| Font | `<bdf name="small_9">` | `ui_font_small_9` |
| Image | `<xbm name="icon_wifi">` | `ui_image_icon_wifi` |
| Style | `<style name="header">` | `ui_style_header` |
| Target | `<target name="compact">` | No identifier: each generated file's header comment (`// target: compact`), and `generate --target compact` |

**Rules.** Names match `[a-z][a-z0-9_]*` — lowercase, no leading digit, no double underscore. Reserved: anything beginning `u8g2gl_` (framework) or `ui_` (generated), or matching a C++ keyword. **A screen may not be named** `dispatch`, `display`, `event`, `font`, `get`, `handler`, `image`, `init`, `screen`, `set`, `style`, `styles`, `subject` or `subjects` (*V-1 WO2B*): an element's handle is `ui_<screen>_<element>`, so those names would share a start with U8G2GL's own functions. From 1.0, a new fixed `ui_` name starts with one of those words, and a new runtime function with `u8g2gl_`, so adding one cannot break a project. **Target names keep these rules too** (`U8G2GL_INVALID_NAME`), although a target emits no identifier: `<target name="default">` is refused, because `default` is a C++ keyword. **`wd_` is not reserved**: by [D-12] an element's tag *is* its C++ class name, so `wd_` names classes users write (`wd_service_list`, §6.6) and the generator never produces one — reserving it would forbid the convention §6.6 recommends. Composite instance names prefix their children with `_`. **A collision after mangling is a hard generate-time error naming both sources** — never silently renamed, because a silent rename would make the generated code stop matching the XML the author is reading.

**Every emitted object is named `ui_obj_<name>`** (2026-09-19). A bare name collides with the C standard library: an element called `clock` became `static u8g2gl_clock clock;`, which conflicts with `clock()` from `<time.h>` whenever that header is visible — and Arduino makes a lot of headers visible. A list of reserved C names can never be complete, because what's reserved depends on the platform's headers. A prefix removes the whole class of collision. The prefix is a fixed family, not the screen's name, because a screen's name could itself collide: a screen called `subject`, `font`, `image`, `style` or `screen` would put its objects in the same namespace as `ui_subject_*` and the other generated families. The screen's name wouldn't add uniqueness anyway, because each screen's objects are `static` in that screen's own translation unit. Application code never refers to these objects ([D-20] §4), so the prefix breaks nothing that code depends on.

**A `<builtin>` font's `name` is a U8G2 symbol, not an author-chosen name** (2026-09-28). The owner ruled: *"Fonts are input - we can't expect them to follow our naming conventions we should use whatever is provided and ensure ALL fonts are available."* A `<builtin>` name is therefore validated against the font list derived from the pinned U8G2 submodule — 2039 names in 2.36.18 — and is **exempt from the `[a-z][a-z0-9_]*` rule above**. 522 of those names contain capitals (`u8g2_font_helvR08_tr`, `u8g2_font_ncenB12_tr`), so the rule would otherwise put a quarter of U8G2's fonts, the Helvetica and Century Schoolbook families among them, out of reach.

**The name is not mangled.** A U8G2 font name already *is* the C identifier `u8g2.h` declares the array with, so `ui_font_` + the name is legal as it stands, and identity keeps the mapping one-to-one. Verified across the catalogue: all 2039 match `[A-Za-z_][A-Za-z0-9_]*`, none contains `__`, and 2039 names give 2039 distinct aliases. **Do not lowercase them.** Lowercasing collides with nothing in 2.36.18, which is exactly the trap: a later `..._helvr08_tr` beside `..._helvR08_tr` would fold two different fonts onto one alias, and it would arrive as a dependency bump rather than as a change someone reviewed. The alias reads redundantly — `ui_font_u8g2_font_helvR08_tr` — and that redundancy is the price of identity, not a wart to tidy away.

**`<bdf>` names are author-chosen and keep the rule in full.** Nothing else is exempt: subjects, styles, images, screens, elements and composites are unchanged.

**U8G2's 191 legacy `u8g_font_*` macros are refused**, even though they would compile. They are 1.x compatibility aliases for fonts the modern names already reach, so accepting them would double the name surface and buy no capability. The diagnostic says so, and points at the `u8g2_font_*` form.

### 13.5 Realisation — when an object is emitted

Per **[D-18]** this is one rule, applied per instance:

> An element gets an **object** if and only if it must remember something
> between frames, or something must hold a reference to it. Otherwise it
> compiles to draw calls.

Concretely, an object is emitted when *any* of the following holds:

- the element's class carries state between frames — a scroll offset, a blink
  phase, an animation lerp, collection storage;
- it has a `bind_*` attribute or binding child **and** its class is the thing
  that must observe the subject (a drawing element instead compiles the binding
  into its call — see below);
- it has an `<event_cb>` or event child;
- it is a member of a `<focus_ring>`;
- it is a composite, or has children;
- a parent composite's generated code holds a typed pointer to it — every named,
  class-backed element of a layout + C++ widget's `<view>`, which its class
  reaches as a member (§6.5; reason `typed_child_pointer`). A drawing element
  has no class, so it is never a member and stays draw calls;
Otherwise the generator emits draw calls. **Nothing about the element's tag
decides this** — a `<u8g2gl_label>` may be either, and so may a `<u8g2gl_box>`.

#### A bound drawing element inside a container is clipped

**A drawing element whose geometry is bound and which sits inside a container is
drawn inside that container's effective clip, exactly as an object child is.**
Draw calls are not otherwise clipped, so without this an overhanging draw-call
child would paint where the same element realised as an object would be clipped
— and realisation must not be observable ([D-18]). A child whose geometry is
*literal* needs no clip: §7.2 already refuses one that overhangs.

The guard costs nothing where it is not needed. It is emitted only where all
three conditions hold — a drawing element, an enclosing object, and a bound
argument — and the same decision serves the firmware and the editor scene, so
the two cannot disagree.

*Corrected 2026-10-06, by measurement.* This was originally written as a fourth
realisation condition: such an element "gets an object". That was unbuildable. A
drawing element has no class, so there is no object for it to get, and the only
reachable outcome was a refusal that would have made a bound box inside a
composite — a level bar in a card — unwritable. Banning a legitimate design to
preserve a rule whose purpose is that authors never notice realisation had the
cost and the benefit the wrong way round. Clipping reaches non-observability
directly. Measured against real U8G2 (`test/test_bound_child_clip.cpp`): a
bound-`x` box painted 30 pixels outside its container before the fix and a
bound-`height` box 56; both are 0 after, and an object control is 0 either way.

#### Bindings without an object

Because rendering is a full-frame redraw ([D-4]), a stateless element does not
need to *store* a bound value — the generated `render()` reads it at draw time:

```cpp
u8g2gl_draw_hline(d, 0, 11, 256);                              // static
if (ui_subject_wifi.get())                                      // bound hidden
    u8g2gl_draw_disc(d, 250, 4, 2);
u8g2gl_draw_box(d, 4, 20, ui_subject_level.get(), 6, true, 0);  // bound width
```

**The illustration is simplified.** A bound integer argument is emitted through the same clamp the object path uses — `u8g2gl_coord_bound(<container origin>, <subject read>)` — so both realisations agree, as the rule at the end of this section requires. The bare reads above show *where* the value is read, not the exact call.

**A draw call inside a container is placed from the container's current corner** (*DB-2, CLI 0.40.0*), so it follows a move (§7.1) as an object child does. Its position arguments — `x`/`y`, line endpoints, triangle vertices, a polygon's `x`/`y`, a circle's centre — are emitted as `u8g2gl_coord_bound(<container>.get_x(), <relative value>)`, the relative value being the written position less the container's designed corner, or the subject read for a bound one; sizes and radii are not positions and stay literal. A draw call directly under `<view>` keeps its literal position. The editor scene (format 7) records each draw call's `container` and each position argument's `axis`, and the canvas places them the same way.

Two consequences:

1. **Frame-dirty tracking moves to the subject.** With no object observing, the
   generator registers one frame-dirty observer per subject, not one per subject per screen. `u8g2gl_mark_dirty()` marks whichever screen is active, and activating a screen marks it dirty anyway; the only cost is an occasional extra frame when a subject changes that only an inactive screen uses
   — which is *fewer* observers than one per binding whenever two elements share
   a subject, and is what §11.2 already describes ("dirty tracking gates the
   frame, not the widget").
2. **Ancestor visibility folds into the expression.** §13.3 computes effective
   visibility by walking up the parent chain at render time. For an element with
   no object the generator walks it at *build* time and emits a single
   conjunction — `if (!ui_obj_bar.is_hidden() && ui_subject_wifi.get())` — which is
   strictly cheaper than the runtime walk it replaces.

The generator may hoist adjacent siblings sharing an identical condition into
one guarded block. It must **never reorder** to create that opportunity: draw
order is document order ([D-4]).

#### Font state on inline text

A text element with no object still needs `setFont` before `drawStr`, and it has
no `u8g2gl_state_saver` around it (§11.3 wraps object renders only). The
generator emits the `setFont` inline and tracks font state across consecutive
inline draws, so that neither redundant calls nor a label inheriting the
previous element's font can occur.

#### Why the old rule could not fire

The predecessor to this section demoted an element only if, first condition, *it
had no `name` attribute*. `[U-1]` subsequently made `name` **mandatory** — the
CLI errors on a missing name and the editor synthesises one and writes it into
the document — so no unnamed element could ever reach the generator and
**demotion was unreachable**. §6.2's deletion of `<u8g2gl_text>` rested on it,
and was therefore a promise the generated code did not keep.

The repair is not to special-case synthesised names. "Has no name" was only ever
a *proxy* for "nothing refers to this", and now that every element is named the
generator tests the real property directly. It can do so with certainty:
generated objects are `static` and file-local (§13.12), so nothing outside the
generated translation unit can refer to one, and every reference that exists —
bindings, focus rings, events, composite child pointers — is declared in the
project's own XML.

Realisation is **observable in the budget** (§18) and reported by `--json`
([D-16]), stating per element whether an object was emitted and which condition
caused it.

**Realisation must not be observable.** [D-18] makes object-or-draw-calls a generator outcome and never an authoring category, and that only holds if both produce the same behaviour. So a value reaching a draw call is **clamped exactly as the object path clamps it** — into `int16_t`, after the container origin is added (§7.2) — instead of wrapping in whatever narrower parameter the draw function happens to take. The same XML must behave the same way on either side of the realisation rule, because the author never chose the side.

### 13.6 Composite expansion

A composite (§6.4) produces a **container object** plus its children. Expansion
runs in four steps:

1. **Bind arguments to `<api>` props** — supplied attributes, then declared
   defaults. A missing required prop is an error.
2. **Substitute `$prop`** throughout the `<view>` subtree. A `type="subject"`
   prop substitutes the *subject name*, which the enclosing `bind_*` then
   resolves (§6.4) — a two-step resolution completing entirely at build time.
3. **Prefix every `name`** in the subtree with the instance name (§13.4).
4. **Emit the container**, then its children with `parent_index` pointing at it.
   Anchors and `#parent_width` / `#parent_height` inside the subtree resolve
   against the container's declared geometry ([D-20]), not the display.

Instantiating a composite twice yields two independent containers with distinct
identifiers. The generator holds typed member pointers to any child its own code
must reach ([D-6]); children reachable only from XML are ordinary tree members.

**A layout + C++ widget expands the same way**, with its class in place of the
container (§6.5): the container object is the widget's own class, every named,
class-backed element anywhere in its `<view>` — not only its direct children —
is a member that init hands over before configuring anything, and
`on_view_ready()` runs after the whole of init, a nested widget before the one
containing it. Each instance's members point at that instance's own elements.

**Inlining survives only as an optimisation.** Where a composite carries no
state, no bindings, no events and no focus members, its container adds nothing
observable and the generator may elide it, emitting the children directly. That
is a realisation decision under §13.5 and is reported in the budget — it is not
a separate authoring concept, and §6.4's semantics do not change when it
happens.

**Expansion runs first**, before flattening (§13.3), so the flattener sees only
concrete elements.

### 13.7 Emitted files and functions

**`u8g2gl_generated_config.h` is emitted alongside the screens** ([D-21]). It carries the static capacities computed from this document that something is sized by, the bindings per object and the total bindings (objects per screen and styles are in §18's report), and is included ahead of `u8g2gl_config.h`, whose `#ifndef` defaults then apply only to anything the generator did not set. `U8G2GL_MAX_TOTAL_BINDINGS` is the true sum across objects, not `objects × bindings`, which over-allocates whenever the worst-case object is not the typical one. It also defines `U8G2GL_UI_HAS_INPUT` (§12.1).


Per screen, one `.cpp`. Plus one `ui.hpp` umbrella; one unit each for subjects, fonts, images and styles (`ui_styles.cpp`); and `ui.cpp`, which holds `ui_init()`, the frame-dirty observers and the binding pool. There is one observer per subject rather than per screen (§13.5), so they can't live in a screen's unit. The pool is `static u8g2gl_binding_slot ui_binding_pool[U8G2GL_MAX_TOTAL_BINDINGS]`, and `ui_init()`'s first step hands it to the runtime with `u8g2gl_set_binding_pool()`, before anything binds (§16). A document with no bindings declares no pool and makes no call.

**The editor target emits different units from the same build** ([UD-4], §13.1). `generate --target-kind editor` writes the designer's class registry (`ui_editor_registry.cpp`) and a scene description (`ui_scene.json`) into `<output dir>_editor` by default, in place of the firmware units. `--target-kind firmware` is the default. The scene description carries a format version — 2 as of PR-04, which added the bound origin; 3 added a draw call's clip; 4 (schema 0.7) an object's `static_children`; 5 (PR-08) an object's `storage`, each `<data>`'s capacity and row layout as the generator laid it out; 7 (DB-2) a draw call's `container` and its positions' `axis`; 8 (F-1) a position binding's origin `container` and `axis`, read when it binds (§7.2) — so the designer can refuse a description it doesn't understand instead of misreading one. The editor host allocates each `storage` block with the scene's objects, hands the widget its view after the static children, and frees it with the scene.

**The registry's entries per class** (`src/editor/u8g2gl_editor.h`): construct-by-name, the rectangle, one set-by-name thunk per setter prop, one bind-by-name thunk per `<bind>` per subject type, one add-by-name thunk per `<element>` (a static child's access call, §6.5), and one fill entry per `<data>` (`u8g2gl_editor_data`, §9.4), `nullptr` when the class declares none. A fill entry carries each field's rules (type, an int's bounds, an enum's values, a repeated string's count and `max_len`), the capacity as a literal or an instance prop, and the thunk; `u8g2gl_editor_fill()` checks every row's cells against the fields before calling it. Beside each fill entry the generated unit `static_assert`s, with `std::is_invocable_v` over a SFINAE-friendly generic lambda, that the declared fields can call the access method, so a manifest that disagrees with its C++ fails the editor build with a message naming the widget and the data. Both targets are generated from the same validated project, and a parity test renders each and compares the draw calls one for one. That equality is what entitles the designer's canvas to call itself pixel-exact ([D-9]). The `--json` contract ([D-16]) reports the emitted paths for whichever target ran.

```cpp
void ui_screen_home_init();        // once at boot: construct, configure, bind
void ui_screen_home_activate();    // becoming active
void ui_screen_home_deactivate();  // leaving
uint32_t ui_screen_home_tick(uint32_t ms);   // returns next deadline ([D-15])
void ui_screen_home_render(U8G2& d);         // draw, document order
```

**Each framework class's header is found from its manifest, never built from its name** ([D-23]). A screen unit includes the header of every class it constructs, and nothing more; the path is the folder under the runtime's `src/` that the class's manifest was read from, as the CLI's manifest bundle records it, with the class name as the file (`widgets/label/u8g2gl_label.h`, or `widgets/label/u8g2gl_scroll_label.h` for a label that scrolls, §6.3). A project's own class is included as `<tag>.hpp`. Includes are sorted, so the set and order depend only on which classes are constructed (§13.9).

**Handles, storage and facades** (§9.2, PR-08). `ui.hpp` declares, beside each screen's functions, a typed reference `extern <class>& ui_<screen>_<element>;` to every named object written in the screen (its class forward-declared, so `ui.hpp` includes no widget header), and for each `<data>` on each instance a facade type `ui_<screen>_<element>_<data>_t` and its `const` object. The screen's unit binds each handle to its `static` object, declares each collection's storage — a `constexpr u8g2gl_rows_field` table, a `constexpr u8g2gl_rows_layout` and an `alignas(4) static uint8_t ui_rows_<element>_<data>[capacity × row bytes]` (§6.5's encoding), a block of no bytes having no buffer — and defines each facade's methods, which forward to the widget's `begin()`, access method and `commit()`. In the "set properties" step, after an object's setters and static children, it calls `attach_rows(<data index>, u8g2gl_rows(buffer, capacity, &layout))` once per sized block. Every composed name — handle, facade object and type, storage buffer, layout and field table — is checked against §13.4's table and each other (`U8G2GL_GENERATED_NAME_COLLISION`).

`init` is ordered: construct → set looks → set properties → register bindings → wire events → build the focus ring. A look already holds the outcome of §10's precedence, in which **an element's own attributes win over a named style**, so the order no longer decides it. Bindings are registered last so no observer fires against a partly configured object.

**Every widget class is default-constructible, and is configured exclusively through setters.** The generator emits a default construction followed by setter calls; it never emits constructor arguments. This is a binding requirement on the runtime, and it exists to sever a dependency: without it the generator would need to know each class's constructor signature, which would couple the generator's development to the runtime's and defeat the purpose of this contract.

**What the generator may not assume about the runtime:** the size or field layout of any class, base-class member offsets, allocation strategy, or anything about widget internals. It knows only class names, that they are default-constructible, their `<api>` manifests (§13.1), and that `u8g2gl_obj*` is a valid pointer to any of them. Everything else is the runtime's business and may change without regenerating.

### 13.8 Binding emission

```xml
<u8g2gl_label name="temp" bind_text="temperature" bind_text_fmt="%d°C" />
```

```cpp
ui_obj_temp.bind_text(&ui_subject_temperature, "%d°C");
```

The generator type-checks the format string against the subject's declared type and rejects a mismatch at build time (§8.4). Conditional flags emit similarly:

```cpp
ui_obj_wifi_icon.bind_flag_if_eq(&ui_subject_wifi_connected, false, U8G2GL_FLAG_HIDDEN);
```

The runtime has **one comparison overload per subject type**: an int subject's takes an `int32_t`, a bool subject's a `bool`. A bool subject's `ref_value` is therefore `true` or `false`, and is emitted as written. An integer literal beside both an `int32_t` and a `bool` overload would be ambiguous wherever `int32_t` is not `int` — on xtensa (ESP32) it is `long`, and a literal `0` converts to `long` and to `bool` at the same rank — so the host compiled what the ESP32 could not. With one overload, a hand-written integer reference on a bool subject converts to `bool` on every target: `0` is `false`, any other value `true`.

Event callbacks emit an `extern` declaration only; the definition is the user's, and its absence is a link error whose expected signature is stated in the generated header (§8.4).

### 13.9 Determinism

Generated output is a committed artefact ([D-11]) and appears in review diffs. It must therefore be **byte-identical for identical input**:

- objects and calls emitted in document order — never hash or set order;
- includes sorted lexicographically;
- **no timestamps** — the header carries source path, schema version, generator version, the target it was generated for and the file's own fingerprint, and nothing else, so regenerating an unchanged project produces an empty diff. The target is an *input* to the generator (§7.3), so recording it does not weaken determinism: the same inputs still produce the same bytes;
- floating point never appears in output (all arithmetic is integer, §7.2);
- diagnostics ordered by file, then line, then column.

A generator change that alters output without an input change is a breaking change and requires a generator version bump.

**Each file carries a fingerprint of itself** (CLI 0.47.45, V-1 WO2g): `// fingerprint: <value>` after the stamp of a C++ file, and the key `u8g2gl_fingerprint` after the marker of a JSON one. The value is 64-bit FNV-1a over the file's UTF-8 text without that line and with LF line endings, then the text's length in bytes, both in hex, so it is the same on every machine and in the browser, and git's CRLF does not move it. A file that does not match its own value has been edited since it was generated. The designer asks before it replaces or deletes one (ui_spec §6); `u8g2gl generate` does so with a warning, `U8G2GL_EDITED_FILE_REPLACED`. A file from an earlier version has no fingerprint, and nothing is said of it. It notices edits; it does not resist tampering. Changing the calculation would make every committed file look edited.

**The stamped version must be the version that ran** (CLI 0.47.19). `dist/` is not committed, and the version comes from the committed `package.json`, so a checkout that was updated and not rebuilt would generate old code and an old runtime floor under the new version. `npm run build` therefore records the CLI version it built, and a CLI with its `src/` beside it refuses every command when that record or its runtime stamp differs from the checkout's, saying to rebuild. `--help` and `--version` still answer, `--version` with a warning on stderr. An installed package has no `src/` and is never checked.

**How that is checked.** The committed goldens carry a fixed stamp — `// generator: 0.0.0-golden` — so they never churn on a version bump and change **only** when generated output genuinely changes. That makes the rule a one-line condition on a diff rather than something a test can express, because a test sees one commit and this rule is about the difference between two:

> If a golden under `cli/test/generator/fixtures/*/expected/**` changed and that fixture's **inputs** did not, the CLI version must differ from the merge base.

The input clause matters: editing a fixture's XML *is* an input change, and its golden should then move freely. The check is silent when a version is bumped without an output change, silent when both move together, and speaks only when the rule is broken — so it adds no friction to a routine bump.

*Why not a test.* Two test-shaped guards were tried and both were rejected, correctly. A literal version pinned in a test must be edited at every bump and still proves nothing; a test comparing the stamp to `package.json` passes at every version, so it cannot show that a bump *happened*. A lock file over the generated corpus was rejected as over-engineering. See §17.3 for where the condition runs.

### 13.10 What is never generated

The boundary matters as much as the contract:

- **The `U8G2` instance and display construction** — the application owns its hardware (§12.1).
- **Event callback bodies** — declarations only.
- **Custom widget implementations** — the generator emits calls into `wd_*` classes, never their internals ([D-6]).
- **The main loop** — the application drives `ui_handler()` ([D-15]).
- **Anything under `modules/` or the app's own sources** — generation writes only to the configured output directory ([D-11]).

### 13.11 Pipeline

```
XML → parse → validate → resolve → flatten → compile assets → emit → report
```

1. **Parse** all XML, retaining file/line/column for diagnostics.
2. **Validate** against the schema, then cross-file references — fonts, images, subjects, and element properties against their manifests (§13.1). Composite instantiation is validated on the same path as any other element, inside composites as well as screens, and a composite that instantiates itself directly or transitively is a hard error.
3. **Resolve** — expand composites (§13.6), evaluate constant arithmetic, resolve anchors and `#parent_*` to literals ([D-7], [D-20]), resolve `type="subject"` indirection.
4. **Flatten** to the object array and parent table (§13.3); apply demotion (§13.5); mangle and collision-check identifiers (§13.4).
5. **Compile assets** — BDF via `bdfconv`, PNG→XBM (§14).
6. **Emit** per §13.7, deterministically per §13.9.
7. **Report** the budget (§18), including which elements were demoted.

### 13.12 Worked example

```xml
<!-- screens/screen_home.xml -->
<screen name="home">
    <view>
        <status_bar name="bar" x="0" y="0" width="#screen_width" height="11"
                    title_subject="station_name" />
        <u8g2gl_hline name="rule" x="0" y="11" width="#screen_width" />
        <u8g2gl_label name="msg" x="0" y="16" right="0" height="12"
                      bind_text="service_message" font="small_9" align="center" />
    </view>
</screen>
```

```cpp
// generated/ui_screen_home.cpp — GENERATED, DO NOT EDIT
// Source: screens/screen_home.xml
// Schema: 0.4   Generator: u8g2gl 0.5.0   Target: default (SSD1322 256x64)

#include "ui.hpp"

static u8g2gl_obj      ui_obj_bar;              // 0  composite container
static u8g2gl_scroll_label ui_obj_bar_location; // 1  child of ui_obj_bar
static u8g2gl_xbm      ui_obj_bar_wifi_icon;    // 2  child of ui_obj_bar
static u8g2gl_clock    ui_obj_bar_clock;        // 3  child of ui_obj_bar
static u8g2gl_label    ui_obj_msg;              // 4
// "rule" is not here — no object required

static u8g2gl_obj* const ui_screen_home_objs[] = {
    &ui_obj_bar, &ui_obj_bar_location, &ui_obj_bar_wifi_icon, &ui_obj_bar_clock, &ui_obj_msg,
};
static const uint8_t ui_screen_home_parents[] = {
    U8G2GL_NO_PARENT, 0, 0, 0, U8G2GL_NO_PARENT,
};

void ui_screen_home_init() {
    // This screen's tree, so a container moved during init carries its contents
    const u8g2gl_event_scope tree_scope(ui_screen_home_objs, ui_screen_home_parents, 5);
    // Looks first: constants in ui_styles.cpp, one for all that look the same (§10)
    ui_obj_bar_location.set_look(ui_looks[0]);           // font="small_9"
    ui_obj_bar_clock.set_look(ui_looks[1]);              // font="clock_small_7"
    ui_obj_msg.set_look(ui_looks[2]);                    // font="small_9" align="center"

    ui_obj_bar.set_coords(0, 0, 256, 11);

    ui_obj_bar_location.set_coords(0, 0, 204, 11);       // right="52" → 256-52
    ui_obj_bar_location.set_long_mode(U8G2GL_LONG_SCROLL);

    ui_obj_bar_wifi_icon.set_coords(204, 0, 12, 11);     // right="40", width=12
    ui_obj_bar_wifi_icon.set_src(ui_image_icon_wifi);

    ui_obj_bar_clock.set_coords(216, 0, 40, 11);         // right="0" → 256-40
    ui_obj_bar_clock.set_blink(true);

    ui_obj_msg.set_coords(0, 16, 256, 12);               // right="0" → width 256

    // bindings registered last — §13.7
    ui_obj_bar_location.bind_text(&ui_subject_station_name);
    ui_obj_bar_wifi_icon.bind_flag_if_eq(&ui_subject_wifi_connected, false, U8G2GL_FLAG_HIDDEN);
    ui_obj_bar_clock.bind_time(&ui_subject_system_time);
    ui_obj_msg.bind_text(&ui_subject_service_message);
}

uint32_t ui_screen_home_tick(uint32_t ms) {
    // This screen's tree, so a container moved from a tick() carries its contents
    const u8g2gl_event_scope tree_scope(ui_screen_home_objs, ui_screen_home_parents, 5);
    uint32_t next = U8G2GL_IDLE;
    next = u8g2gl_min(next, ui_obj_bar_location.tick(ms));
    next = u8g2gl_min(next, ui_obj_bar_clock.tick(ms));
    next = u8g2gl_min(next, ui_obj_msg.tick(ms));
    return next;
}

void ui_screen_home_render(U8G2& d) {
    // Every object goes through u8g2gl_render_object(), never obj.render():
    // the wrapper checks effective visibility, sets the effective clip window,
    // and saves and restores draw state, so nothing paints outside its
    // container. Calls stay in document order, draw calls included.
    u8g2gl_render_object(d, ui_screen_home_objs, ui_screen_home_parents, 0);  // ui_obj_bar — container
    u8g2gl_render_object(d, ui_screen_home_objs, ui_screen_home_parents, 1);  // ui_obj_bar_location
    u8g2gl_render_object(d, ui_screen_home_objs, ui_screen_home_parents, 2);  // ui_obj_bar_wifi_icon — hidden checked by the wrapper
    u8g2gl_render_object(d, ui_screen_home_objs, ui_screen_home_parents, 3);  // ui_obj_bar_clock
    u8g2gl_draw_hline(d, 0, 11, 256);                                         // "rule" — no object
    u8g2gl_render_object(d, ui_screen_home_objs, ui_screen_home_parents, 4);  // ui_obj_msg
}

static constexpr u8g2gl_screen_desc ui_screen_home_desc = {
    ui_screen_home_objs, ui_screen_home_parents, 5,
    ui_screen_home_init, ui_screen_home_activate, ui_screen_home_deactivate,
    ui_screen_home_tick, ui_screen_home_render,
};
u8g2gl_screen ui_screen_home(ui_screen_home_desc);
```

Every mechanism appears here: composite expansion with prefixed names and a real
container ([D-18]), anchor resolution against the target width, `rule` realised
as a bare draw call while every other element earned an object (§13.5), deadline
aggregation ([D-15]), bindings registered last, and a header carrying versions
but no timestamp.

**A screen is two objects.** `u8g2gl_screen_desc` holds everything that never
changes, so it is a constant and stays in flash. `u8g2gl_screen` holds a pointer
to it, the frame's dirty flag and the focus position: 8 bytes of RAM per screen
on a 32-bit target, held there by a `static_assert`. An application passes the
`u8g2gl_screen` around and reads the rest through its `desc`.

**Changing it at run time.** The generated constants cannot be written: that is a
compile error. The pointer can, and the runtime never assumes it points to flash.
Firmware that needs to change a screen's ring, events, objects or lifecycle
functions copies `*ui_screen_home.desc` (and `*ui_screen_home.desc->input`) into
its own RAM, edits the copy and points `ui_screen_home.desc` at it, paying the RAM
only then. The rule: swap while the screen is not active. If it is, call
`u8g2gl_set_active_screen(nullptr)` first and activate the screen again after,
because leaving a screen unfocuses it and runs its `deactivate_fn` through the
description it has at that moment. The generated tick and render functions name
the generated arrays, so a new object list needs its own of both to be drawn.

**Note what changed from the previous draft of this example.** `rule` carries a
`name`, as [U-1] requires, and is *still* emitted as a draw call — because
realisation now tests whether anything refers to the element rather than whether
it was named. `bar` exists as an object where it previously vanished, which is
what gives `#parent_height` and `right="52"` inside the composite something to
measure against.

## 14. Assets & Fonts

### 14.1 Fonts

`<bdf>` declarations are compiled by **`bdfconv`**, U8G2's own tool.

**`bdfconv` ships as WebAssembly — [Q-2], closed by PR-04b.** It is a C program in the U8G2 source tree with no published binaries, so U8G2GL compiles it from the pinned submodule with **Emscripten 5.0.3** and commits the resulting Wasm as a data artefact. Its provenance — the U8G2 commit and the Emscripten version — is recorded in `cli/src/data/bdfconv/bdfconv-source.json`, and the single command that regenerates it is documented beside it in `cli/src/data/bdfconv/README.md`. Emscripten is needed only to regenerate the artefact, never to build or test the CLI.

The CLI and the designer load the same artefact, so font compilation has one implementation rather than two, and it runs client-side in the browser ([UD-2]).

*Why a committed binary is acceptable here.* A reviewer cannot read its diff, so it has to be re-derivable instead: the rebuild is byte-identical, the output equals native `bdfconv` byte for byte, and converting U8G2's own public-domain `4x6.bdf` reproduces `u8g2_font_4x6_tr` byte for byte in a pinned test. Those three properties are the whole justification — without them this is an opaque blob. The precedent is the display catalogue ([D-14]): generated data, committed, with provenance.

**`range` selects codepoints, and an absent `range` means no filter.** The grammar is a comma-separated list of single codepoints and `a-b` ranges, each hexadecimal (`0x20`) or decimal — `range="0x20-0x7F,0xE000-0xE01F"`. Anything else is a named error. A `<bdf>` without `range` compiles **every codepoint the BDF contains**: an optional filter attribute that silently filters when omitted is a trap, and `bdfconv`'s own `*` default of 32–255 would quietly drop every glyph a project needs above ASCII. The cost of omitting it is reported rather than hidden — §18's budget shows the compiled size, which is where a font pulling in a full CJK or symbol block becomes visible.

**Range presets, and the glyph-range warning.** *2026-11-20 (E-2k2).* The designer's `<bdf>` form offers `range` presets, each with its compiled size from the in-page `bdfconv`: **All** (no `range`), **Printable ASCII** (`0x20-0x7E`), **Latin-1** (`0x20-0x7E,0xA0-0xFF`), **Digits and time** (`0x20,0x2B-0x3A`), and **Only what this project uses**, derived from the project's static text: every `string` prop's literal value and the literal part of every binding's format, by the font each element draws in (`cli/src/core/fonts/static-text.ts`). The derived preset is flagged unsafe for a font that an element bound to a string subject draws in, naming the elements, because live data can carry characters design time cannot see; sample values join the derivation once they exist. Choosing a preset writes `range` as one undo stop. The validator reads the same static text: where it uses a character a ranged `<bdf>` leaves out, it warns `U8G2GL_GLYPH_OUTSIDE_RANGE` (§15), naming the characters, because U8G2 draws nothing for a missing glyph. It is a warning, not an error, it changes no generated output, and built-in fonts are not checked, since their glyph sets are U8G2's and are not guessed.

`bdfconv`'s mapping language also offers `>` remapping and `~` exclusion. Those are not range selection — they rewrite which glyph sits at which codepoint, which is font *authoring* and belongs to the Phase 4 BDF editor (§20) where the author can see the result, not to a build attribute whose effect is invisible until it renders. Schema surface is permanent once authors write XML against it (§1.5).

`<builtin name="u8g2_font_6x10_mr" />` references U8G2's bundled fonts with no compilation step — it emits a reference to a symbol U8G2 already provides, so it needs no `bdfconv`, no packaging, and no licensing consideration beyond what the user accepted by linking U8G2 (§22.1). **This is the default path** and covers several hundred fonts; `<bdf>` exists for when a project genuinely needs its own typeface.

**What a built-in font's name says, and what it looks like.** *2026-11-15 (E-6).* The designer helps an author choose among U8G2's 2039 bundled fonts (ui_spec §6.4) with two pieces of data, both derived from the pinned U8G2 as the catalogue is ([D-14]):

- **The facts in the name.** U8G2's font build tool names every font `u8g2_font_<name>_<box><set>` (`extern/u8g2/tools/font/build/build.c`, `gen_font()`; the wiki's `fntlistall` documents the same scheme). The box is `t` transparent, `h` common height, `m` monospace or `8` 8×8; the set is `f` full (32–255), `r` reduced (32–127), `u` uppercase (32–95), `n` numbers, `e` extended, or a font's own named postfix (`_cyrillic`, `_all`, or none). Core's `fontFacts()` (`cli/src/core/catalogue/font-facts.ts`) decodes them from one table. A postfix that is only a number (`_72_73`, `_1`) means a different map file or Unicode block per font, so the 19 fonts that use one are reported as unknown rather than guessed, and a test lists them, so a U8G2 upgrade that adds another is a visible diff. The heights come from each font's own header, as before (`u8g2-font-heights.json`).
- **How wide its characters are.** *2026-12-31.* `u8g2-font-widths.json`, written by the same catalogue build, holds each font's narrowest and widest character, read from its glyph data as `u8g2_GetGlyphWidth()` reads it. Equal, the font is fixed-width. The name's box can't say this: 870 fonts are fixed-width, and 468 of them are not marked `m` or `8`. A font whose letters match but whose symbols are double width counts as proportional. The designer's font picker uses it.
- **A sample drawn by U8G2 itself.** A picker row's sample is drawn ahead of time, so 2039 rows cost one file rather than 2039 injections into the editor Wasm (§9.5). Instead of drawing them live, `npm run build:font-samples` in `cli/` builds `tools/font-samples/` — a host program, outside the root build and ctest, that links the vendored `u8g2_fonts.c` — and draws `AaBbGg 0123` (the digits, for an `n` font; the first glyphs, for a font that has neither) in each font at its own size, cropped to the drawn width and the font's own height, one bit per pixel. Its font table is generated from `u8g2-fonts.json`, so no list is typed by hand and a font U8G2 does not have is a compile error naming it. The output, `cli/src/data/u8g2-font-samples.json`, is committed: 2039 samples, 1.25 MB (295 kB gzipped), byte-identical across a clean rebuild. The designer imports it dynamically, so it is a chunk of its own, fetched when a picker first opens and never part of the initial page; it needs no server route. It ships inside the CLI package's designer, and the CLI itself never reads it.

**U8G2's large fonts are guarded at compile time.** *2026-11-15 (E-7).* U8G2 compiles its 63 fonts over 32 KB only where `U8G2_USE_LARGE_FONTS` is defined. `u8g2.h` defines it when `unix`, `__unix__`, `__arm__`, `__arc__`, `ESP8266`, `ESP_PLATFORM` or `__LUATOS__` is, and lets a project define it itself. `u8g2_fonts.c` wraps each large font's **definition** in `#ifdef U8G2_USE_LARGE_FONTS` … `#endif`, but `u8g2.h` declares every font unconditionally. So a `<builtin>` naming one compiles everywhere and, on a platform without the macro (AVR, for example), fails only at link time with a bare undefined reference.

- **The list is extracted, never typed** ([D-14]'s pattern). The catalogue build (`npm run build:catalogue`) reads every font defined inside one of those blocks (`findLargeFonts()`, `cli/src/node/font-symbol-builder.ts`) and writes them, sorted, to `cli/src/data/u8g2-large-fonts.json` beside the font list. Any shape U8G2 does not write is a build error: another conditional, a nested or unterminated block, an empty block, or a name that is not in `u8g2-fonts.json`. A test recounts the blocks from the source with a separate, naive reading. Core reads the list through `isLargeFont()` (`cli/src/core/catalogue/large-fonts.ts`), which both the generator and the designer use.
- **The check is generated where it can be answered.** The validator knows a target's display, not its MCU, so it cannot tell whether the macro will be defined, and it does not warn: on the ESP32 and ARM boards U8G2 already covers, a warning would be wrong every time. Instead `ui_fonts.cpp` emits, after `#include <U8g2lib.h>` (which decides the macro) and for each large `<builtin>` in declaration order:
  ```cpp
  #ifndef U8G2_USE_LARGE_FONTS
  #error "u8g2_font_X is one of U8G2's large fonts (over 32 KB), which U8G2 compiles only where U8G2_USE_LARGE_FONTS is defined (see u8g2.h). Choose a smaller font, or define U8G2_USE_LARGE_FONTS if this platform supports arrays over 32 KB."
  #endif
  ```
  The board's own compiler then stops with the font's name and both fixes. The message cites `u8g2.h` and lists no platforms, so it cannot go stale when U8G2 changes the list. A project with no large font generates exactly what it did before.
- **The failure is tested, not just the text.** `test/large_font_guard/` commits a generated project that uses `u8g2_font_unifont_t_gb2312`. CTest compiles its `ui_fonts.cpp` against U8G2's real headers twice: without the macro it must fail with the guard's message naming the font, and with `-DU8G2_USE_LARGE_FONTS` it must compile. Linux compilers predefine `unix` and `__unix__` and Apple's do not, so both builds undefine every name `u8g2.h` checks. The result is then the same on every host, and the control proves the undefines break nothing else.

**How the designer adds a font.** *+ Built-in font* opens the font picker and adds `<builtin name="…"/>` for the font chosen. *+ BDF font* opens the file chooser over the project's `.bdf` files, or imports one into `fonts/` through the design server's existing `PUT /api/file` with "must not exist", so nothing is overwritten, and adds `<bdf name="…" src="…"/>` with the name derived from the file. Each is one edit of `globals.xml` and one undo stop; the import itself is a file write, which undo does not remove.

**Provenance.** For `<bdf>` fonts the CLI records the source path and any adjacent licence file in the generated header. This is a convenience so the user can audit what ended up in their firmware — not an obligation U8G2GL incurs. A user-supplied font is the user's asset on the user's terms; see §22.1.

### 14.2 Images

```xml
<xbm name="icon_wifi" src="assets/wifi.xbm" />
<convert name="logo" src="assets/logo.png" width="32" height="32"
         mode="threshold" threshold="128" />
```

`mode` is `threshold` (default) or `dither`. v0.1 made Floyd–Steinberg dithering the headline example; that is the wrong default for UI iconography at 16×16, where dithering produces visual noise and a hand-tuned threshold is almost always better. Dithering remains available for photographic content.

**`width` and `height` declare what the asset is; they do not resample it.** A PNG whose dimensions differ from the declared size is refused, naming both sizes. A resampling filter would be a permanent design commitment and a determinism surface — the filter choice and its rounding both become things `generated/` depends on (§13.9) — and resample-then-threshold is exactly where monochrome art turns to mush. Refusing is diagnosable today and can become resizing later without invalidating a single existing document; silent resampling could never be withdrawn.

**The conversion is specified exactly, because two implementations must agree on it.** The designer's side-by-side preview (ui_spec §12) and the CLI run the same pipeline, and a written rule is what keeps them in step:

- Alpha is composited over **white**, so a transparent pixel stays clear.
- Luminance is **Rec. 601**, in integer arithmetic.
- **`Y < threshold` sets the bit** — a pixel darker than the threshold is drawn in the foreground colour. This matches ImageMagick's convention and suits dark-on-light icon art. Should light-on-dark art ever be needed, an explicit `invert` attribute is additive (§1.5).
- `threshold` defaults to **128**.
- `dither` is Floyd–Steinberg, left to right, with the remainder carried to the below-right neighbour.
- **Adam7-interlaced PNGs are refused**, rather than silently de-interlaced.

All bitmap data is emitted `PROGMEM` and drawn with `drawXBMP`.

**How the designer adds an image.** *2026-11-15 (E-6).* *+ XBM image* and *+ Converted image* open the file chooser over the project's `.xbm` or `.png` files, or import one into `images/` as a font is imported (§14.1), and add the element with its `src` and a name derived from the file. A `<convert>` also gets its `width` and `height`, read from the PNG's IHDR chunk, so the declared size is the file's own and the refusal above never fires for a new image; if the header cannot be read, both are left empty for the author, and the validator flags them.

---

## 15. Diagnostics & Developer Experience

Per §1.2 this is a primary feature, not polish.

### 15.1 Requirements

Every diagnostic must carry **file, line, column**, the offending text, and where possible a suggestion:

```
error: screens/screen_home.xml:14:32
   unknown font 'small_9'
   |
14 |     <u8g2gl_label font="small_9" ... />
   |                       ^^^^^^^
   = 3 fonts are declared in globals.xml: small_09, tall_12, clock_small_7
   = did you mean 'small_09'?
```

- A diagnostic with no suggestion ends with the address of its code's entry in the manual, `= more: https://u8g2gl.com/help#off_panel`. It is printed once per code per run, on the first such diagnostic in printed order. A usage error carries none. Under `--json` every diagnostic with an entry carries the address as `help` (§15.3). The entries are `docs/reference/messages.md`, which the address forwards to; a code is never renamed or reused, and its entry is never removed.
- Unknown identifiers (fonts, images, subjects, elements, styles) suggest the nearest declared name by edit distance.
- An unknown `setup=` display suggests near matches from the display catalogue (§5.2); a page-mode constructor is rejected with its `_F_` equivalent named.
- Geometry errors report computed values: `element extends to x=-8, display is 256px wide (0..255)`; an element past the panel's far edge is a warning that says how far: `runs 8px past the display's right edge along x` ([D-20]).
- Over-constrained anchors name all three conflicting attributes.
- A report that an attribute should not be there (an unknown attribute, on an element, a `<style>` or a project element; a `style_*` that is no override; an anchor on an element with no box) is located at the attribute's **name**. A report about what an attribute says is located at its **value**, an unknown font in a `<style>` included.
- `bind_text_fmt` conversion mismatches report both the format specifier and the subject's declared type.
- Capacity declarations that exceed a configured RAM budget produce a warning naming the widget and the byte count.

### 15.2 Validation Without Generation

`u8g2gl validate` runs the full check and emits no files — suitable for CI and for editor integration.

### 15.3 Every Command Is Machine-Readable — [D-16]

**`--json` is supported on every command that produces output, and the JSON is a specified contract, not a debug dump.**

*Rationale:* §1.2 makes AI-assisted authoring the primary value, and §5.2 demonstrates the shape of the problem — a tool whose knowledge is reachable only as formatted text forces every non-human consumer to scrape it, and confines them to the questions the flag set anticipated. An agent iterating on a screen needs to read a validation failure and act on it; a skill needs to enumerate displays or fonts; CI needs to compare budgets between builds.

| Command | JSON contains |
|---|---|
| `init` | Files written, the project's name and display (absent without `--display`), and the next step; a refusal's diagnostic (`U8G2GL_INVALID_NAME`, `U8G2GL_UNKNOWN_DISPLAY`, or `U8G2GL_PROJECT_EXISTS` for a file already there) |
| `validate` | Diagnostics with code, severity, file, line, column, message, suggestions, help |
| `generate` | Files written, plus the §18 budget as structured figures |
| `render` | Per screen: the PNG file written, the display size, notes, and each element's name, tag, rectangle in display pixels and whether it was drawn, hidden or a placeholder; plus the target, sample set, time and scale drawn |
| `find` / `catalogue` | `{ "displays": [...] }`: display records per §5.2; `find --compare` its own object |
| `display` | One record per §5.2, and its constructor snippet (§16) |
| `fonts` | `{ "fonts": [...] }`: built-in fonts with heights and character sets |
| `elements` | Every element and part, or one described |
| `design` | The server's address, port and process, and whether it was already running |
| `toolchain` | Which Emscripten is used and why; where it is; what `install` did |

**The rules every command keeps** *(2026-12-29, V-1, CLI 0.47.46).* They are what a script may rely on through 1.x (`docs/reference/compatibility.md`), and `cli/test/integration/json-contract.test.ts` holds every command to them, a new one included:

- **One object on stdout, and nothing else,** on success and on failure. Never a bare list, which could not gain a field.
- **A failure always says why in `diagnostics`,** with `errors` and `warnings`. There is no other field for a problem. `generate --check` with stale files is the one exit 1 without an error: `files` is the answer.
- **A field with nothing to say is left out,** never `null` or an empty text. A diagnostic that is in no file has no `file`, `line` or `column`. An empty list is an answer: none.
- **Exit 0 done, 1 the project or the work failed, 2 the command was used wrongly.** Exit 2 and `U8G2GL_USAGE` always go together, in one shape for every command. What has to be looked up (a display, a screen, an element) and is not there is exit 1, with a code of its own.
- **Fields and codes stay; new ones may appear.**

Two properties make this useful rather than decorative:

1. **Diagnostics carry a stable machine code** (`U8G2GL_UNKNOWN_FONT`) alongside the human message, so a consumer can branch on the failure kind without parsing prose that will be reworded. The codes `u8g2gl.xml` reports (§5.1):

   | Code | When |
   |---|---|
   | `U8G2GL_UNKNOWN_ATTRIBUTE` | An attribute that tag does not take, in any file (§5.1). Error, at the name, with suggestions. The project is still validated |
   | `U8G2GL_MALFORMED_XML` | A child element that tag does not take, or text between tags, at the tag; also a file that is not well-formed. The file is withheld, and nothing else is reported about it |
   | `U8G2GL_REMOVED_ATTRIBUTE` | A pin or `<bus>` ([D-22], §15.4). Never also `U8G2GL_UNKNOWN_ATTRIBUTE`. The project is still validated |
   | `U8G2GL_UNKNOWN_SCHEMA_VERSION` | A `schema` the CLI does not accept, `""` included. Not reported for a project the parser withheld (CLI 0.20) |
   | `U8G2GL_TARGET_NO_DISPLAY` | A `<target>` whose `<display>` names no `setup`, or that has none (§5.1, U-1). A **warning** from `validate` and the designer, at the `<target>` tag, and geometry is not checked against that target; an **error** from `generate` for the target it builds, which writes nothing. Before, a missing `setup` was `U8G2GL_MISSING_REQUIRED` and withheld the project |

   And those a widget manifest's `<data>` and `<element>`, and a screen's static children, report (§6.5, CLI 0.23):

   | Code | When |
   |---|---|
   | `U8G2GL_INVALID_DATA_DECLARATION` | A `<data>` on a manifest with no class of its own (a layout-only widget or a drawing element); an `access` that is not a C++ identifier; a `capacity`, `repeat` or `max_len` that is neither an int literal nor an int prop of the widget; a field type no row can carry; a bound its type does not take (`repeat` only on a string); a non-integer `min`/`max`, or `min` above `max`; an enum with no values. The same code for an `<element>` with no class, a non-identifier `access`, or an `<arg>` whose type no literal can be or an enum with no values. Error, at the attribute |
   | `U8G2GL_INVALID_ENUM_VALUE` | An unknown `<field>` or `<arg>` type, with the allowed types as suggestions; a static child's enum argument outside its values |
   | `U8G2GL_DUPLICATE_NAME` | A `<data>`, `<field>`, `<element>` or `<arg>` name written twice in its scope |
   | `U8G2GL_UNKNOWN_ATTRIBUTE`, `U8G2GL_MISSING_REQUIRED`, `U8G2GL_TYPE_MISMATCH` | A static child's attribute its `<element>` does not declare (with suggestions); an argument not written; an `int` argument that is not an integer literal |
   | `U8G2GL_UNKNOWN_COMPONENT` | An unknown child of a widget that declares static children, naming the ones it takes |

   And those for fonts and images (§6.5, §14.1, CLI 0.24):

   | Code | When |
   |---|---|
   | `U8G2GL_VIEW_BASE_INCLUDE` | A layout + C++ widget's class header (`<name>.hpp` beside its manifest) does not include its generated base by a quoted relative path that resolves to `<output dir>/<name>_view.hpp`, such as `"../../generated/<name>_view.hpp"` from `widgets/<name>/`. Error, at the first include naming `<name>_view.hpp` (or line 1 when there is none), giving the line to write as its suggestion: no build has `-I generated` (§16), so the class would compile nowhere. Reported by `validate`, `generate` and the designer's editor build alike |
   | `U8G2GL_WIDGET_ASSET_SYMBOL` | A widget's own C++ (a `.cpp`, `.cc`, `.h` or `.hpp` in its directory) names a generated font or image symbol (`ui_font_…`, `ui_fontdata_…`, `ui_image_…`). Error, at the symbol, telling the author to take it through a `type="font"` or `type="image"` prop. Comments and string literals are not read; application code is never scanned. Reported by `validate`, `generate` and the designer's editor build alike |
   | `U8G2GL_GLYPH_OUTSIDE_RANGE` | Static text (a string prop's literal, or a binding format's literal part) uses a character its `<bdf>` font's `range` leaves out, naming the characters. Warning, at the attribute; no generated output changes. Built-in fonts and unranged `<bdf>` fonts are not checked |
   | `U8G2GL_NUMBER_TOO_WIDE` | The widest number an element with a `<range>` can show, written with its format and beside its arrows, is wider than the element. Warning, at `width`. Measured with the font's narrowest character, so it is never wrong but a proportional font may hide a near miss. Built-in fonts only |
   | `U8G2GL_OPTION_TOO_WIDE` | The widest option of an element with a `<choice>` that shows one at a time (it takes no `rows`), beside its arrows, is wider than the element. Warning, at `width`. Measured as the row above is; one option alone has no arrows and is not judged |

   And those for an attribute that does nothing where it is written (§13.1, *V-1 WO2B*):

   | Code | When |
   |---|---|
   | `U8G2GL_INERT_ATTRIBUTE` | An attribute, or a `style_*` override, the element takes but does nothing with: one its manifest lists in `unused` on `<api>`, or a `<variant>`'s prop on an instance that does not choose the variant. Warning, at the attribute. A named style is not judged. **An attribute reported so may gain an effect in a minor version**; that is not a breaking change, because the project was told |

   And the one `prop=` on a manifest's `<bind>` adds (§13.1, CLI 0.36):

   | Code | When |
   |---|---|
   | `U8G2GL_INAPPLICABLE_BIND_PROP` | `prop=` on a `<bind>` of a manifest that is not a layout + C++ widget. Error, at `prop=`, saying what that kind of manifest writes instead |
2. **Suggestions are structured** — the near-miss candidates behind "did you mean 'small_09'?" appear as a list, so a caller can apply a fix programmatically rather than regex the sentence.

This is the mechanism by which "diagnostics are the product" (§1.2) actually pays off. A model that receives `{"code":"U8G2GL_UNKNOWN_FONT","suggestions":["small_09"],"line":14}` converges in one iteration. One that receives `Error: invalid XML` does not converge at all.

*Skills consume this surface, they do not duplicate it.* A U8G2GL skill's job is the guidance a schema cannot carry — when a `<view>` suffices and when the structure really needs C++, how to lay out a status bar that reads well at 128px, which display suits a battery build. The factual substrate (what displays exist, what fonts are declared, what failed and where) stays in the tool, where it is generated from source and cannot drift.

### 15.4 Schema Versioning

`u8g2gl.xml` declares `schema="1.0"`, or `"1.1"` to use what that added. The CLI compares it with the schema it knows (`schemaStanding()`, *V-1 WO3*):

| The project declares | The CLI |
|---|---|
| The same major, and a minor no higher than its own | Accepts it, and says nothing |
| Anything higher | Refuses it as newer, and says to update `u8g2gl` (`U8G2GL_UNKNOWN_SCHEMA_VERSION`). The designer opens such a project read-only (ui_spec) |
| A version from before 1.0 | Refuses it, and prints the changes that version needs (`U8G2GL_DEPRECATED_SCHEMA_VERSION`) |
| Anything else | Refuses it as unknown (`U8G2GL_UNKNOWN_SCHEMA_VERSION`) |

So a minor version only ever adds, and a break needs a new major and its own list of changes. A break is *diagnosable*, never silent.

**From 1.0** the rules a user can count on are in [Compatibility](reference/compatibility.md) (*V-1 WO2c*): a project that validates keeps validating, and code from any 1.x CLI compiles with any later 1.x runtime. The C++ suite holds the runtime to the second with `test/compatibility/`, a project whose generated code is committed and not regenerated. Five structures are filled by position in generated code, so they grow only at the end, each new field with a default: `u8g2gl_screen_desc`, `u8g2gl_focus_stop`, `u8g2gl_obj_event`, `u8g2gl_rows_field` and `u8g2gl_rows_layout`.

**No version before 1.0 is accepted** (*V-1 WO2B, WO3*). 0.4, 0.5 and 0.6 were accepted beside 0.7 while each only added to the last. Giving each word one spelling (§5.1) ended that, and it was taken before 1.0 because it is a break. A project on 0.3 to 0.7 gets one `U8G2GL_DEPRECATED_SCHEMA_VERSION` listing every change it may need, and nothing is generated.

**What each version added**, for the record: 0.5 the palette metadata on `<api>` (§13.1); 0.6 its `icon`; 0.7 the mirror rotations (§5.1), `<data>`, `<event>` and `<buffer>`, and it removed the pins ([D-22]); 1.0 is 0.7 with its last changes finished, below; 1.1 `draw_color` on the nine drawing elements and `shadow` on the button (2.1).

**A word a minor version adds** (*2.1*) says so in its manifest, `since="1.1"` on its `<prop>`, which only a framework manifest may write; a new value of an older enum is `values_since="wrap:1.1"` (*2.7*). Using one in a project that declares an earlier schema is `U8G2GL_NEWER_SCHEMA_REQUIRED`, an error at the attribute that names the line to change: without it, an older `u8g2gl` given the project would call the attribute unknown, where it should say to update. The designer writes the number itself, in the same undo step, when an edit it makes adds such an attribute (`designer/src/editing/schema-raise.ts`). It never lowers one, and leaves text typed by hand to the message.

**0.7 → 1.0.** A project that uses none of these needs only the new number, and the message says so:

| Change | Migration |
|---|---|
| `border="true"`; a button's `border_width`; a progress bar's `frame` | `border`, a width in pixels, 0 for none |
| `width` or `height` on a `<view>` | Remove them: a view is the size of its display, or of its widget |
| `width` or `height` on an image element, written or bound | Remove them: an image is drawn at its own size |
| `bind_text_fmt` with no conversion, two, or another than `%d`, `%i`, `%u`, `%x`, `%X`; or with no `bind_text` | One of those, on a bound text |
| `glyph` and `glyphs` together | One of them |
| A number the runtime cannot hold, such as a negative `padding` | One it can |
| A string subject's value longer than its `max_len` (32 with none) | A longer `max_len` |
| A screen whose name starts like a function of the runtime (`display`, `event`, `handler`) | Another name |
| An attribute, element or text that U8G2GL does not read | Remove it |

**0.4, 0.5 or 0.6 need these as well:**

| Change | Migration |
|---|---|
| A subject's `default` | `value` |
| `setup` or `rotation` on `<target>`; `ram_budget` on `<display>`; a `<target>` directly under `<u8g2gl>` | On the target's `<display>`; on the `<target>`; inside `<targets>` |
| `cs`, `dc`, `reset`, `address`, `<bus>` | Remove them: the firmware's board sets the wiring. Each one written is also its own `U8G2GL_REMOVED_ATTRIBUTE`, at its line, naming `u8g2gl display <setup> --snippet` |
| A condition's `value` or `refValue`; `0` or `1` for a bool subject | `ref_value`; `false` or `true` |
| A focus ring's `<entry>`; a `<focus_ring>` directly under `<screen>` | `<focus>`; inside `<view>` |
| `maxLen`, `ramBudget`, `drawColor`, `fontMode`, `bitmapMode` | `max_len`, `ram_budget`, `draw_color`, `font_mode`, `bitmap_mode` |
| `animated` in a manifest | Delete the attribute; whether an element needs an object is now decided for each instance ([D-18]) |

The generated schema guard asserts the schema the generator wrote for (§16, `rules/03-versioning.md`), so code generated by an earlier CLI must be regenerated to build against a newer runtime.

**0.3 needs those and these:**

| Change | Migration | Source |
|---|---|---|
| `<component>` removed | Becomes `<widget>` with a `<view>`; move `components/x/` to `widgets/x/` | [D-18] |
| `components/` directory removed | One `widgets/` directory for all user elements | [D-18] |
| `truncate` removed | `long_mode="clip"` | [D-19] |
| `<u8g2gl_scrolling_label>` removed | `<u8g2gl_label long_mode="scroll_circular">` — the old widget wrapped continuously, which is `scroll_circular`. `scroll` reverses at each end and is **not** what that widget did | [D-19] |
| Manifest `setter=` naming a U8G2 call | Becomes `draw=` naming a runtime free function | [D-18] |

No `u8g2gl.xml` in the wild declares 0.3 outside this repository's own fixtures, which is why the break is taken now rather than carried.

---

## 16. Build Integration

**The header layout is fixed until 2.0** (*V-1 WO2c*), except files ending `_private.h` and `src/editor/`. Generated code and widget classes name the headers by path, so a move breaks both. What a widget class may use of `u8g2gl_obj`'s protected part is listed in [Customise with C++](reference/customising-with-cpp.md#what-a-widget-class-can-use): all of it but `flags_` and `parent_index_`.

**[D-11] `generated/` is committed to the repository.**

*Rationale:* The Arduino IDE cannot run a pre-build step. Committing generated output is the only way that audience can use the framework at all, and it makes codegen changes visible in code review. The cost — merge conflicts in generated files — is real but manageable when one screen maps to one file.

| Environment | Integration |
|---|---|
| **PlatformIO** | `extra_scripts` pre-build hook running `npx u8g2gl generate` |
| **CMake / ESP-IDF** | Custom command with XML inputs and generated outputs as dependencies |
| **Arduino IDE** | Run the CLI manually; commit `generated/`. Documented as the supported flow. |
| **CI** | `u8g2gl validate` plus a check that `generated/` is current (regenerate, fail on diff) |

The runtime library ships as a **PlatformIO library** (`library.json`, pinned by git reference — PR-05). Its sources and headers are in `src/` ([D-23]), which PlatformIO puts on the include path, so a consumer needs no include setting. **The Arduino library is deferred, and that is a decision rather than an omission.** Arduino's 1.5 format compiles `src/` recursively and puts it on the include path, so since [D-23] the layout itself is no obstacle; what is missing is the packaging: a `library.properties`, and a distribution the Library Manager can index, which reads a repository's tags as versions and so needs a repository of its own (`03-versioning.md`). Neither is worth doing for an audience that does not exist yet (§1.5). This matters because [D-11] commits `generated/` specifically for Arduino IDE users, so the gap must not become permanent by default — see [Q-18].

**The generated capacities need not reach the runtime's own compilation.** Every capacity is read either in headers, which generated code includes after `u8g2gl_generated_config.h` (through `ui.hpp`), or in storage the generated code declares itself. The one store the library used to size from a capacity, the binding pool, is now **owned by the generated code**: `ui.cpp` declares `static u8g2gl_binding_slot ui_binding_pool[U8G2GL_MAX_TOTAL_BINDINGS]` and `ui_init()` hands it to the runtime first, with `u8g2gl_set_binding_pool(pool, count, per_obj_max)`. So a library compiled on its own, with no build flag, binds into a pool of exactly the document's size, on every toolchain: the Arduino IDE, which compiles each library alone and cannot pass a project-wide define, as much as PlatformIO and CMake. The C++ suite builds a generated project that way (`test_generated_no_flag`).

- `u8g2gl_binding_slot` is public, opaque storage, its size and alignment `static_assert`ed against the runtime's private descriptor (20 bytes on 32-bit targets, which the runtime `static_assert`s wherever it is compiled for one).
- **Call it before any binding.** A binding is registered with its subject by the slot's address, so a pool is never swapped under a live one: the call is refused, changing nothing, when a pool has already been set (the first pool set is kept, so an application that sets a larger pool before `ui_init()` keeps it, and calling again with the same pool succeeds, so re-running `ui_init()` is harmless), or for a count of 0. `nullptr` returns to having no pool while nothing is bound.
- **There is no pool until one is set** (*runtime 0.29.2*). The runtime reserves none of its own: a fallback for hand-written code would cost every firmware its RAM, generated ones included, which never use it. Until a pool is set every `bind_*()` returns `false` and changes nothing, during static initialisation too. **By default that `false` is the only sign, so check it.** A library built with `U8G2GL_DEBUG` defined stops with a message naming the missing line instead. So does an observer or binding on a subject whose observer slots are all taken (*runtime 0.29.6*; it was an `assert` until then), which otherwise also only returns `false`; and so, since *runtime 0.29.9*, does a binding when the pool is full or the object is at its cap, with a message naming the setting to raise. The switch is off by default, and then none of these checks nor their text is compiled. It is a switch of its own rather than an `assert`, because no Arduino core defines `NDEBUG`, so every Arduino firmware would carry the text.
- **Code that binds by hand sets one first**, in one line, with room for as many bindings as it makes and the per-object cap `U8G2GL_MAX_BINDINGS_PER_OBJ`:

  ```cpp
  void setup() {
      U8G2GL_SET_BINDING_POOL(4);          // room for four bindings
      label.bind_text(&temperature, "%d C");
  }
  ```

  A project whose `ui_init()` makes every binding needs nothing. One that also binds by hand sets a pool for both before `ui_init()`, which keeps it.
- Exhaustion still returns `false` from the `bind_*()` call, and nothing is allocated ([D-1]).

**Naming the generated header in `U8G2GL_GENERATED_CONFIG` is optional.** A project may still define it project-wide, and `u8g2gl_config.h` includes the named header ahead of its defaults. It is harmless: it no longer sizes anything the runtime allocates, and a project integrated before the change keeps building unchanged.

| Environment | Definition (optional) |
|---|---|
| **CMake / ESP-IDF** | `target_compile_definitions(u8g2gl PUBLIC U8G2GL_GENERATED_CONFIG="${CMAKE_CURRENT_LIST_DIR}/generated/u8g2gl_generated_config.h")` |
| **PlatformIO** | None: `u8g2gl init --platformio` writes no `build_flags`, and none is needed |
| **Arduino IDE** | None: a sketch cannot pass one, and needs none |

Where a project does define it, the CMake form above is the one built: it names the file by an absolute path, because the runtime's sources, which include `u8g2gl_config.h`, have no include path into the project.

**No build sets an include path into the project** (A-1 WO3). The Arduino IDE compiles a sketch's root and its `src/`, recursively, with no per-sketch `-I`, and resolves a quoted include beside the including file. So generated code and widget classes include each other by relative paths: a generated unit includes a project class as `"../widgets/<name>/<name>.hpp"` (from `<output dir>` to the header beside the class's manifest), and a layout + C++ widget's class includes its generated base as `"../../generated/<name>_view.hpp"` (from the class's folder to `<output dir>`), which `U8G2GL_VIEW_BASE_INCLUDE` checks (§15.2). The editor build (`<output dir>_editor`, a sibling at the same depth) uses the same includes. The PlatformIO, CMake and Arduino IDE builds, the designer's editor Wasm and the C++ suite all compile the project with no `-I generated` or `-I widgets/<name>`; only the runtime's `src/` and U8G2 are on the include path. `generate --out` to a folder that is not a sibling of `widgets/` breaks the relative includes, and is for inspection only.

**`init --arduino` and `--platformio` put the project in `src/u8g2gl/`** (A-1 decision L1), where both builds compile it, and write a starter (`<folder>.ino`, or `src/main.cpp` beside `platformio.ini`) that is the constructor snippet below with `ui.hpp` included by its path. `design`, `validate` and `generate`, for the folder named or, with no path, the current one, use its `src/u8g2gl/` when it has no `u8g2gl.xml` of its own and that folder has, and say so in one line on stderr. A file, or any other path, is used as typed. Only runtime sources and generated code include `u8g2gl_config.h`, so the definition is inert in every other unit. **A project-wide forced `-include` of the header is not a substitute**: it reaches every unit in the build, and on an `esp32dev` build stopped in the first unrelated library — Arduino `SPI` and `Wire` — with `u8g2gl/u8g2gl_version.h: No such file or directory` (the header's path before [D-23]).

**A native PlatformIO environment builds the runtime** (`library.json` declares `"frameworks": "*"`): a `platform = native` environment with no framework finds and compiles it. The consumer still supplies what U8G2 needs off Arduino. U8G2 is an Arduino-format library, which the finder treats as framework-incompatible there and ignores as the runtime's dependency, so the consumer adds its `src/` and `src/clib/` to the include path and compiles `src/clib/` itself (for example `build_src_filter = +<../.pio/libdeps/native/U8g2/src/clib/>`). `U8g2lib.h` includes `Arduino.h` and `Print.h`, so the consumer supplies those too: a minimal `Arduino.h` with `<stdint.h>` and `<stddef.h>`, and a `Print` class with the two `write()` virtuals, as the C++ suite's `test/real_u8g2/` does. Nothing else was needed on a macOS host build that linked and ran the generated UI. An Arduino build is unaffected.

**The display contract** ([D-22]). The firmware's board layer constructs and wires the display; U8G2GL describes the panel its layout depends on. The two are tied by a generated contract in `ui.hpp`, the one file an application includes (§13.7), for the target `generate` built (`--target`, or the first):

```cpp
#define U8G2GL_TARGET_WIDTH 64       // after rotation
#define U8G2GL_TARGET_HEIGHT 256     // after rotation
#define U8G2GL_TARGET_ROTATION U8G2_R1
#define U8G2GL_TARGET_SETUP "U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI"

bool ui_display_matches(U8G2& display);
```

- **Width and height are after rotation** (§5.1), from the same oriented display the resolver laid the screens out against, so the contract and the layout cannot disagree.
- **`U8G2GL_TARGET_ROTATION` expands to U8G2's own `U8G2_Rn` macro**, so it is usable only where `U8g2lib.h` is included: at the board's constructor, which includes it anyway. `ui.hpp` adds no include for it and keeps its forward-declared `U8G2`.
- **`U8G2GL_TARGET_SETUP` is for diagnostics only**, never compared at compile time: the bus is part of the name, so the same panel on another bus would fail when it should not.
- **The macros are not `#ifndef`-guarded.** A contract that could be overridden would check nothing.
- **Not in `u8g2gl_generated_config.h`**, which the runtime library's own build includes: the runtime's sizing must not depend on which target was built.
- **`ui_display_matches()`**, defined in `ui.cpp`, returns whether the constructed display's `getDisplayWidth()` and `getDisplayHeight()` equal the contract's. U8G2 reports those after the rotation it was constructed with, so one comparison catches the wrong panel size and the wrong rotation alike. It cannot catch a same-size panel on a different controller. It allocates and logs nothing: what to do on a mismatch is the firmware's call.

On the board side that is two lines — construct with the rotation, check after `begin()`:

```cpp
U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, DISPLAY_RESET);

display.begin();
if (!ui_display_matches(display)) { /* the firmware's call: report it, refuse to start the UI */ }
ui_init();
```

**The constructor snippet is the board-side reference.** `u8g2gl display <setup> --snippet [--rotation <r>] [--target <name>] [--screen <name>]` prints the whole of that code for a catalogued display, and the designer's target section shows the same text, byte for byte, with Copy: both come from one core function, `constructorSnippet()`. It has the includes: `<Arduino.h>`, `<U8g2lib.h>`, the runtime's root header `<u8g2gl.h>`, then the generated `ui.hpp` (`<u8g2gl.h>` comes before `ui.hpp` because the Arduino IDE picks a sketch's libraries from the sketch's own includes, matched against the headers at the root of each library's `src/`, and it is U8G2GL's only one; no `__has_include` may come before it, because GCC before 10 then never reports it missing, and the IDE never adds the library); a `#define DISPLAY_<NAME>` for every pin the wiring takes, each set to `FILL_IN_PIN`, an identifier nothing declares, so an unfilled sample fails to compile by name rather than building against an invented pin (an optional pin says `U8X8_PIN_NONE` is allowed); the constructor with `U8G2GL_TARGET_ROTATION` and the pins in U8G2's own parameter order (from the catalogue's `bus.pins`, §5.2); a tick callback returning `millis()`; `setup()` with `begin()`, the `ui_display_matches()` check naming the target, `u8g2gl_set_tick_cb()`, `ui_init()` and the first screen made active (`--screen`, default `main`); and `loop()` calling `ui_handler()`. It is complete, so it compiles as a sketch as it stands once the pins are filled in, and `init --arduino` writes it as the starter. An I²C wiring adds a commented `setI2CAddress()`, because U8G2 cannot know the panel's address. The rotation appears only as the macro, so the code stays right when the project's rotation changes; the comment beside it names what the macro expands to. **It is never written to `generated/`**: generated code is compiled and committed, and a sample there would go stale or be compiled a second time beside the board's real constructor. The C++ suite compiles and links three of its goldens (HW SPI, SW SPI, HW I²C) against the pinned U8G2 (`test/snippet_compile/`).

A target whose `setup` has no catalogue record is refused by validation before emission (`U8G2GL_UNKNOWN_DISPLAY`), and `generate` refuses one with no `setup` (`U8G2GL_TARGET_NO_DISPLAY`, §5.1), so the contract is never emitted without values.

**The runtime and the CLI are versioned independently.** They are two of the four independently versioned artefacts in `rules/03-versioning.md`, and the runtime changes far less often than the tool. A generated file records the schema version and the generator version that produced it. Generated code carries **two** version requirements.

| Requirement | Emitted as | Guards against |
|---|---|---|
| **Schema** | `U8G2GL_REQUIRE_SCHEMA_VERSION(major, minor)` | A runtime that implements a different XML vocabulary |
| **Runtime** | `U8G2GL_REQUIRE_RUNTIME_AT_LEAST(major, minor, patch)` | Generated code that calls runtime API the linked runtime does not have |

The two requirements compare differently, because they ask different questions.

The **schema** question is "does this runtime implement the vocabulary this code
was written for?". The **major** answers it: a minor only adds words (§15.4), so
the minor is not compared, and code for schema 1.3 is held to a runtime that has
what it calls by the floor below. The macro keeps the clause that compared the
minor while the major was 0; a 1.x runtime never reaches it.

The **runtime** question is "does this runtime have the API this code calls?".
API accretes, so this is a **floor**: the major must be equal and the runtime's
`minor.patch` must be at least the floor's, at every version. Applying the schema's
shape here would ignore the minor, which is
exactly where new API arrives — code generated against 1.2 would compile
against a 1.0 runtime lacking everything 1.1 and 1.2 added.

From 1.0 a runtime that meets the floor compiles the code, because no 1.x runtime
takes anything away ([Compatibility](reference/compatibility.md)).
`test/compatibility/` holds it to that.

**A runtime older than the macro cannot answer the question at all.** The
generated guard is therefore wrapped in an `#ifndef` that guards the call and
names the required floor, so that runtime — the one the check most exists to catch — reports a
refusal rather than a syntax error.

**The runtime floor is the runtime version the generator was built beside, not the generator's own version.** The CLI and the runtime are numbered independently and have already diverged — CLI 0.10.0 against runtime 0.6.0 — so a floor taken from the generator's own number would demand a runtime that does not exist. They do, however, ship from one repository at one commit, so the CLI stamps the runtime version it was built alongside (read from `u8g2gl_version.h`, the way `CMakeLists.txt` already reads it) and emits that as the floor. A newer runtime is fine; an older one is not.

This needs no discipline from anyone. A CLI can never emit code requiring API newer than the runtime that was in the tree when it was built, because that is the number it stamps.

*Why the runtime check is needed and not merely tidy.* The two artefacts are built and shipped separately and consumed together, so a project can sit on a current CLI and a stale runtime indefinitely. The loud failure is survivable — generated code calling an absent helper fails to compile, confusingly but visibly. **The silent one is not:** the same stale pair, in a project that happens to use no new API, compiles clean and the author never learns the two are mismatched, until a later edit reaches the gap. This was found in PR-4R2, when a 0.10.0 project emitting `u8g2gl_clip_scope` met a 0.5.0 runtime.

---

## 17. Testing & Verification

Absent from v0.1 entirely. It is what makes the project maintainable.

### 17.1 Layers

| Layer | Method |
|---|---|
| **Schema** | Fixture XML files, valid and invalid, asserting exact diagnostic text |
| **Resolution** | Unit tests on anchor/arithmetic/composite-expansion, asserting resolved integers |
| **Codegen** | Golden-file tests — generated C++ compared byte-for-byte against a checked-in expectation |
| **Compilation** | Every example project compiled for each target in CI |
| **Rendering** | Snapshot tests — render to the Wasm framebuffer, compare PNG against a golden image |
| **Runtime logic** | Native unit tests on animation state machines and the subject system |
| **Linking** | Small programs linked as firmware is (`-Os`, a section per function, unused sections dropped), their symbols compared with a committed list of the optional features each may hold; a CLI test compares §18's report with the same list (`test/feature_link/`) |

**Every layer above except Compilation runs on the host**, and that is a real limit rather than a detail — see §17.3.

### 17.2 The Wasm Build Pays For Itself Twice

Per **[D-9]** the same Emscripten build of the runtime plus U8G2 serves as the browser preview *and* the snapshot-test harness — and departures-board's `tools/layoutsim` is a working precedent to port rather than a green-field build. A rendering regression in `u8g2gl_clock`'s dual-font alignment fails CI as a pixel diff. This is the single highest-leverage piece of infrastructure in the project and should be built early — during Phase 1, not Phase 3.

### 17.3 Continuous integration

**Delivered by PR-06 (2026-10-15):** `.github/workflows/ci.yml`, running the C++ and CLI suites, the xtensa cross-compile with its F-STD matrix, and §13.9's determinism condition.

Until then there was none — no workflow, no hooks, nothing automated — and every figure in every review was a human running the suites and reporting the result to another human, while §17.1's Compilation row had said "in CI" since the first revision. That was a defensible trade while nothing shipped. Two findings ended it, and they remain the justification for what each check does.

**A host-only suite cannot see target type widths.** PR-05R found an overload ambiguity that is an error on xtensa and fine on the host. It passed 401 C++ tests, 1338 CLI tests, a Principal Architect's verification and a readability review, and reached a **committed fixture**. Nothing human caught it; a target compile did, immediately. No amount of care at the layers in §17.1 can reach this class of defect, because every one of them runs on the developer's architecture.

**And §13.9's rule has nowhere to live.** It is a condition on a diff (§13.9), so it is not expressible as a test and needs a place that sees two commits.

**CI is therefore required, and carries three things from PR-06:**

| Check | Catches |
|---|---|
| Both suites, run by the machine | A relayed green number that was never green |
| **A target cross-compile of the generated fixtures** | Type widths, integer promotion and overload resolution that differ from the host. A compile is enough; a device run is not required |
| **The §13.9 determinism condition** | Generated output changing without a generator version bump |

*2026-12-24 (M-2):* the xtensa job also checks that a file of square boxes and frames does not refer to the rounded drawing (`test/xtensa/check_square_boxes.sh`). GCC for ESP32 stopped inlining the test that keeps it out from the third call on, which no host compiler showed.

The cross-compile is the one with no substitute. The other two replace a human's diligence with a machine's; this one reaches a place no human reading host output can go.

**Emscripten in CI is installed the way users install it.** *2026-12-06 (T-1, Q3a).* The Wasm, designer end-to-end and package jobs, and the release-tag package job, build the CLI, read the pin and the managed directory from it, run `u8g2gl toolchain install --yes` and verify the checkout against the pinned commit; the directory is cached under a key made from the pin, so a cache hit downloads nothing and the pin is spelled only in `toolchain-paths.ts`. The builds run through `scripts/with-toolchain.mjs`, and the package jobs fail if `emcc` is on `PATH`, so they also prove the package needs none there.

**Both arguments were vindicated inside PR-06 itself.** The observer-removal work introduced a use-after-free — a stack-local subject outlived by the objects bound to it — that was **silent on macOS and segfaulted fourteen tests on Linux**. The CI built in that PR caught a defect introduced by that PR, which is the same class as the xtensa ambiguity: a host-only suite on one developer's machine cannot see what another environment does.

**A check must be able to fail, and must assert that it can.** PR-06's xtensa job carries a frozen pre-fix fixture as a positive control, and CI fails if the control ever *passes*. That inverted assertion immediately earned itself: a change to the platform pin — made on a Chief Architect ruling that `platform = espressif32` names a stable toolchain, which it does not — resolved CI to a compiler too old to see the defect class, and the control went green. Nothing else would have noticed. **A platform identifier is not a toolchain**, and that finding applies to any consumer's `platformio.ini`, not only ours.

---

## 18. Memory Budget Reporting

Every `generate` run prints a budget, so §1.3's honesty is enforced by the tooling. This is the `hybrid` scenario's (`test/scenarios/hybrid/project`), with its notes cut:

```
u8g2gl 0.47.11 — target 'main' (U8G2_SSD1306_128X64_NONAME_F_HW_I2C 128x64)

  FLASH
    runtime core                          unmeasured
    framework element classes (2)         unmeasured
    custom element classes (1)            unmeasured
    fonts (builtin) (1)                   unmeasured
    fonts (compiled bdf) (0)                 0 bytes
    image data (bitmap arrays) (0)           0 bytes
    generated code                        unmeasured
    ------------------------------------------------
    derivable                                0 bytes

  RAM (static)
    framebuffer (128x64)                  1024 bytes
    element objects (9)                   unmeasured
    collection storage (6) main.zone_list_1.zones 168 bytes
    string subject storage (0)               0 bytes
    subject observer slots (0)            unmeasured
    binding pool slots (0)                unmeasured
    styles (0)                            unmeasured
    ------------------------------------------------
    derivable                             1192 bytes
    …

  NOT MEASURED — and why (a cost the generator cannot know is never estimated)
    …

  OPTIONAL FEATURES (code that is in your firmware only if something uses it)
    scrolling labels          linked
      main.zone_list_1_label_1: long_mode="scroll_circular"
    rounded shapes            not linked
    focus and input           not linked
    timers                    not linked
      no design links them: C++ does, by starting a u8g2gl_timer or a wall clock
    printf number formats     not linked
    This covers the design only. C++ in your firmware, including the class of a custom
    widget, can link more of these, and this report cannot see it.
    What each one costs, measured on three boards: docs/reference/optional-features.md
    in the U8G2GL repository.
```

A figure is what the generator can work out: bytes of arrays it emits, statically declared capacities and, for the framebuffer, the exact tile dimensions in U8G2's buffer allocator ([D-14]). Anything else is `unmeasured`, with the reason, because only a linker knows it. What the runtime costs is measured from reference builds instead, in `test/footprint/RESULTS.md`. For a target with a `--ram-budget`, the report states it, gives no percentage because the total is not known, and warns only when the bytes it can derive already exceed it.

**Optional features** *(2026-12-24, M-2; 2026-12-31, 2.1).* Ten parts of the runtime are in a firmware only if something uses them: scrolling labels, text on several lines, turned and double-size text, rounded shapes, button shadows, filled lists, inverted curves, focus and input, timers, and printf number formats. The section lists each one, says whether this design links it, and names what does, in document order; the text shows three causes and a count, and `--json` lists them all. The causes come from what the generator resolved and emitted, not from a second reading of the XML. The section covers the design only and says so, since C++ can link any of them. It carries no byte figures, because they differ by board: `docs/reference/optional-features.md` has the measured ones, and says what links each feature from a design and from C++. §17.1's link layer holds both the report and the firmware to one committed list.

**Collection storage is reported exactly, per instance** ([Q-19], PR-08). Each
`<data>` of each instance is one `collection storage` line naming
`screen.element.data`, its count the instance's capacity in rows, and its figure
the bytes of the buffer the generator declares for it — capacity × row bytes from
§6.5's encoding — with the derivation: `10 rows × 152 bytes (cells: 6 × string,
25 bytes each, max_len 24 + 1, at 0; padded to 4)`. The figure is read from the
same capacities the screen unit sizes the buffer from, so the report and the
buffer cannot disagree; a host test (`test/test_storage_sizeof.cpp`) holds one
fixture's figure to `sizeof` of its generated buffer. It is the buffer's size, not
the widget's: a widget instance's own `sizeof` stays unmeasured (§13.7).

**Instance buffers are reported the same way** (§9.7). Each `<buffer>` of
each instance is one `instance buffer` line named `screen.element.buffer`, its
figure the bytes of the array the generator declares, with the derivation from
its factors. A `<u8g2gl_log>`'s cells are its one buffer, one byte a cell:
`boot.console.cells`, `columns 25 × rows 8 = 200 bytes`. The log object itself
is a widget instance like any other (88 bytes on a 64-bit host, 56 on wasm32,
target, held by `test/test_sizeof_report.cpp`), so a log costs its object and its
cells, and nothing else.

**`fonts (builtin)` carries no figure, and that is deliberate.** A `<builtin>` declaration emits a reference to a symbol U8G2 already provides (§22.1); whether it adds a single byte depends on whether the firmware links that font anyway, and the linker decides. Attributing a number to it would be exactly the kind of claim §1.3 forbids, so the line is reported as present-but-unmeasured rather than guessed at or silently omitted. `fonts (compiled bdf)` and `image data (bitmap arrays)` are measured, because U8G2GL emits those arrays itself and knows their size.

**What this report is actually for.** Against the `esp32dev` baseline ([D-1]) — 520 KB SRAM, 4 MB flash — a ~20 KB flash and ~5 KB RAM framework is noise. departures-board already carries this exact workload there while also running WiFi, TLS, an async web server, and a streaming JSON parser. The budget report does not exist because the framework is near a limit.

**The budget is per target, and it is the user's number, not the framework's.** A `--ram-budget` set per `<target>` reflects what that board can spare after WiFi, TLS, and the application's own needs — tight on `esp32dev`, generous on an S3 with PSRAM. U8G2GL imposes no ceiling of its own ([D-1]); it reports against the ceiling you set.

Within that, the report exists to catch cases where a *project* wanders into trouble, which are almost always declarative mistakes rather than framework cost:

- A collection capacity declared far larger than the data needs — `max_rows="256"` on a table that shows eight.
- A font `range` that pulls in a full CJK or symbol block instead of the 96 characters actually used, which is by far the largest flash line in a typical build.
- Enough screens or widget instances accumulating that per-instance cost stops being negligible.

Each of those is invisible in XML and obvious in a budget table, which is the point. Reporting also keeps §1.3's honesty enforced by tooling rather than by good intentions.

---

### 18.1 Capacity reporting — [D-21]

The budget also reports how much of each static pool the project uses, because a
capacity is the same class of fact as a size and is discovered too late if it is
only discovered on hardware:

```
  CAPACITY (generated — see u8g2gl_generated_config.h)
    objects, busiest screen              47 / 254   screen_departures
    bindings, busiest object              6         lbl_next_service
    bindings, total                      91
    styles                                5
```

The object ceiling of 254 is structural — `parent_index_` is a `uint8_t` and one
value is the root sentinel ([A-3]) — so the validator rejects a screen that
exceeds it, naming the screen and its count. The other figures have no fixed
ceiling: they are what the generator emitted, and they exist in the report so a
project can see itself approaching a limit rather than meeting one.

**The binding pool is the one the generated code declares.** The budget's
`binding pool slots` line states the slots `ui.cpp` declares
(`U8G2GL_MAX_TOTAL_BINDINGS`) and hands to the runtime in `ui_init()` (§16), on
every toolchain and with no build flag. The runtime has no pool of its own, so
those are all the slots a firmware reserves, and a document with no bindings
reserves none. For the departures scenario's 15 bindings on a 32-bit target that
is 15 x 20 = 300 B. The size of a slot stays unmeasured by the generator
(§13.7), and is held at 20 bytes on 32-bit by a `static_assert` in the runtime.

## 19. Naming Conventions

| Convention | U8G2GL | LVGL Pro |
|---|---|---|
| Built-in widget tags | `u8g2gl_label`, `u8g2gl_box` | `lv_label`, `lv_obj` |
| Custom widget prefix | `wd_` | `wd_` |
| Constants | `#const_name` | `#const_name` |
| Element props | `$prop_name` | `$prop_name` |
| Subjects (XML) | plain (`temperature`) | `subject_*` |
| Subjects (generated) | `ui_subject_temperature` | — |
| Screen files | `screen_*.xml` | `screen_*.xml` |
| Element dirs | `widgets/name/name.xml` | `components/`, `widgets/` |
| Generated files | `ui_screen_*.cpp` | similar |

Discovery reads `screens/screen_*.xml` and nothing else: the prefix is `screen_` and the extension
is a lower-case `.xml`, directly inside `screens/`. An `.xml` file the project does not read is
**reported, never dropped silently** (§1.2, §15.1): `validate` and `generate` each emit a
`U8G2GL_SCREEN_FILE_SKIPPED` **warning** — it does not change the exit code, so a notes file kept
beside the screens does not block a build — located at line 1, column 1 of the file, naming why it
was skipped and the rename that would make it count. Three forms are reported:

- a file in `screens/` ending `.xml` (in any case) whose name is not `screen_*.xml` exactly —
  `home.xml`, `Screen_home.xml`, `screen_home.XML`; a case variant is told its lower-cased name;
- an `.xml` file at the project root other than `u8g2gl.xml` and `globals.xml`;
- a subdirectory of `screens/`, since discovery is not recursive — once per directory.

Warnings are ordered by path, by code unit (§13.9).

### 19.1 The `u8g2gl_` Prefix — [D-12]

**Every XML tag supplied by the framework carries the `u8g2gl_` prefix, not `u8g2_`.**

*Rationale:* `u8g2_label` implies the tag belongs to olikraus's U8G2 library. It does not. Even though a `u8g2_*` XML tag creates no *technical* collision on its own — XML tags and C symbols occupy different spaces — the tag maps 1:1 onto a generated C++ class name (§19.2), where the collision would be real, and the vocabulary should not borrow another project's identity in any case. A user reading `<u8g2_label>` reasonably assumes U8G2 defines it, and will search U8G2's documentation for it. `<u8g2gl_label>` is two characters longer and unambiguous about what owns it.

This is settled now rather than after release, because the prefix appears in every screen file every user will ever write.

### 19.2 Symbol Prefixes, Not Namespaces — [D-13]

**All exported C++ symbols carry a flat prefix. No namespaces.**

*Rationale:* This follows LVGL's convention — `lv_obj_t`, `lv_label_create()`, `lv_subject_set_int()` — rather than idiomatic modern C++. The reasons are specific to embedded work: symbols appear unmangled-in-spirit in linker maps and `nm` output, debugger backtraces and compiler diagnostics stay readable, Arduino sketches use `using namespace` freely enough that a namespace provides no real protection, and a prefixed header remains usable from a C translation unit if that is ever needed. A namespace *plus* a prefix would be redundant and produce `u8g2gl::u8g2gl_label`.

| Prefix | Owner | Contents | Configurable |
|---|---|---|---|
| `u8g2gl_` | Framework | Runtime classes, helpers, types — `u8g2gl_label`, `u8g2gl_clock`, `u8g2gl_obj`, `u8g2gl_state_saver`, `u8g2gl_partial_refresh()`, `u8g2gl_column_def` | No |
| `U8G2GL_` | Framework | Enumerators and macros — `U8G2GL_ALIGN_LEFT`, `U8G2GL_EVENT_ENCODER_CW`, `U8G2GL_FLAG_HIDDEN` | No |
| `ui_` | Generated | Screens, subjects, setters, fonts, images, collection accessors — `ui_screen_home_init()`, `ui_set_temperature()`, `ui_subject_temperature`, `ui_font_small_9` | Yes, via `<output prefix="...">` |
| `wd_` | User | Custom widget classes — `wd_service_list` | By the user |

**Runtime class names match their XML tags exactly.** `<u8g2gl_label>` instantiates `u8g2gl_label`; `<wd_service_list>` instantiates `wd_service_list`. This costs a lowercase_snake class name, which is unconventional C++, and buys a generator with no name-mapping table and generated code a user can read against their own XML line by line. The trade is worth it. The one exception is a label that scrolls, whose class is `u8g2gl_scroll_label` (§6.3), declared in the label's manifest rather than known to the generator.

---

## 20. Phased Delivery

Re-scoped from v0.1. The largest change: the Wasm renderer moves from Phase 3 to Phase 1, because it is both the test harness (§17.2) and the editor's rendering engine — building it early serves two committed purposes.

### Phase 1 — Prove the Loop

**Goal: retarget one real screen of departures-board onto U8G2GL and decide whether it is better.**

- XML schema (`u8g2gl.xml`, `globals.xml`, `screens/`) and validator with §15-quality diagnostics
- `u8g2gl validate` and `u8g2gl generate`
- Runtime core: widget base, `u8g2gl_state_saver`, clip management, `ui_handler()` frame gate and tick scheduling ([D-15]), subject system (`int`/`string`/`bool`/`time`)
- Built-in widgets: `u8g2gl_label`, `u8g2gl_xbm`, and the static primitives
- Simple binding: `bind_text`, `bind_text_fmt`, `bind_value`, `bind_flag_if_*`
- Build-time layout: anchors, constant arithmetic, `#screen_width`/`#screen_height`
- Font pipeline: `bdfconv` via Wasm
- Display catalogue generated from U8G2, with `find` query modes and `--json` (§5.2, [D-16])
- **Wasm render target + snapshot tests**
- **Measured memory budget** (§18)

**Exit criterion:** the departures-board status bar renders identically from XML, verified by pixel-diff against the current firmware output, and the measured budget is comfortable on `esp32dev` ([D-1]) — the same part the hand-written version already runs on. If it is not better than the existing JSON pipeline, stop here — that is a legitimate outcome and the work to that point still improves departures-board.

### Phase 2 — Composition & Animation

- Composite elements: `<widget>` with a `<view>`, `<api>`, `<prop>`, expansion ([D-18])
- Custom widget system: `<widget>` + C++ inheritance
- Animated built-ins: `u8g2gl_clock`, `u8g2gl_progress_bar`. Scrolling text is `long_mode` on `<u8g2gl_label>`, not a separate widget ([D-19])
- Collection API (§9)
- `<row>` / `<col>` stacking sugar
- Image pipeline: XBM and PNG→XBM
- The full departures-board screen set retargeted

### Phase 3 — Interaction & the Editor

**The editor is the programme's destination (§1.2), not an optional extra.** It is third in sequence only because it cannot be built before the schema (Phase 1) and the pixel-exact renderer (Phase 1, §17.2) exist — not because it is discretionary.

- Focus groups, input dispatch, screen navigation (§12)
- `u8g2gl_button`, `u8g2gl_switch`, `focus_style`
- **Visual designer** — a web application: canvas with pixel-exact Wasm rendering, direct manipulation (select, drag, nudge by keyboard, align, snap), a property panel driven by `<api>` manifests ([D-17]), an element palette, and lossless XML round-trip. Specified separately in [ui_spec.md](ui_spec.md).
- Hot reload for text-editor workflows, sharing the editor's renderer
- Font and glyph browser

### Phase 4 — Beyond the first editor release

- BDF pixel editor
- Additional built-in widgets driven by demonstrated demand
- `<row>` / `<col>` stacking sugar (§7.2), if usage has shown the need

---

## 21. Open Questions

| ID | Question | Blocks |
|---|---|---|
| **Q-1** | *Narrowed by [D-14].* Target **declaration** is settled — displays come from U8G2's catalogue. What remains open is only the **layout** half: is `<target_override>` enough to retarget a screen across very different geometries (256×64 vs 128×32), or are alternative `<view>` blocks needed? Defer until two real targets exist to test against. | Phase 2 |
| **Q-2** | **`bdfconv` distribution.** **CLOSED by PR-04b (2026-09-29):** compiled to Wasm from the pinned submodule with **Emscripten 5.0.3**, committed as a data artefact with provenance in `cli/src/data/bdfconv/bdfconv-source.json`, regenerated by the single command documented in `cli/src/data/bdfconv/README.md`, and loaded identically by the CLI and the designer. The rebuild is byte-identical, output equals native `bdfconv` byte for byte, and a pinned test reproduces `u8g2_font_4x6_tr` from U8G2's own `4x6.bdf`. Emscripten is needed only to regenerate the artefact. See §14.1 | **Closed** |
| ~~Q-3~~ | ~~Project and XML-vocabulary naming~~ | **Resolved** — name kept; `u8g2gl_` prefix adopted throughout, see [D-12]/[D-13] |
| **Q-4** | Confirm the measured runtime budget against the `esp32dev` baseline — the floor, not the target ([D-1]). Expected comfortable, since departures-board already runs this workload there, so this is verification rather than open risk. | Phase 1 exit |
| ~~Q-5~~ | ~~Frame-timing ownership~~ | **Resolved** — app owns the loop, framework owns scheduling and returns a sleep hint, per LVGL 9's model. See [D-15] |
| ~~Q-6~~ | ~~Framework licence~~ | **Resolved** — MIT, see §22 |
| **Q-7** | The property panel needs conditional visibility (`visible_when`) — `scroll_px_per_sec` and friends are meaningless unless `long_mode` is a scrolling value ([D-19]). Additive schema; LVGL Pro has the identical problem and does not solve it *E-D ruling, 2026-10-26 ([EDITOR-DESIGN.md](../.agents/skills/principal-architect-workspace/e-d-editor-design/EDITOR-DESIGN.md) §7):* **later.** `visible_when` is schema surface, decided with the other missing panel features at checkpoint C4. Until then E-2's panel shows every prop and must not hardcode a visibility rule, which `[UD-5]` forbids. | Phase 3 |
| **Q-8** | **Repeaters.** A `<view>` is a static structure, so it can express "three carriages" but not "N carriages" (§6.5). A composite instantiated N times against a declared-capacity collection (§9) would let list rows and similar repeating structures be *designed* rather than hand-written in C++ — it is the difference between the designer reaching `wd_service_list`-shaped problems and not. Schema surface, so §1.5 applies: defer until a real screen demonstrates the need | Phase 2 |
| **Q-9** | **`setter=` has a third meaning.** On a `<bind>`, `setter=` names a *prop*, not a method: `<bind name="bind_width" setter="width">`. §13.1 says [D-18] removed `setter=`'s double meaning by introducing `draw=`, and this is a third one. **Sharpened by PR-4R2 (2026-10-06):** this is no longer only untidy. The overloaded attribute is what allowed a manifest to reach a geometry setter under another name, generating a call that did not compile, because [D-20] keys origin, clamp and anchor by the binding's *name*. §13.1 now refuses the alias, so the defect is closed — but it closed with a validation rule rather than by removing the ambiguity that produced it. The demonstrated need §1.5 was waiting for has arrived. Resolve at the next schema bump; `prop=` is the obvious candidate. **Partly answered in schema 0.7 (runtime 0.22, CLI 0.36):** `prop=` now exists on `<bind>`, for layout + C++ widgets only (§13.1), where the generator writes the bind method into the generated base. The rest stays open: a drawing manifest's `setter=` still names a prop, and whether `prop=` should replace that use is undecided | Next schema bump |
| **Q-10** | **Text properties live on the base object.** `font`, `align` and text binding are on `u8g2gl_obj`, so every element inherits them — including a box or a line that can't use them. The editor's property panel will show them. That conflicts with the standards' "do not grow `u8g2gl_obj` to serve one widget". Options: an intermediate text base class, or leave the C++ as it is and hide the properties per manifest. Decide before E-2 builds the property panel on top of it *E-D ruling, 2026-10-26 ([EDITOR-DESIGN.md](../.agents/skills/principal-architect-workspace/e-d-editor-design/EDITOR-DESIGN.md) §7):* (1) since [D-18] a box or a line does not extend `u8g2gl_obj`, so the example above is out of date; the question remains for obj-derived classes that draw no text and for every project widget. (2) E-2's panel shows a widget's own props first, then inherited ones in a collapsed *From u8g2gl_obj* group. (3) An intermediate text class is rejected for now. (4) Hiding an inherited prop per manifest is schema surface, decided at checkpoint C4. | E-2 |
| **Q-11** | **The catalogue doesn't record its source.** [D-14] builds the display catalogue from U8G2's own tables, but `catalogue.json` doesn't record which U8G2 version or commit it came from, and the builder takes `--u8g2-path` without recording it. So the catalogue can't be reproduced, or diffed across a U8G2 upgrade. Record the source commit in the catalogue. **CLOSED by PR-04 WO4c (2026-09-15):** U8G2 is a git submodule at `extern/u8g2` pinned to 2.36.18, the builder defaults to it, and the tag and commit are recorded in `cli/src/data/catalogue-source.json` — a sibling file, so the `CATALOGUE` export's shape is unchanged | **Closed** |
| ~~Q-12~~ | ~~**`bind_src` / `bind_glyph`.** §6.3 used to list them, but no manifest declared them and nothing in the runtime implemented them, so they've been removed. Binding an image or icon glyph to a subject — a Wi-Fi strength icon, say — is the likely first real need.~~ | **Resolved** in schema 0.7 (runtime 0.22, CLI 0.36) for a glyph: `<u8g2gl_glyph>`'s `glyphs` table and `bind_index`, which an int or enum subject (§8.1) drives (§6.3). No `bind_glyph` taking a codepoint was added: a table names the glyphs a screen can show, where a codepoint subject would let the application draw any. An image chosen by a subject remains one `<u8g2gl_xbm>` per image with `bind_flag_if_*` |
| **Q-13** | **`$prop` interpolation inside text.** A whole-value `$name` substitutes; `text="Hi $who"` does not, and is a hard error as of PR-04 (WO7b) rather than passing `$who` through to generated output. Interpolation is additive, so §1.5 applies: defer until a real composite needs a composed string, then decide at the next schema bump | Next schema bump |
| **Q-14** | **Send only dirty tiles.** [D-4]'s redraw stays full-frame. The question is whether to *send* only the tiles covered by the union of dirty object bounds, including each moved or hidden object's previous bounds, using U8G2's `updateDisplayArea()`. Measure bus time per frame, whole buffer against dirty tiles only, on I²C and on SPI, for one real departures-board screen. Adopt it only if the saving matters. **SPI half answered:** SPI (SSD1322, 10 MHz) measured 2026-10-13: full frame 11.8 ms, one label's tiles 4.4 ms; the saving is material above roughly 10 frames/s. **I²C open.** U8G2 can also cap how many tiles go out per call, which fits `ui_handler()`'s cooperative scheduling ([D-15]). Prior art: UiUiUi ([concept.md §4.2](concept.md)) | Q-4 / Phase 1 exit |
| **Q-15** | **A "cards" element** — one container showing exactly one of its children, chosen by an integer subject, equivalent to UiUiUi's `UICards`. Today this takes `bind_flag_if` on every child, which is clumsy. It would switch between modes or pages within one region of a screen — the mechanism a carousel would drive. It is *not* a modal: modals need overlays and z-order beyond document order, which ui_spec §7.3 excludes, and a cards element needs neither. It would be a *mechanism*. Carousel *policy* stays in `modules/U8G2GLDisplay`, as ui_spec §7.3 already rules. It adds schema surface, so §1.5 applies: defer until E-3's navigation design or a departures-board carousel actually needs it | E-3 |
| **Q-19** | **Generated storage and reporting for collection widgets.** ~~§9.2's generated storage, typed API and RAM report did not exist; a collection widget carried its manifest defaults' storage (2,304 bytes for a service list whatever its `max_rows`) and §18 could not report it.~~ **Closed 2026-11-24 by PR-08.** A `<data>`'s row has a fixed layout derived from its fields (§6.5); the generator allocates capacity × row bytes per instance from that instance's props and hands it to the widget through `u8g2gl_obj::attach_rows()` and `u8g2gl_rows`; §18 reports each instance's storage exactly, with its derivation; firmware fills it through the generated facade `ui_<screen>_<element>_<data>` (§9.2). Two service lists declaring `max_rows="1"` and `max_rows="10"` now cost 152 and 1,520 bytes. The manifest's `help="Determines allocated RAM"` is true, and the designer's panel states the figure for a widget with `<data>`; a project widget without `<data>` keeps the muted *RAM cost not reported* line. | **Closed** (PR-08) |
| **Q-18** | **Arduino IDE packaging.** The runtime ships as a PlatformIO library; the Arduino one is deferred (§16). *Narrowed by [D-23]:* the headers now sit in `src/` beside their sources, which is the layout Arduino's 1.5 format compiles, so the options that relocated headers or carried a second include path are gone. What remains is packaging: a `library.properties`, and a one-component distribution repository for the Library Manager, which reads tags as versions. Not urgent: there are no Arduino users yet. But [D-11] commits `generated/` *for* that audience, so deferring it indefinitely would quietly drop the reason `generated/` is in the repository at all. **Trigger:** after the PR-07 gate, or the first Arduino IDE user | After PR-07 |
| **Q-17** | **Manifest diagnostics locate at the element, not the attribute.** **CLOSED by E-1b (PR #24, merged 2026-10-28):** every attribute now carries a name range and a value range from the CST, and the manifest diagnostics below report at the attribute — eight cases moved from the `<widget>` tag, with `U8G2GL_DRAWING_ELEMENT_EXTENDS` at the attribute's name, since the fix is to delete it. The `<bind>` refusals stay at the `<bind>` tag, which is the element at fault. The original question follows. An `extends` that names an unknown element, a drawing element or a cycle, and a `<bind>` refused by §13.1, all report at the `<widget>` tag rather than the attribute at fault. §15.1 requires **file, line and column** and the offending text, and §1.2 makes diagnostics the product rather than polish, so this is the spec unmet rather than a nicety. It needs the manifest parser to record attribute locations, which it does not today. Found by PR-4R3's PA (2026-10-06); it does not block PR-05, and the editor will feel it hardest — a property panel that can only say "something in this manifest" is not much of a panel. **Trigger:** the next PR that touches the manifest parser, or E-1, whichever comes first *E-D ruling, 2026-10-26 ([EDITOR-DESIGN.md](../.agents/skills/principal-architect-workspace/e-d-editor-design/EDITOR-DESIGN.md) §7):* **E-1b closes it.** E-1b gives every attribute a name range and a value range from the CST and passes them to the manifest parser's diagnostics; its acceptance requires every diagnostic listed here to report the attribute's column. | **Closed** |
| **Q-16** | **Children that follow their container.** *Closed (F-1, CLI 0.41.0).* Schema 0.4 forbade children inside a container whose position is bound (§7.2), because children's positions were fixed at build time, which ruled out sliding panels and carousels. The proposal was a render walk adding the ancestors' origins. What was built instead: **A13** (DB-2, runtime 0.25.0) — a move carries the descendants (§7.1), objects at once, drawn elements from their container's current corner at their next draw (§13.5) and bound positions' origins with them — and **F-1** lifted the validator's rule: a container whose position is bound may hold children, anchored ones included, and a bound axis with no literal is built at 0 with its children placed there (§7.2). Translation, not layout, so [D-7] and [D-20] still hold. No schema bump: schema 0.7 accepts more of its existing vocabulary. `U8G2GL_BOUND_POSITION_HAS_CHILDREN` is retired. | **Closed** |

---

## 22. Licensing

**U8G2GL is MIT licensed** — the CLI, the runtime library, and the generated code.

*Rationale:* The runtime is linked into user firmware and the generator emits code into user projects, so the licence has to permit commercial and closed-source use without conditions. Anything copyleft or non-commercial would exclude industrial HMI users — plausibly the most motivated segment of an already small audience (see [concept.md §2.1](concept.md)) — and would make the generated code legally awkward to ship.

MIT also **matches the ecosystem U8G2GL sits in**: U8G2 itself is BSD-2-Clause and LVGL is MIT, so U8G2GL adopts the same permissive posture as both the layer below it and its closest analogue.

**Consumption by more restrictive projects is unaffected.** MIT is the more permissive licence, so it flows downstream without friction — an Apache-2.0 project may consume U8G2GL by adding a dependency and a notice entry. `esp32-app-foundation` is precisely this case: Apache-2.0, already consuming LVGL and six other MIT components listed in its `THIRD-PARTY-NOTICES.md`. The only obligation MIT imposes is that the copyright and permission notice travel with distributions, which such a notices file already discharges.

This resolves [Q-6]. The concern was that departures-board is CC BY-NC-SA and U8G2GL derives design ideas from it; since the owner holds the copyright on both, there is no conflict to manage. Where code is genuinely ported from departures-board into the runtime, the owner relicenses it MIT for that purpose.

**Compatibility of dependencies:**

| Dependency | Licence | Compatible with MIT distribution |
|---|---|---|
| U8G2 (linked by user firmware) | BSD 2-clause; fonts per font group | Yes |
| U8G2 sources and fonts (**ship in the npm package**, `framework/extern/u8g2/`, compiled to Wasm by the design server) | BSD 2-clause; fonts per font group | Yes — U8G2's own `LICENSE`, with its font terms, travels beside them and as `cli/LICENSES/u8g2-BSD-2-Clause.txt`; runs on the host, never linked into firmware from the package |
| `bdfconv` (Wasm, **ships in the npm package**) | BSD 2-clause | Yes — notice in `cli/LICENSES/`; runs on the host, never linked into firmware |
| Emscripten-generated glue (ships with each Wasm module) | MIT | Yes — notice in `cli/LICENSES/` |
| The designer bundle (**ships in the npm package**, `designer/`): React, react-dom, scheduler, dockview, monaco-editor, marked | MIT | Yes — each named in `THIRD-PARTY-NOTICES.md`, texts in `cli/LICENSES/`, Monaco's own third-party notices verbatim; a test fails on an unannounced dependency |
| DOMPurify (in the designer bundle, through monaco-editor) | MPL-2.0 OR Apache-2.0, taken as Apache-2.0 | Yes — text in `cli/LICENSES/` |
| Emscripten toolchain (build-time, to regenerate the Wasm only) | MIT / NCSA | Yes |

### 22.1 Fonts — Follow U8G2's Model

U8G2's own `LICENSE` sets the pattern to copy: the code is 2-clause BSD, followed by *"Fonts are licensed under different conditions"*, a pointer to the [per-font-group reference](https://github.com/olikraus/u8g2/wiki/fntgrp), and the terms for each derived group (X11/Adobe/DEC and others) enumerated in the same file. U8G2GL does the same thing, one layer up.

**`<builtin>` fonts create no new obligation whatsoever.** U8G2 is a hard prerequisite (§2.2) — its fonts are already compiled into the user's firmware under U8G2's own terms before U8G2GL is involved. A `<builtin name="u8g2_font_6x10_mr" />` declaration emits a *reference to an existing symbol*, not a copy of glyph data. U8G2GL redistributes nothing and changes nothing about the user's position.

This is a reason to make `<builtin>` the documented default path. Several hundred fonts are available with zero pipeline, zero packaging ([Q-2] does not apply to them), and zero licensing thought required beyond what the user already accepted by linking U8G2.

**`<bdf>` fonts are the user's asset and the user's call.** When a user supplies their own BDF — hand-drawn, exported from FontForge, or produced by the Phase 4 pixel editor — the pipeline compiles it into their firmware. That is exactly the workflow `bdfconv` already supports, and the licensing position is unchanged by U8G2GL doing the invoking. Provenance recording (§14.1) exists to make the user's own compliance checkable, not because U8G2GL incurs an obligation.

Summarised in the shipped `LICENSE`:

> U8G2GL is MIT licensed. Fonts are not part of U8G2GL. Fonts bundled with U8G2 remain under U8G2's terms — see https://github.com/olikraus/u8g2/wiki/fntgrp. Fonts you supply remain yours, under whatever terms they carry. Compiling a font with `<bdf>` changes its format, not its licence.

---

## Appendix A — U8G2 Primitives Foundation

Every visual element compiles to calls from this API. The full audit is in [docs/research/u8g2_primitives_audit.md](research/u8g2_primitives_audit.md).

**Geometry** — `drawBox`, `drawFrame`, `drawRBox`, `drawRFrame`, `drawLine`, `drawHLine`, `drawVLine`, `drawCircle`, `drawDisc`, `drawEllipse`, `drawFilledEllipse`, `drawArc`, `drawTriangle`, `drawPolygon` (drawn by our own fill: U8g2's stops at six corners and cannot draw dents, §6.2), `drawPixel`

**Text** — `drawStr`, `drawUTF8`, `drawGlyph`, `drawButtonUTF8`

**Bitmaps** — `drawXBMP` (PROGMEM, preferred), `drawXBM` (RAM)

**State** — `setDrawColor`, `setFont`, `setFontMode`, `setBitmapMode`, `setClipWindow`, `setMaxClipWindow`, `setFontRefHeightAll`

**Metrics** — `getStrWidth`, `getUTF8Width`, `getMaxCharWidth`, `getMaxCharHeight`, `getAscent`, `getDescent`

**Display** — `clearBuffer`, `sendBuffer`, `updateDisplayArea`

### Key Implementation Notes

- **The glyph box's top is the framework's font position** (`u8g2gl_font_calc_vref_box_top()`) — widget `y` is top-left, not baseline. It is not `setFontPosTop()`, whose y is one pixel above the glyph box. The render guard, `u8g2gl_state_saver`, establishes it around every object's render and restores the caller's position afterwards (§11.3); nothing else needs to set it.
- **`setFontRefHeightAll()`** completes that baseline: `getAscent()`, `getDescent()` and top positioning measure the font's whole bounding box, not `A` and `g`, so a text widget's centring covers every glyph its box can hold. The same guard establishes it and restores the caller's mode (§11.3).
- **`setDrawColor(2)` (XOR)** enables selection highlighting and blink without a second render path. Exposed as `draw_color="xor"` / `invert="true"`.
- **`drawArc`** takes its angles as 0–255 per turn, anticlockwise from 3 o'clock; `u8g2gl_draw_arc` converts from the schema's clockwise degrees (§6.2), and draws `arc_width` by concentric calls. It needs U8G2 2.35.30 or newer, which the declared `^2.36.18` covers.
- **`drawXBMP`** always; the generator emits `PROGMEM` arrays.
- **`drawButtonUTF8`** handles border, padding, centring, and inversion in one call — the intended implementation of `u8g2gl_button`.
- **`updateDisplayArea`** uses 8-pixel tiles; use `u8g2gl_partial_refresh` (§11.4), never hand-rolled tile maths.
- **`u8g2gl_state_saver`** wraps every widget render and blocked-loop repaint (framework-applied, not per-widget): it saves the caller's ambient state, establishes the framework's, and restores the caller's (§11.3).

---

## Appendix B — Changes from v0.1

| Area | v0.1 | v0.2 | Why |
|---|---|---|---|
| Language | Ambiguous C/C++ | C++ **[D-3]** | v0.1 mixed C naming with `U8G2*` and RAII |
| Render model | "Framework skips unchanged widgets" | Full redraw; frame-level gate **[D-4]** | Skipping is impossible after `clearBuffer()` |
| `renderAnimationUpdate` | Third lifecycle phase | Escape hatch only **[D-5]** | Matches the reference implementation's own contract |
| Fractal architecture | Custom widgets compose named sub-elements | Removed **[D-6]** | Runtime string lookup; contradicted the widget assessment |
| Collections | `data` subject holding a raw pointer | Declared-capacity API with copy **[D-8]** | v0.1's example was a use-after-free |
| Layout | Pixels only; a screen file per target | Pixels + build-time anchors/arithmetic **[D-7]** | v0.1 conflated fractional layout with all arithmetic |
| Preview | JS reimplementation | Wasm **[D-9]** | Avoids two diverging renderers; doubles as test harness |
| Overhead claim | "Zero runtime overhead" | Withdrawn; budget reported §18 | It was false |
| Lines | `x1,y1,x2,y2` (off-by-one in examples) | `<u8g2gl_hline>`/`<u8g2gl_vline>` with `x,y,width` | Consistent convention; matches the API |
| `<u8g2gl_text>` | Separate static tag | Removed | Duplicated `<u8g2gl_label>`; realisation handles it automatically |
| Widget tiers | Four tiers, author-visible | One element vocabulary **[D-18]** | The tiers described the generator's output, not the author's vocabulary |
| Components | A separate pure-XML tier, inlined to nothing | A widget with a `<view>`, realised as a container **[D-18]** | Having no runtime object left them with no box, no clipping and nowhere to hang behaviour |
| Primitives | Always inlined, never bindable | Free draw functions, bindable **[D-18]** | Hiding a separator on a flag was impossible; classes would have cost RAM for no state |
| Static demotion | Six conditions, first being "no `name`" | One realisation rule **[D-18]** | `[U-1]` made `name` mandatory, so the old rule could never fire |
| Scrolling text | A second widget class | `long_mode` on the label **[D-19]** | Two manifests identical but for three properties |
| Geometry | Build-time literals only | Bindable; no layout pass **[D-20]** | Composites need to resize; a layout engine is still refused |
| `bind_time` | Used, never declared | `time` subject type added | Undeclared type |
| Subject naming | `subject_*` convention, never followed | Plain in XML, prefixed in generated code | Convention nobody obeyed |
| Units | `scroll_speed="25"` | `scroll_px_per_sec`, `*_ms` | Three contradictory readings existed |
| Parser bridge | `wd_*_parser.c` required | Removed | Only needed for runtime XML, which does not exist here |
| Input/focus | Trigger table, no focus model | Explicit `<focus_ring>` §12 | v0.1's triggers had no defined target |
| Targets | AVR mentioned; page mode "optional" | ESP32/RP2040/STM32, full-buffer only **[D-1][D-2]** | Page mode breaks the widget contract |
| PNG conversion | Dithering as default | Threshold default | Dithering is wrong for small UI icons |
| XML tag prefix | `u8g2_label` | `u8g2gl_label` **[D-12]** | `u8g2_` implied the tag belongs to olikraus's library |
| C++ symbols | Unspecified / mixed | Flat `u8g2gl_` / `U8G2GL_` / `ui_` prefixes, no namespaces **[D-13]** | Follows LVGL's `lv_` convention; survives linker maps and `using namespace` |
| Licence | Open question | MIT §22 | Runtime links into user firmware; must permit commercial use |
| Display targets | Hand-typed `controller`/`width`/`height` | `setup=` constructor, catalogue generated from U8G2 **[D-14]** | Geometry cannot drift from hardware; validation and `_F_` filtering come free |
| Frame timing | `bool ui_needs_render()` | `uint32_t ui_handler()` returning ms-until-next-work **[D-15]** | Copies LVGL 9's `lv_timer_handler` contract; a deadline lets the app sleep precisely, a bool does not |
| Display discovery | Hand-typed target; no discovery | Queryable catalogue with identify / source / compare modes §5.2 | Real question is "I have this module" or "what should I buy", not "filter a list" |
| Tool output | Human text only | `--json` contract on every command **[D-16]** | Agents and skills are first-class consumers, per §1.2 |
| XML→code mapping | Pipeline sketch + one example | Normative contract §13 | It is the interface between generator and runtime, built by separate work packages |
| Widget property knowledge | Undefined | Build-time `<api>` manifests **[D-17]** | Custom widgets stay first-class without a generator release, at no runtime cost |
| Diagnostics, build, testing, budget | Absent | §15–§18 | These determine adoption and maintainability |
