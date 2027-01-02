/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_core.h
 * Purpose: The application's entry point into the framework and the owner of the
 *          frame. Everything else in the library is passive; this is what drives
 *          it. ui_handler() is the single call an application makes each loop —
 *          it runs the host's due timers, ticks the active screen, redraws only
 *          if something changed, and returns how long the caller may sleep
 *          ([D-15]). A resume callback lets a sleeping loop be woken early when
 *          a timer gains work or the frame turns dirty.
 *
 *          The application owns the U8G2 instance and the main loop; the
 *          framework owns scheduling and rendering. That boundary is deliberate
 *          (§12.1) — board wiring, debounce and timing policy vary per project
 *          and are none of the framework's business.
 *
 * Description: Tick-source registration, the u8g2gl_screen_desc constant that
 *              binds a generated screen's arrays, lifecycle functions and input
 *              tables together, the u8g2gl_screen that holds its state,
 *              active-screen selection, frame-level dirty gating, and the
 *              ui_handler entry points
 *
 * Exported Classes:
 * - u8g2gl_screen_desc: a screen's constant part: object arrays, lifecycle
 *                       functions and input tables
 * - u8g2gl_screen:      one screen's state, and a pointer to its constant part
 * - u8g2gl_event_scope: RAII, framework-internal: the screen tree whose
 *                       elements' child events can be delivered now
 *     - current():           The innermost open scope, or nullptr
 *     - objs(), parents(), count(): The tree it names
 * - u8g2gl_clip_scope:  RAII: draw inside one object's clip, reset on exit
 *     - drawable():          False when that clip is empty or off the display
 * - u8g2gl_nested_clip: RAII for widget code: narrow the clip in force,
 *                       restore it on exit
 *
 * Exported Functions:
 *
 *     UI Core:
 *     - ui_handler():                  The main handler: runs timers, ticks, renders
 *     - ui_handler_run_in_period():    ui_handler(), at most once per period
 *     - u8g2gl_mark_dirty():           Mark the active screen dirty
 *     - u8g2gl_set_tick_cb(), u8g2gl_tick_now(): Set, and read, the application's clock
 *     - u8g2gl_set_resume_cb():        Set a callback that wakes a sleeping loop
 *     - u8g2gl_set_active_screen(), u8g2gl_get_active_screen()
 *
 *     Support for generated code (§11.3, §13.5):
 *     - u8g2gl_render_object():        Render one object with visibility, clip and state guarded,
 *                                      then its style `border` outline
 *     - u8g2gl_repaint_object():       Clear and re-render one object while the main loop is blocked
 *     - u8g2gl_frame_dirty_observer(): Subject observer that marks the active screen dirty
 *
 *     Clipping:
 *     - u8g2gl_apply_clip():           The one place a rect becomes a setClipWindow() call
 *     - u8g2gl_get_clip():             The clip window in force, as a rect u8g2gl_apply_clip() takes
 *
 * Exported Types:
 * - u8g2gl_tick_cb_t:      The clock callback's signature
 * - u8g2gl_resume_cb_t:    The resume callback's signature
 * - u8g2gl_clip_region_t:  Which clip a scope sets: an object's content or its effective clip
 */
#ifndef U8G2GL_CORE_H
#define U8G2GL_CORE_H

#include "core/u8g2gl_types.h"
#include "core/u8g2gl_obj.h"
#include "core/u8g2gl_tree.h"
#include "input/u8g2gl_input.h"
#include <cstdint>

// Forward declare
class U8G2;

// --- Tick time source ---
// Pull-only: the framework calls this to get the current time.
// The user registers their millis() function once at startup.
using u8g2gl_tick_cb_t = uint32_t(*)();
void u8g2gl_set_tick_cb(u8g2gl_tick_cb_t cb);
uint32_t u8g2gl_tick_now();   // calls the registered callback

