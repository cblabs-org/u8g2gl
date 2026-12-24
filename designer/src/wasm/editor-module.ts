/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/wasm/editor-module.ts
 * Purpose: The designer's handle on an editor Wasm ([UD-4]): the framework one
 *          bundled with the designer, or a project's own from the design
 *          server's build. Both are Emscripten `MODULARIZE` builds of
 *          `wasm/bridge.cpp` with the same exports, so one wrapper serves
 *          both, and the canvas does not know which it is drawing with.
 * Description: Both builds are ES modules (`-sEXPORT_ES6`, wasm/CMakeLists.txt)
 *              whose default export is the factory, so a loaded factory is
 *              only ever a module's export, never a page global: a project
 *              build can never replace the framework's. `loadEditorModule`
 *              imports the loader and fetches the module, and instantiates it
 *              from the fetched bytes. Nothing is evaluated with `eval` or
 *              `new Function`, which the hosted designer's policy forbids
 *              (hosting_design §11.1 allows 'wasm-unsafe-eval' only).
 *              The wrapper marshals strings through
 *              the Wasm heap, and `renderFrame` returns a view of the frame
 *              buffer rather than a copy: it is read once per frame and must not
 *              cost an allocation per frame.
 *
 * Exports:
 * - Placeholder:          An element drawn as a placeholder, and why
 * - InputState:           What input preview shows: the screen, focus, depth and callbacks
 * - EditorModule:         The bridge's API
 *
 *     Scene:
 *     - applyScene():       Build the scene's default screen
 *     - selectScreen():     Switch to another of its screens
 *     - applySampleData():  Set subject values
 *     - applyCollectionData(): Fill collection widgets' rows (schema 0.7 `<data>`)
 *
 *     Text:
 *     - measureText():      A string's width in pixels, in a loaded font
 *
 *     Frame:
 *     - renderFrame():      Tick and draw; a view of the 1-bit buffer
 *     - displaySize():      The scene's display
 *
 *     Injected assets:
 *     - assetInjection:     Whether the module takes injected fonts and images
 *     - injectFont():       A font's U8G2 table, by the name scenes use
 *     - injectImage():      An image's XBM bytes and size, by name
 *     - clearInjected():    Forget every injected font and image
 *
 *     Designer view:
 *     - designHiding:       Whether the module can hide elements in the designer
 *     - setDesignHidden():  Elements the designer leaves out of the frame
 *     - runtimeHidden():    Elements the last frame left out by the runtime's rules
 *
 *     Input preview (§12):
 *     - inputPreview:       Whether the module can run a screen's focus ring
 *     - setPreview():       Start or stop running it on the built screen
 *     - dispatchEvent():    One input event, through the runtime's own dispatch
 *     - previewBack():      Back through the runtime's screen stack
 *     - inputState():       The previewed screen, focus, stack depth and callbacks
 *
 *     Reporting:
 *     - lastError():        Why the last call failed, or its warning
 *     - placeholders():     Elements the module has no class for
 *     - buildHash():        A project build's input hash; undefined for the framework's
 *
 * - ModuleImporter:       How a loader module is imported (tests replace it)
 * - loadEditorModule():   Fetch and instantiate one
 */

/**
 * An element the loaded Wasm has no class for, drawn as a placeholder at its
 * real rectangle, so one missing widget costs one rectangle, not the canvas.
 */
export interface Placeholder {
  readonly name: string;
  readonly tag: string;
  readonly class: string;
  /** `[x, y, width, height]`, device pixels. */
  readonly rect: readonly number[];
}

/** The input preview's state, as the bridge reports it (§12). */
export interface InputState {
  readonly preview: boolean;
  /** The screen built, which a load or back may have changed. */
  readonly screen: string | null;
  /** The focused element's name; null when nothing is. */
  readonly focused: string | null;
  /** How many screens back can return through. */
  readonly depth: number;
  /** The callbacks the last dispatch reached: shown, never run. */
  readonly callbacks: ReadonlyArray<{ readonly callback: string; readonly element: string; readonly trigger: string }>;
}

