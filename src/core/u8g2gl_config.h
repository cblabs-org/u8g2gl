/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_config.h
 * Purpose: Every compile-time capacity in the runtime, in one place, each
 *          overridable with -D. These exist because the library never allocates
 *          ([D-1]) — capacity that cannot grow at runtime must be decided at
 *          build time, and a project that needs more should be able to say so
 *          without editing the library.
 *
 *          Defaults are chosen for a typical screen rather than a worst case:
 *          over-allocating by default costs every project RAM to serve a few.
 *          Where the generator knows the real number it should emit a
 *          right-sized type instead of relying on these (§13).
 *
 *          Generated-config inclusion order ([D-21], §13.7): `u8g2gl generate`
 *          emits `u8g2gl_generated_config.h`, holding the capacities counted
 *          from the document. That header must be seen BEFORE this one. Every
 *          value below is wrapped in #ifndef, so whatever the generated header
 *          defined wins and these defaults fill only the gaps. Include it the
 *          other way round and the defaults are defined first, so the generated
 *          values are ignored or redefined.
 *
 *          No generated capacity has to reach the runtime library's own
 *          compilation. The binding pool, the one store whose size used to be
 *          compiled into the library, is now declared by the generated `ui.cpp`, sized
 *          from the document, and handed to the runtime by `ui_init()`
 *          (`u8g2gl_set_binding_pool()`, §16). So a library compiled on its
 *          own, as the Arduino IDE compiles it, links no pool at all, and
 *          the generated values reach every unit that reads them through
 *          `ui.hpp`, which includes the generated header first.
 *
 *          Delivery (§16), optional: a project may still name the header in
 *          `U8G2GL_GENERATED_CONFIG`, a string macro defined project-wide, and
 *          this file includes it before any default. It is harmless and no
 *          longer needed. Only runtime sources and generated code include this
 *          file, so the definition is inert in every unrelated library and in
 *          C units. A forced `-include` of the header itself is not a
 *          substitute: it reaches those units too, and fails in the first one
 *          that cannot find `core/u8g2gl_version.h` (measured on an esp32dev
 *          Arduino build, §16).
 *
 *          The generated header includes only `core/u8g2gl_version.h`, which
 *          includes nothing, so including it here forms no cycle.
 *
 * Description: Observer, object, style, string, and binding capacities, each
 *              guarded by #ifndef so a project can override it, preceded by the
 *              project's generated capacities when `U8G2GL_GENERATED_CONFIG`
 *              names them
 *
 * Exported Constants:
 * - U8G2GL_MAX_OBJECTS_PER_SCREEN: Maximum objects in one screen's flat tree
 * - U8G2GL_MAX_STYLES: Distinct named styles a project uses. It sizes nothing: a
 *   style is a constant in flash
 * - U8G2GL_MAX_STRING_LEN: Maximum length of a bound string
 * - U8G2GL_MAX_BINDINGS_PER_OBJ: Maximum bindings on one object
 * - U8G2GL_MAX_TOTAL_BINDINGS: Slots in a binding pool sized for a whole project
 * - U8G2GL_SCREEN_STACK_DEPTH: Screens `<screen_back_event>` can return through (§12.3)
 * - U8G2GL_DEFAULT_OBSERVERS: Observer slots in a subject that names no capacity
 *
 * Consumed Macros:
 * - U8G2GL_DEBUG: Off by default. Defined, a bind with no pool set, one past
 *   the pool's slots or its per-object cap, or an observer its subject has no
 *   slot for, stops with a message instead of only returning false
 * - U8G2GL_GENERATED_CONFIG: Quoted name of the project's generated capacity header
 */
#ifndef U8G2GL_CONFIG_H
#define U8G2GL_CONFIG_H

// The project's generated capacities, when it names them (§16, [D-21]). First,
// so its values are defined before the #ifndef defaults below are reached.
#ifdef U8G2GL_GENERATED_CONFIG
#include U8G2GL_GENERATED_CONFIG
#endif