// --- Resume callback ---
/**
 * @brief Callback that wakes a loop sleeping on ui_handler()'s returned deadline.
 *
 * Mirrors lv_timer_handler_set_resume_cb (§11.1). A host whose loop blocks for
 * the deadline (an RTOS task on a semaphore or notification) gives this a
 * function that releases it, so a change that needs a frame sooner than the
 * deadline is not left waiting.
 *
 * It runs synchronously, in the caller's context: wherever the active screen
 * went from clean to dirty, or a timer was initialised, resumed, made ready,
 * reset or given a new period. It is not deferred, and it may run on any
 * thread that made such a call, so it must only do what is safe there (give a
 * semaphore, set a flag).
 *
 * @param user_data The pointer registered with the callback.
 */
using u8g2gl_resume_cb_t = void(*)(void* user_data);

/**
 * @brief Register the resume callback; nullptr clears it.
 *
 * @param cb        Function to call, or nullptr for none.
 * @param user_data Passed back to @p cb.
 */
void u8g2gl_set_resume_cb(u8g2gl_resume_cb_t cb, void* user_data);

// --- Screen structure ---
/**
 * @brief Everything about a screen that does not change as it runs: its arrays,
 *        its lifecycle functions and, when it has a focus ring, its input tables.
 *
 * Generated code emits one per screen as a constant (§13.12), so it sits in
 * flash and the screen's RAM is only its u8g2gl_screen. A host that rebuilds a
 * screen's objects at run time, as the editor does, may keep a writable one.
 *
 * Generated code fills this by position, so a new field goes at the end and has
 * a default (docs/reference/compatibility.md).
 */
struct u8g2gl_screen_desc {
    u8g2gl_obj* const* objs = nullptr;  ///< Objects in document order, which is also draw order ([D-4])
    const uint8_t* parents = nullptr;   ///< Parent index per object, parallel to @ref objs
    uint8_t obj_count = 0;              ///< Number of entries in both arrays

    // Lifecycle functions emitted by the generator for this screen. Plain
    // function pointers rather than std::function: storing a std::function
    // risks a hidden heap allocation, which the runtime does not permit.
    void (*init_fn)() = nullptr;                     ///< Construct and configure, once at boot
    void (*activate_fn)() = nullptr;                 ///< Called when this screen becomes active
    void (*deactivate_fn)() = nullptr;               ///< Called when switching away
    uint32_t (*tick_fn)(uint32_t now_ms) = nullptr;  ///< Tick all objects; returns the soonest deadline
    void (*render_fn)(U8G2& display) = nullptr;      ///< Draw every visible object

    /// The focus ring and events (§12), or nullptr for a screen that ignores
    /// input. Only a screen that sets it links the focus code.
    const u8g2gl_screen_input* input = nullptr;

    /** @brief An empty screen: every field as declared above. */
    constexpr u8g2gl_screen_desc() {}

    /**
     * @brief The fields in the order declared, each as its member says; any left
     *        off the end keep their defaults.
     *
     * C++11 cannot fill a struct by position when its members have defaults, so
     * the braces generated code writes call this.
     */
    constexpr u8g2gl_screen_desc(u8g2gl_obj* const* screen_objs, const uint8_t* screen_parents, uint8_t count,
                                 void (*init)() = nullptr, void (*activate)() = nullptr,
                                 void (*deactivate)() = nullptr, uint32_t (*tick)(uint32_t now_ms) = nullptr,
                                 void (*render)(U8G2& display) = nullptr,
                                 const u8g2gl_screen_input* screen_input = nullptr)
        : objs(screen_objs), parents(screen_parents), obj_count(count), init_fn(init), activate_fn(activate),
          deactivate_fn(deactivate), tick_fn(tick), render_fn(render), input(screen_input) {}
};

/**
 * @brief One screen: a pointer to its constant description, and the state that
 *        changes as it runs.
 *
 * @code
 * static constexpr u8g2gl_screen_desc my_screen_desc = {
 *     my_objs, my_parents, 2, my_init, nullptr, nullptr, my_tick, my_render,
 * };
 * u8g2gl_screen my_screen(my_screen_desc);
 * @endcode
 *
 * To change a screen's constant part at run time, point @ref desc at a copy in
 * your own RAM. The runtime reads the description through this pointer each time
 * and never assumes it is in flash. The copy must outlive its use.
 *
 * Do it only while the screen is not active: leaving a screen takes focus away
 * and runs its deactivate_fn through the description it has then, so swapping
 * under an active screen would leave the old one's focus and activation behind.
 *
 * @code
 * static u8g2gl_screen_desc edited = *ui_screen_home.desc;
 * edited.activate_fn = my_activate;
 * u8g2gl_set_active_screen(nullptr);          // only if the screen is active
 * ui_screen_home.desc = &edited;
 * u8g2gl_set_active_screen(&ui_screen_home);
 * @endcode
 *
 * The ring and events are one level further, in a copy of `*desc->input`.
 * Changing objs alone does not make an object draw or tick: a generated
 * tick_fn and render_fn name the generated arrays, so replace those too.
 */