/** One loaded editor Wasm. */
export interface EditorModule {
  /** @brief Parses a scene and builds its default screen; false with `lastError()` on failure. */
  applyScene(json: string): boolean;
  /** @brief Rebuilds the named screen of the applied scene. */
  selectScreen(name: string): boolean;
  /** @brief Sets subject values from a `{ name: value }` object's JSON. */
  applySampleData(json: string): boolean;
  /**
   * @brief Fills collection widgets on the active screen, through each
   *        widget's own ingestion API (design_spec §9.2).
   *
   * `json` is `{ "<element name>": { "<data name>": [ rows ] } }`, each row an
   * object keyed by field name; see `applyCollectionData()` in
   * `wasm/bridge.cpp`. Every row is checked before any widget is called, so a
   * refusal changes nothing. Objects are rebuilt by `applyScene()` and
   * `selectScreen()`, so the data is applied again after each.
   *
   * @return False, with `lastError()` naming the element, row and field or
   *         the capacity, on a refusal.
   */
  applyCollectionData(json: string): boolean;
  /**
   * @brief Ticks and draws the active screen.
   *
   * @return A view of the U8G2 tile buffer, valid until the next call into the
   *         module; undefined with `lastError()` on failure.
   */
  renderFrame(ms: number): Uint8Array | undefined;
  /** @brief The applied scene's display, in pixels. */
  displaySize(): { readonly width: number; readonly height: number };
  /**
   * @brief Why the last call that failed did; after one that succeeded, its
   *        warning, if any: a font the screen names that is not loaded, drawn
   *        in `u8g2_font_4x6_tr`. `renderFrame` repeats that warning.
   */
  lastError(): string;
  /**
   * Whether this module takes injected fonts and images. A project editor
   * Wasm built by an older CLI does not; it draws the fonts and images it was
   * compiled with, and the designer says so.
   */
  readonly assetInjection: boolean;
  /**
   * @brief Injects a font's U8G2 table under the name scenes give it; a later
   *        `applyScene` draws with it. Copied, so `bytes` may be reused.
   *
   * @return False with `lastError()` if refused (a table that is not whole),
   *         or when the module cannot take injected assets.
   */
  injectFont(name: string, bytes: Uint8Array): boolean;
  /** @brief Injects an image's XBM bytes and size, as `injectFont` does a font's. */
  injectImage(name: string, width: number, height: number, bytes: Uint8Array): boolean;
  /** @brief Forgets every injected font and image; never done by `applyScene`. */
  clearInjected(): void;
  /** @brief The active screen's elements drawn as placeholders. */
  placeholders(): readonly Placeholder[];
  /**
   * @brief A string's width in pixels, measured by U8G2 in a font the module
   *        has loaded (injected, else compiled in): what the device draws.
   *
   * @return The width; undefined when the font is not loaded, or the module
   *         predates the export (a project Wasm cached by an older CLI).
   */
  measureText(font: string, text: string): number | undefined;
  /** @brief The build hash a project editor Wasm carries; undefined for the framework's. */
  buildHash(): string | undefined;
  /**
   * Whether this module exports the designer's hiding. A project editor Wasm
   * built by an older CLI does not; the designer then cannot hide, and says why.
   */
  readonly designHiding: boolean;
  /**
   * @brief Leaves these elements, and anything inside them, out of every later
   *        frame, until the next `applyScene`, which forgets them. Never the
   *        runtime `hidden` flag: what is exported is unaffected.
   *
   * @param names Scene element names; unknown ones are ignored, `[]` shows all.
   * @return False with `lastError()` if refused, or when the module cannot hide.
   */
  setDesignHidden(names: readonly string[]): boolean;
  /**
   * @brief The elements the last frame did not draw because of the runtime's own
   *        rules — a `hidden` flag, an ancestor's, or a shape's guards — never the
   *        designer's hiding. Undefined when the module does not report it.
   */
  runtimeHidden(): readonly string[] | undefined;
  /**
   * Whether this module can preview input. A project editor Wasm built by an
   * older CLI cannot; the designer then says the preview needs a rebuild.
   */
  readonly inputPreview: boolean;
  /**
   * @brief Starts previewing input on the built screen — focus goes to its
   *        ring's first focusable member, as on the device — or stops,
   *        undoing focus and forgetting the screen stack.
   * @return False with `lastError()` if refused, or when the module cannot preview.
   */
  setPreview(on: boolean): boolean;
  /**
   * @brief Dispatches one u8g2gl_event_t through the runtime (§12.1).
   * @return 1 if it did something, 0 if not, -1 with `lastError()` on failure.
   */
  dispatchEvent(event: number): number;
  /** @brief Back through the runtime's screen stack; as dispatchEvent(). */
  previewBack(): number;
  /** @brief The preview's state; undefined when the module cannot preview. */
  inputState(): InputState | undefined;
}

/** The Emscripten module object, as far as the wrapper uses it. */
interface EmscriptenModule {
  readonly HEAPU8: Uint8Array;
  lengthBytesUTF8(text: string): number;
  stringToUTF8(text: string, pointer: number, capacity: number): void;
  UTF8ToString(pointer: number): string;
  _malloc(size: number): number;
  _free(pointer: number): void;
  _applyScene(pointer: number): number;
  _selectScreen(pointer: number): number;
  _applySampleData(pointer: number): number;
  _applyCollectionData(pointer: number): number;
  _renderFrame(ms: number): number;
  _getBufferSize(): number;
  _getDisplayWidth(): number;
  _getDisplayHeight(): number;
  _getLastError(): number;
  _getPlaceholders(): number;
  _getBuildHash?: () => number;
  _injectFont?: (name: number, bytes: number, length: number) => number;
  _injectImage?: (name: number, width: number, height: number, bytes: number, length: number) => number;
  _clearInjected?: () => void;
  _setDesignHidden?: (pointer: number) => number;
  _getRuntimeHidden?: () => number;
  _measureText?: (font: number, text: number) => number;
  _setPreview?: (on: number) => number;
  _dispatchEvent?: (event: number) => number;
  _previewBack?: () => number;
  _getInputState?: () => number;
}