// U8G2GL_DEBUG, off by default: defined, a bind_*() made with no binding pool
// set, with the pool full or with the object at its cap (§16), or an
// add_observer() or bind_*() on a subject whose observer slots are all taken
// (§13), prints which limit was hit to stderr and aborts. Not
// defined, none of that is compiled, the text included, and the only sign is the
// false the call returns, so check it. Separate from NDEBUG, which no Arduino core defines: a
// message under NDEBUG's rule would cost every Arduino firmware its flash.
// The runtime library's own compilation reads it, so define it project-wide
// (PlatformIO: build_flags = -DU8G2GL_DEBUG), not in a sketch. The Arduino IDE
// passes no flags: there, uncomment this line in the installed library.
// #define U8G2GL_DEBUG

// Default observer-pool capacity for a subject that does not specify its own
// (WO6 Finding B). Per §13 the generator knows exactly how many objects bind
// to each subject at build time and can size the pool exactly via the
// `u8g2gl_subject_*_n<N>` templates; this default only covers hand-written
// subjects and generic code. Override at compile time via -D flag.
#ifndef U8G2GL_DEFAULT_OBSERVERS
#define U8G2GL_DEFAULT_OBSERVERS 4
#endif

// Override at compile time via -D flag
#ifndef U8G2GL_MAX_OBJECTS_PER_SCREEN
#define U8G2GL_MAX_OBJECTS_PER_SCREEN 32
#endif

// Override at compile time via -D flag
#ifndef U8G2GL_MAX_STYLES
#define U8G2GL_MAX_STYLES 8
#endif

// Default declared character capacity for a string subject that does not
// specify its own `max_len` (WO6 Finding A). Matches design_spec.md §8.2's
// stated default of 32. This is also the default `MaxLen` template argument
// for `u8g2gl_subject_string_n`; the buffer allocated is MaxLen+1 bytes
// (room for the null terminator). Override at compile time via -D flag.
#ifndef U8G2GL_MAX_STRING_LEN
#define U8G2GL_MAX_STRING_LEN 32
#endif

// [D-20] made `x`, `y`, `width` and `height` bindable, so an element binding
// all four geometry properties now needs a fifth slot free for `text` or
// `hidden` — four geometry bindings are ordinary, not a worst case. Raised
// from 4 to 8 (PR-3R WO7, [D-21]) so a hand-written element does not exhaust
// its budget on geometry alone. The generator emits an exact per-project
// value once it exists (PR-04); this default only covers hand-written use,
// where it is the cap U8G2GL_SET_BINDING_POOL() gives its pool. At most 255.
// Override at compile time via -D flag.
#ifndef U8G2GL_MAX_BINDINGS_PER_OBJ
#define U8G2GL_MAX_BINDINGS_PER_OBJ 8
#endif

// The slots in a binding pool sized for a whole project. The runtime library
// does not read it: generated code sizes its own pool with the generated value
// and hands it over in ui_init() (u8g2gl_set_binding_pool(), §16). This default
// serves hand-written code that declares a pool of its own.
// Override at compile time via -D flag
#ifndef U8G2GL_MAX_TOTAL_BINDINGS
#define U8G2GL_MAX_TOTAL_BINDINGS (U8G2GL_MAX_OBJECTS_PER_SCREEN * U8G2GL_MAX_BINDINGS_PER_OBJ)
#endif

// How many screens `<screen_back_event>` can return through (§12.3). Each
// `<screen_load_event>` pushes the screen it leaves; a push onto a full stack
// drops the oldest entry, so deeper navigation is the application's to
// manage. A fixed, static array of one pointer and one byte per entry ([D-1]).
// Override at compile time via -D flag.
#ifndef U8G2GL_SCREEN_STACK_DEPTH
#define U8G2GL_SCREEN_STACK_DEPTH 4
#endif

#endif // U8G2GL_CONFIG_H