struct u8g2gl_screen {
    /**
     * @brief A clean screen with nothing focused.
     * @param description The screen's constant part. Must outlive the screen.
     */
    explicit constexpr u8g2gl_screen(const u8g2gl_screen_desc& description) : desc(&description) {}

    /** @brief Refused: a temporary description would leave @ref desc dangling. */
    explicit u8g2gl_screen(const u8g2gl_screen_desc&& description) = delete;

    const u8g2gl_screen_desc* desc;  ///< The constant part; never nullptr. Writable: see above
    bool dirty = false;              ///< Set when anything changed; gates the sendBuffer, not individual objects
    uint8_t focus_pos = U8G2GL_NO_FOCUS;  ///< Ring position holding focus, or U8G2GL_NO_FOCUS
    bool adjusting = false;          ///< Next and previous change the focused element's value (§12.5). Dispatch's own
};

// Every screen in a firmware costs this much RAM, so growing it is a decision,
// not a side effect. Checked on 32-bit targets, where the figure is quoted.
static_assert(sizeof(void*) != 4 || sizeof(u8g2gl_screen) == 8, "u8g2gl_screen must stay 8 bytes of RAM on 32-bit");

// --- Screen management ---

/**
 * @brief Make a screen the active one.
 *
 * The outgoing screen's focused element loses focus and its deactivate_fn
 * runs; then the incoming screen's activate_fn runs, and focus goes to the
 * first visible, enabled member of its ring (§12.2). The frame is marked dirty
 * so the new screen paints immediately rather than waiting for something else
 * to change. The screen stack (u8g2gl_input.h) is left as it is.
 *
 * While deactivate_fn runs, no screen is active. Changing screen from either
 * function is safe: a change activate_fn asks for replaces this one, and one
 * deactivate_fn asks for is replaced by this one.
 *
 * @param screen The screen to activate. Screens are statically allocated by
 *               generated code, so this pointer is expected to remain valid for
 *               the life of the program.
 */
void u8g2gl_set_active_screen(u8g2gl_screen* screen);

/** @brief The currently active screen, or nullptr if none has been set. */
u8g2gl_screen* u8g2gl_get_active_screen();

/**
 * @brief Mark the active screen as needing a redraw.
 *
 * Called by subjects when a bound value changes and by widgets when animation
 * state advances. This raises a screen-level flag, not a per-object one: a full
 * frame is redrawn or none is ([D-4]), so the flag decides whether the frame
 * runs at all. What it saves is the sendBuffer — the SPI or I²C transfer — which
 * dominates the cost of a frame.
 */
void u8g2gl_mark_dirty();

/**
 * @brief Subject observer that marks the active screen dirty.
 *
 * Has the u8g2gl_observer_cb signature, so it registers directly on any subject:
 *
 * @code
 * ui_subject_level.add_observer(nullptr, u8g2gl_frame_dirty_observer);
 * @endcode
 *
 * It exists for elements the generator compiles to draw calls (§13.5). Those
 * read a bound value at draw time and have no object observing the subject, so
 * without this nothing would schedule a frame when the value changes. The
 * generator registers it once per such subject — not once per binding, and not
 * once per screen, because u8g2gl_mark_dirty() already targets whichever screen
 * is active.
 *
 * @param user_data Ignored; pass nullptr. Present only to match
 *                  u8g2gl_observer_cb.
 */
void u8g2gl_frame_dirty_observer(void* user_data);

// --- Child-event scope (framework-internal) ---