/** The factory a MODULARIZE loader defines. */
type ModuleFactory = (options: { wasmBinary: ArrayBuffer; locateFile(path: string): string }) => Promise<EmscriptenModule>;

/** The factory's name (`wasm/CMakeLists.txt`'s EXPORT_NAME), for messages only: it is imported as the default export. */
const EXPORT_NAME = 'createU8g2glEditor';

/** What importing an EXPORT_ES6 loader gives: its factory as the default export. */
interface LoaderModule {
  readonly default?: unknown;
}

/**
 * How a loader module is imported: the platform's `import()` in the
 * application. A parameter so a test in Node, which cannot import `blob:`
 * URLs, can stand in for it.
 */
export type ModuleImporter = (url: string) => Promise<LoaderModule>;

// importModule
// The platform's dynamic import, of a URL only known at run time, which the
// bundler must leave alone.
//   url — an absolute URL
const importModule: ModuleImporter = (url) => import(/* @vite-ignore */ url) as Promise<LoaderModule>;

/** Object URLs, so a test in Node can watch them being made and revoked. */
export interface ObjectUrls {
  createObjectURL(blob: Blob): string;
  revokeObjectURL(url: string): void;
}

/**
 * @brief Fetches and instantiates an editor Wasm.
 *
 * @param loaderUrl `u8g2gl_editor.js`'s URL.
 * @param wasmUrl   `u8g2gl_editor.wasm`'s URL.
 * @param headers   Sent with both requests (the session token, for a project build).
 * @param platform  The importer and object URLs; the page's own when omitted.
 * @return The module, ready for `applyScene`.
 * @throws Error if either file cannot be fetched or the module will not start.
 */
export async function loadEditorModule(
  loaderUrl: string,
  wasmUrl: string,
  headers: Readonly<Record<string, string>> = {},
  platform: { readonly importer: ModuleImporter; readonly urls: ObjectUrls } = { importer: importModule, urls: URL },
): Promise<EditorModule> {
  // --- Step 1: Fetch the module's bytes, and import its loader ---
  // Absolute, against the page: import() would resolve a relative URL against
  // this bundle chunk's own URL under assets/, not the page's. Resolved first,
  // so a URL that cannot be leaves no request behind with nobody awaiting it.
  const absoluteLoader = new URL(loaderUrl, globalThis.document?.baseURI).href;
  const [response, factory] = await Promise.all([fetch(wasmUrl, { headers }), importLoader(absoluteLoader, headers, platform)]);
  if (!response.ok) {
    throw new Error(`could not fetch the editor Wasm (${response.status})`);
  }

  // --- Step 2: Start the module from the fetched bytes ---
  // locateFile, though the bytes are given: the EXPORT_ES6 glue still names
  // its binary, as `new URL('u8g2gl_editor.wasm', import.meta.url)` unless
  // told, and a `blob:` module's URL cannot resolve a relative one. It is
  // only a name; nothing is fetched from it.
  const absoluteWasm = new URL(wasmUrl, globalThis.document?.baseURI).href;
  const module = await factory({ wasmBinary: await response.arrayBuffer(), locateFile: () => absoluteWasm });
  return wrap(module);
}

// importLoader
// The loader's factory, imported as a module. Two paths, by whether the
// request needs headers:
// - none (the framework build, which sits beside the page, under
//   `/app/<token>/` when served): `import()` of its same-origin URL. This is
//   the only path the static designer takes, and it runs under §11.1's
//   `script-src 'self'`.
// - headers (a served project build, from the design server's build
//   route): `import()` cannot send a header, and the session token must never be put in a URL.
//   So the source is fetched with the header and imported from a `blob:` URL,
//   revoked once the import settles. Only the served designer takes this
//   path, and it sends no policy; the static designer never loads a project
//   build. The source is this session's own token-gated server's build of
//   the user's project: nothing from a third party is ever imported.
// Either way the factory is the module's default export, held only by the
// caller, so a project build can never replace the framework's.
//   url      — the loader's absolute URL
//   headers  — sent with the fetch; none for a same-origin file
//   platform — the importer and object URLs
async function importLoader(
  url: string,
  headers: Readonly<Record<string, string>>,
  platform: { readonly importer: ModuleImporter; readonly urls: ObjectUrls },
): Promise<ModuleFactory> {
  let imported: LoaderModule;
  if (Object.keys(headers).length === 0) {
    imported = await platform.importer(url);
  } else {
    const response = await fetch(url, { headers });
    if (!response.ok) {
      throw new Error(`could not fetch the editor Wasm's loader (${response.status})`);
    }
    const blobUrl = platform.urls.createObjectURL(new Blob([await response.text()], { type: 'text/javascript' }));
    try {
      imported = await platform.importer(blobUrl);
    } finally {
      platform.urls.revokeObjectURL(blobUrl);
    }
  }
  if (typeof imported.default !== 'function') {
    throw new Error(`the editor Wasm's loader exports no ${EXPORT_NAME} factory`);
  }
  return imported.default as ModuleFactory;
}

// wrap
// The EditorModule over one started Emscripten module.
//   module — the factory's result
function wrap(module: EmscriptenModule): EditorModule {
  // withString
  // Calls an export taking one C string, freeing the copy afterwards.
  const withString = (call: (pointer: number) => number, text: string): number => {
    const size = module.lengthBytesUTF8(text) + 1;
    const pointer = module._malloc(size);
    module.stringToUTF8(text, pointer, size);
    try {
      return call(pointer);
    } finally {
      module._free(pointer);
    }
  };

  // withBytes
  // Calls an export taking bytes, copied onto the Wasm heap for the call only:
  // the bridge keeps its own copy.
  const withBytes = (call: (pointer: number) => number, bytes: Uint8Array): number => {
    const pointer = module._malloc(Math.max(1, bytes.length));
    module.HEAPU8.set(bytes, pointer);
    try {
      return call(pointer);
    } finally {
      module._free(pointer);
    }
  };

  return {
    applyScene: (json) => withString((p) => module._applyScene(p), json) === 1,
    selectScreen: (name) => withString((p) => module._selectScreen(p), name) === 1,
    applySampleData: (json) => withString((p) => module._applySampleData(p), json) === 1,
    applyCollectionData: (json) => withString((p) => module._applyCollectionData(p), json) === 1,
    renderFrame(ms) {
      const pointer = module._renderFrame(Math.max(0, Math.floor(ms)) >>> 0);
      if (pointer === 0) {
        return undefined;
      }
      // Read HEAPU8 afresh: memory growth replaces the array, and a view taken
      // before growth would read freed memory.
      return module.HEAPU8.subarray(pointer, pointer + module._getBufferSize());
    },
    displaySize: () => ({ width: module._getDisplayWidth(), height: module._getDisplayHeight() }),
    lastError: () => module.UTF8ToString(module._getLastError()),
    placeholders: () => JSON.parse(module.UTF8ToString(module._getPlaceholders())) as Placeholder[],
    buildHash: () => (module._getBuildHash === undefined ? undefined : module.UTF8ToString(module._getBuildHash())),
    // Optional, like the build hash: a project Wasm cached by an older CLI
    // lacks them, and must still draw.
    designHiding: module._setDesignHidden !== undefined,
    assetInjection: module._injectFont !== undefined && module._injectImage !== undefined && module._clearInjected !== undefined,
    injectFont(name, bytes) {
      const inject = module._injectFont;
      return inject !== undefined && withString((n) => withBytes((b) => inject(n, b, bytes.length), bytes), name) === 1;
    },
    injectImage(name, width, height, bytes) {
      const inject = module._injectImage;
      return inject !== undefined && withString((n) => withBytes((b) => inject(n, width, height, b, bytes.length), bytes), name) === 1;
    },
    clearInjected() {
      module._clearInjected?.();
    },
    setDesignHidden(names) {
      const set = module._setDesignHidden;
      return set !== undefined && withString((p) => set(p), JSON.stringify(names)) === 1;
    },
    measureText(font, text) {
      const measure = module._measureText;
      if (measure === undefined) return undefined;
      const width = withString((f) => withString((t) => measure(f, t), text), font);
      return width < 0 ? undefined : width;
    },
    runtimeHidden() {
      const get = module._getRuntimeHidden;
      return get === undefined ? undefined : (JSON.parse(module.UTF8ToString(get())) as string[]);
    },
    inputPreview:
      module._setPreview !== undefined &&
      module._dispatchEvent !== undefined &&
      module._previewBack !== undefined &&
      module._getInputState !== undefined,
    setPreview: (on) => module._setPreview?.(on ? 1 : 0) === 1,
    dispatchEvent: (event) => module._dispatchEvent?.(event) ?? -1,
    previewBack: () => module._previewBack?.() ?? -1,
    inputState() {
      const get = module._getInputState;
      return get === undefined ? undefined : (JSON.parse(module.UTF8ToString(get())) as InputState);
    },
  };
}