/**
 * @brief RAII: names the screen tree being ticked, rendered or given input, so
 *        an element's child events can find its ancestors (design_spec "Child
 *        events for C++ extensions").
 *
 * **Framework-internal: an application never needs one.** The runtime opens a
 * scope around everything that can raise a child event — ui_handler() around
 * the active screen's tick and render, u8g2gl_dispatch() around input, focus
 * changes around the screen whose focus moves, and the escape hatch
 * (render_animation_update()) around the active screen — and the editor host
 * opens one around its own build, tick and render, so the designer canvas
 * delivers events without activating a screen or moving focus. Generated init
 * opens one around its own screen's init, which runs before any screen is
 * active.
 *
 * The same tree is where a moved container finds the descendants it carries
 * (u8g2gl_obj::set_coords(), §7.2): the scope's tree when one is open,
 * otherwise the active screen's, which is where an application's setter
 * between frames lands.
 *
 * An element holds no link to its parent: the hierarchy is the screen's flat
 * `parents[]` table ([A-3]), and an element does not know its screen. A
 * per-object pointer would cost every element bytes, so instead the runtime
 * keeps one static reference to the tree in scope, and delivery
 * (u8g2gl_obj::offer_child_event()) finds the source in that tree's objects
 * and walks its parent indices upward. With no scope open, or a source not in
 * the tree in scope, nothing is delivered; that is why events are only ever
 * detected where a scope is open (tick, render, input), never in a setter.
 *
 * Scopes nest: a scope remembers the one it replaced and restores it on exit,
 * so a press that loads another screen scopes each screen's focus change to
 * that screen and returns to the dispatching screen's afterwards. Single
 * threaded, like the rest of the runtime.
 */
class u8g2gl_event_scope {
public:
    /**
     * @brief Scope a tree given as its arrays, as the editor host keeps them.
     *
     * @param objs    Objects in document order. Must outlive the scope.
     * @param parents Parent index per object, parallel to @p objs, or nullptr
     *                to read each object's own parent index.
     * @param count   Entries in both arrays.
     */
    u8g2gl_event_scope(u8g2gl_obj* const* objs, const uint8_t* parents, uint8_t count);

    /**
     * @brief Scope a screen's tree. A null @p screen scopes an empty tree, so
     *        nothing is delivered inside it.
     */
    explicit u8g2gl_event_scope(const u8g2gl_screen* screen);

    /**
     * @brief Scope for the escape hatch (render_animation_update()), which the
     *        application calls outside ui_handler(): the open scope's tree when
     *        one is open, otherwise the active screen's.
     */
    u8g2gl_event_scope();

    /** @brief Restore the scope this one replaced. */
    ~u8g2gl_event_scope();

    u8g2gl_event_scope(const u8g2gl_event_scope&) = delete;
    u8g2gl_event_scope& operator=(const u8g2gl_event_scope&) = delete;

    /** @brief The innermost open scope, or nullptr when none is open. */
    static const u8g2gl_event_scope* current();

    u8g2gl_obj* const* objs() const;   ///< @brief The tree's objects, document order.
    const uint8_t* parents() const;    ///< @brief Parent index per object, or nullptr.
    uint8_t count() const;             ///< @brief Entries in both arrays.

private:
    const u8g2gl_event_scope* previous_;  ///< The scope this one replaced; restored on exit
    u8g2gl_obj* const* objs_;
    const uint8_t* parents_;
    uint8_t count_;
};

// --- Clipping ---

/**
 * @brief Set the display's clip window to a rectangle. The single owner of
 *        U8G2's clip-corner convention; no other runtime code calls
 *        setClipWindow().
 *
 * CLIP-CORNER CONVENTION — THE FAR CORNER IS EXCLUSIVE, SETTLED FROM SOURCE.
 * A rect {x, y, w, h} becomes setClipWindow(x, y, x + w, y + h), so the rect's
 * last column (x + w - 1) and last row (y + h - 1) remain drawable. design_spec
 * §11.3's x+w-1, y+h-1 form would lose the last column and row.
 *
 * Source: U8G2 2.36.18, now pinned at extern/u8g2. u8g2.h:352/354 document
 * clip_x1 and clip_y1 as "(excluded)", and u8g2_clip_intersection2()
 * (u8g2_hvline.c), which clips every line U8G2 draws against the window,
 * agrees: it clips "against c (included) to d (excluded)".
 *
 * PR-06's container-edge pixel test — an object whose clip is exactly its
 * bounds, drawing its last column and row — now guards this convention rather
 * than discovering it. If it ever fails, change this function and nothing
 * else; Core.ApplyClipPinsExclusiveCornerConvention pins it on the host.
 *
 * Both corners are clamped to the display before they are converted to U8G2's
 * unsigned coordinate type: the near corner at 0, because a negative origin
 * would otherwise wrap to a huge value rather than clip, and the far corner at
 * the display's width and height. A rect with no pixel on the display is
 * rejected.
 *
 * @param display U8G2 instance whose clip window is set.
 * @param clip    Region to allow drawing into, in device pixels.
 * @return true if the clip window was set. false — and the display untouched —
 *         if the rect is empty or lies wholly outside the display; the caller
 *         must then draw nothing, because the previous clip is still in force.
 */
bool u8g2gl_apply_clip(U8G2& display, const u8g2gl_rect& clip);

/**
 * @brief The display's clip window now, in the convention u8g2gl_apply_clip()
 *        takes, so that applying it sets the same window back.
 *
 * U8G2 has no clip getter function, but its state struct holds the window
 * (`u8g2_t`'s `clip_x0`, `clip_y0`, `clip_x1`, `clip_y1`, the far corner
 * excluded, as u8g2gl_apply_clip() sets it), and that is what this reads. The
 * result is {clip_x0, clip_y0, clip_x1 - clip_x0, clip_y1 - clip_y0}, with the
 * far corner clamped to the display, exactly as u8g2gl_apply_clip() clamps it.
 *
 * With no clip set — a display after begin(), or after setMaxClipWindow(),
 * which U8G2 records as a window reaching the largest coordinate it can hold
 * — the far corner clamps to the display, so the result is the whole display:
 * {0, 0, getDisplayWidth(), getDisplayHeight()}. Applying that sets a window
 * the size of the display rather than U8G2's unbounded one, which clips
 * nothing more.
 *
 * Reading the struct needs no write, so the display is taken const; U8G2's own
 * accessors are not const-qualified, which the implementation works around.
 *
 * @param display U8G2 instance whose clip window is read.
 * @return The clip window, in device pixels, far corner exclusive.
 */
u8g2gl_rect u8g2gl_get_clip(const U8G2& display);

/**
 * @brief Which of an object's two clip regions a u8g2gl_clip_scope sets (§11.3).
 *
 * They differ only for an object whose overflow is U8G2GL_OVERFLOW_VISIBLE.
 */
enum u8g2gl_clip_region_t : uint8_t {
    /// Inside the object's own box (u8g2gl_content_clip()): what its
    /// children, objects or draw calls, are clipped within.
    U8G2GL_CLIP_CONTENT = 0,
    /// Where the object itself draws (u8g2gl_effective_clip()): its parent's
    /// clip when its overflow is visible.
    U8G2GL_CLIP_EFFECTIVE,
};

/**
 * @brief Draw inside one object's clip for exactly as long as this guard is
 *        in scope.
 *
 * The one sequence that turns an object's place in the flat tree into a clip
 * window and back: construction computes the object's region —
 * u8g2gl_content_clip() (the object's bounds intersected with every
 * ancestor's) or u8g2gl_effective_clip() (that, or its parent's clip for
 * visible overflow) — and passes it to u8g2gl_apply_clip(); destruction
 * resets the window to the full display. It does no rectangle arithmetic of
 * its own.
 *
 * Two callers, so the clip cannot differ between them:
 * - u8g2gl_render_object(), around an object's render(), with
 *   U8G2GL_CLIP_EFFECTIVE;
 * - a generated draw call inside a container whose geometry is bound (§13.5),
 *   scoped to its nearest enclosing object's content, the default, which is
 *   where an object child of that container would be clipped. A bound value
 *   can overhang the container where a literal cannot (§7.2 refuses that at build time), and
 *   the draw call must be clipped exactly where the same element realised as
 *   an object would be, or realisation would be observable ([D-18]). The
 *   generator emits it inside the call's visibility guard, which is its block:
 *
 * @code
 * if (!ui_obj_track.is_hidden()) {
 *     u8g2gl_clip_scope clip(display, ui_screen_bounds_objs, ui_screen_bounds_parents, 0);
 *     if (clip.drawable()) {
 *         u8g2gl_draw_box(display, u8g2gl_coord_bound(40, ui_subject_knob_x.get()), 10, 4, 4, true, 0);
 *     }
 * }
 * @endcode
 *
 * A scope rather than a set/reset function pair because the reset cannot then
 * be forgotten: it runs on every exit from the enclosing block.
 *
 * Visibility is not this guard's concern. u8g2gl_render_object() checks it
 * first, and a generated draw call keeps its build-time guard (§13.5).
 *
 * @note On destruction the clip window is the full display, not whatever it
 *       was before construction. That is the correct state between elements,
 *       because every clip is computed from ancestors rather than nested inside
 *       an active one, and it is what this guard promises. Scopes must
 *       therefore not be nested. The window in force can be read
 *       (u8g2gl_get_clip()); a widget that clips part of its own drawing uses
 *       u8g2gl_nested_clip, which restores what it found.
 */
class u8g2gl_clip_scope {
public:
    /**
     * @brief Set the clip window to one of object @p index's clip regions.
     *
     * @param display U8G2 instance to clip. Must outlive this guard.
     * @param objs    The screen's object array, in document order. A null array
     *                or a null entry on the ancestry chain gives an empty clip.
     * @param parents The parallel parent-index array, or nullptr to use each
     *                object's own parent index (as for u8g2gl_effective_clip()).
     * @param index   The object whose clip is wanted. Not bounds-checked: it
     *                must be less than the screen's object count.
     * @param region  Its content (the default: for what is drawn inside it) or
     *                its effective clip (for its own drawing).
     */
    u8g2gl_clip_scope(U8G2& display, u8g2gl_obj* const* objs, const uint8_t* parents, uint8_t index,
                      u8g2gl_clip_region_t region = U8G2GL_CLIP_CONTENT);

    /** @brief Reset the clip window to the full display, if this guard set one. */
    ~u8g2gl_clip_scope();

    /**
     * @brief Whether anything may be drawn inside this scope.
     *
     * @return false when the scope's clip (content or effective, per its
     *         region) is empty or lies wholly off the display. The window was
     *         then left untouched, so the caller must draw nothing: whatever
     *         is in force is not this object's clip.
     */
    bool drawable() const { return applied_; }

    // Non-copyable, non-movable: a copy would reset the window twice.
    u8g2gl_clip_scope(const u8g2gl_clip_scope&) = delete;
    u8g2gl_clip_scope& operator=(const u8g2gl_clip_scope&) = delete;
    u8g2gl_clip_scope(u8g2gl_clip_scope&&) = delete;
    u8g2gl_clip_scope& operator=(u8g2gl_clip_scope&&) = delete;

private:
    U8G2& display_;
    bool applied_;
};

/**
 * @brief Narrow the clip window for exactly as long as this guard is in scope,
 *        and put back the window it found. For widget code.
 *
 * A widget that draws sub-areas of its own box — the rows of a list, the cells
 * of a table — clips each one inside the clip the framework set for it
 * (u8g2gl_render_object()), and must leave that clip as it found it for the
 * rest of its render() and for the style outline drawn after it.
 * Construction reads the window in force (u8g2gl_get_clip()), intersects it
 * with @p rect (u8g2gl_rect_intersect()), and applies the intersection through
 * u8g2gl_apply_clip(); destruction applies the window it read. So the clip
 * only ever narrows, a guard can never widen past its widget's own clip, and
 * guards nest: each restores the one outside it.
 *
 * @code
 * void my_list::render(U8G2& display) {
 *     for (uint8_t row = 0; row < row_count_; ++row) {
 *         const u8g2gl_rect cell = {x_, static_cast<int16_t>(y_ + row * row_h_), w_, row_h_};
 *         u8g2gl_nested_clip clip(display, cell);
 *         if (!clip.drawable()) {
 *             continue;  // this row is wholly outside the widget's clip
 *         }
 *         display.drawUTF8(...);  // a long row stops at the cell's edge
 *     }   // the widget's own clip is back here
 * }
 * @endcode
 *
 * The restored window is the one read: the same rectangle, but where the
 * window was U8G2's unbounded one (no clip set), it comes back as the whole
 * display (see u8g2gl_get_clip()), which clips nothing more. Destroy guards in
 * reverse order of construction — scope does this — or an outer guard would
 * restore under an inner one.
 *
 * Distinct from u8g2gl_clip_scope, the framework's own guard around an object,
 * which sets an object's clip from the tree and resets to the full display.
 */
class u8g2gl_nested_clip {
public:
    /**
     * @brief Narrow the clip to @p rect within the window in force.
     *
     * @param display U8G2 instance to clip. Must outlive this guard.
     * @param rect    The region to allow, in device pixels. Only its
     *                intersection with the current window is applied.
     */
    u8g2gl_nested_clip(U8G2& display, const u8g2gl_rect& rect);

    /** @brief Put back the window found at construction, if this guard set one. */
    ~u8g2gl_nested_clip();

    /**
     * @brief Whether anything may be drawn inside this guard.
     *
     * @return false when @p rect and the window in force do not overlap, or
     *         the overlap lies wholly off the display. The window was then left
     *         untouched, as u8g2gl_apply_clip() leaves it, so the caller must
     *         draw nothing: what is in force is not the narrowed clip.
     */
    bool drawable() const { return applied_; }

    // Non-copyable, non-movable: a copy would restore the window twice.
    u8g2gl_nested_clip(const u8g2gl_nested_clip&) = delete;
    u8g2gl_nested_clip& operator=(const u8g2gl_nested_clip&) = delete;
    u8g2gl_nested_clip(u8g2gl_nested_clip&&) = delete;
    u8g2gl_nested_clip& operator=(u8g2gl_nested_clip&&) = delete;

private:
    U8G2& display_;
    u8g2gl_rect saved_;
    bool applied_;
};

// --- Per-object rendering ---

/**
 * @brief Render one object of a screen's flat tree inside the framework's
 *        containment (§11.3).
 *
 * In order: skips the object if it or any ancestor is hidden; otherwise
 * constructs a u8g2gl_state_saver, which saves the caller's U8G2 state and
 * establishes the framework's text baseline (top font positioning, reference
 * height over every glyph, direction 0); sets the clip window to the
 * effective clip (own bounds intersected with every ancestor's, or the
 * parent's clip for overflow="visible") with a
 * u8g2gl_clip_scope; calls the object's render() unless that clip is empty or
 * off the display, then draws its style `border` outline (below); and lets
 * the scope reset the clip window to the full display before the saver
 * restores the caller's state. U8G2GL's state is in force inside the render;
 * the caller's at every other moment.
 *
 * **The style outline (§10).** When the object's resolved style sets `border`
 * and the object does not frame its own box (u8g2gl_obj::draws_own_outline()),
 * a frame of that many pixels is drawn on its box, inside the edge, in the
 * style's `draw_color` and with its `radius`. A border of half the box's
 * shorter side or more fills it. It is drawn here, by the
 * framework, so that every element honours `border` with no code of its own.
 * It is drawn after render() and inside the same clip and state guard, so it
 * is clipped like everything else the object draws, and leaks no draw colour.
 * Children are rendered later in document order, so they draw over it.
 *
 * Clip lifetime is this function's responsibility, not the state saver's: its
 * u8g2gl_clip_scope sets the clip and resets it, the same guard a generated
 * draw call inside a bound container uses (§13.5). U8G2 cannot report its clip
 * window, so nothing can save and restore it, and a widget must not set one of
 * its own — it would replace the ancestor-intersected clip rather than narrow
 * it.
 *
 * Generated screen render functions call this once per object in document
 * order, and the editor build calls the same function, so the firmware and the
 * editor cannot contain two versions of the rule. The arguments are exactly a
 * u8g2gl_screen_desc's arrays: `u8g2gl_render_object(d, desc.objs, desc.parents, i)`.
 *
 * @param display U8G2 instance to draw into.
 * @param objs    The screen's object array, in document order. A null array or a
 *                null entry on the ancestry chain renders nothing.
 * @param parents The parallel parent-index array, or nullptr to use each
 *                object's own parent index (as for u8g2gl_effective_clip()).
 * @param index   Index of the object to render. Not bounds-checked — the arrays
 *                carry no length — so it must be less than the screen's
 *                object count.
 *
 * @note On return the clip window is the full display, not whatever it was
 *       before the call. U8G2 has no getter for the clip window, so it cannot be
 *       saved; and because each object's clip is computed from its ancestors
 *       rather than nested inside a parent's active clip, the full display is
 *       the correct state between objects.
 */
void u8g2gl_render_object(
    U8G2& display,
    u8g2gl_obj* const* objs,
    const uint8_t* parents,
    uint8_t index
);

/**
 * @brief Clear and re-render one object while the main loop is blocked
 *        ([D-5]), inside the same state guard as u8g2gl_render_object().
 *
 * The one implementation of a widget's render_animation_update() repaint. In
 * order: constructs a u8g2gl_state_saver (the caller's state saved, the
 * framework's baseline established); clips to the object's **own** bounds
 * through u8g2gl_apply_clip(); clears those bounds with draw colour 0, because
 * the buffer was not cleared on this path; calls render(), then draws the
 * style `border` outline exactly as u8g2gl_render_object() does, inside the
 * same clip; and resets the clip window to the full display before the saver
 * restores the caller's state.
 *
 * Own bounds rather than the effective clip because a widget holds no
 * reference to its screen's arrays, so its ancestors' bounds are out of reach.
 * Effective visibility is not checked for the same reason: an ancestor's hidden
 * flag is out of reach too.
 *
 * The caller pushes the result itself, with u8g2gl_partial_refresh() over the
 * same bounds, after this returns.
 *
 * @param display U8G2 instance to draw into.
 * @param obj     The object to repaint.
 * @return true if the object was repainted; false — and the display untouched —
 *         if its bounds are empty or lie wholly off the display.
 */
bool u8g2gl_repaint_object(U8G2& display, u8g2gl_obj& obj);

// --- The main handler ---

/**
 * @brief Run due timers, tick the active screen, redraw if needed, and report
 *        when to return.
 *
 * The one call an application makes each time round its loop. It is safe to
 * call as often as you like — if nothing has changed it ticks and returns
 * without touching the display.
 *
 * Due timers (u8g2gl_timer.h) run first, so a subject a timer writes is drawn
 * in the same frame. They run even when no screen is active.
 *
 * Not re-entrant: do not call it from a timer callback or a subject observer
 * it runs (§11.1).
 *
 * @param display The U8G2 instance. The application owns it, including its
 *                construction and its wiring; the framework only draws into it
 *                (§12.1).
 * @return 0 when the frame is left dirty (a subject was written during the
 *         render): call again at once (§11.2). Otherwise milliseconds until
 *         this needs calling again — the minimum deadline
 *         across every unpaused timer and every widget that is animating.
 *         U8G2GL_IDLE means no timer is pending and nothing is animating, and
 *         only an external change (a subject write, a screen switch) will
 *         require another frame.
 *
 *         Returning a deadline rather than a bool is what lets a battery-powered
 *         project sleep precisely instead of polling ([D-15]). Ignoring the
 *         return value and calling on a fixed interval is perfectly valid and
 *         costs only power.
 *
 * @code
 * void loop() {
 *     uint32_t idle_ms = ui_handler(u8g2);
 *     read_my_buttons();
 *     delay_or_sleep(idle_ms);
 * }
 * @endcode
 */
uint32_t ui_handler(U8G2& display);

/**
 * @brief ui_handler() rate-limited to at most once per period.
 *
 * Convenience for loops that call very frequently and would rather cap the
 * update rate than act on the returned deadline. Optional sugar over
 * ui_handler(); it adds no capability.
 *
 * @param display   The U8G2 instance.
 * @param period_ms Minimum interval between actual handler runs.
 * @return Milliseconds the caller may sleep, as ui_handler() returns: its own
 *         answer when the handler ran, and what is left of the period when the
 *         call was skipped. Never 0 for a skipped call.
 */
uint32_t ui_handler_run_in_period(U8G2& display, uint32_t period_ms);

#endif // U8G2GL_CORE_H
