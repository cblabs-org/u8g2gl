/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/core/u8g2gl_obj.h
 *
 * Purpose: The base class every visual element inherits. It exists so that the
 *          render loop, the hierarchy walks and the binding system can all work
 *          against one type without knowing what a widget actually draws —
 *          a label, a clock and a custom gauge are interchangeable to
 *          everything outside their own render().
 *
 *          Carries only what every element needs: geometry, flags, a parent
 *          index, its styles, and the tick/render lifecycle. Anything a
 *          single widget needs belongs in that widget, not here — this type is
 *          instantiated once per element on a constrained target, so every byte
 *          added here is multiplied across the screen.
 *
 *          Implements the virtual-base decision [PD-3] and the flat-hierarchy
 *          model [A-3]. Widgets in PR-03 subclass this; generated screen code
 *          constructs and configures it via the setters below.
 *
 * Description: Geometry, flags, parent index, dirty tracking, subject bindings,
 *              style, and the two-phase tick/render lifecycle with the blocked-
 *              loop escape hatch
 *
 * Exported Classes:
 * - u8g2gl_binding_slot: opaque storage for one binding, the element of a
 *                        binding pool an application or generated code declares
 *     - layout:              The private descriptor's members, for size and alignment
 * - u8g2gl_obj: base class for all widgets
 *
 *     Geometry:
 *     - set_coords():        Position and size in device pixels; a move
 *                            carries the object's contents with it
 *     - set_x(), set_y(), set_w(), set_h(): Per-axis setters, for binding a single axis
 *     - get_x(), get_y(), get_w(), get_h(): Individual accessors
 *
 *     Visibility & flags:
 *     - set_flag(), clear_flag(), has_flag(): Set, clear or test a U8G2GL_FLAG_* bit
 *     - set_hidden(), is_hidden(): Exclude from rendering
 *     - set_disabled(), is_disabled(): Exclude from focus and input
 *     - set_overflow(), get_overflow(): Clip to its own box, or to its parent's clip (§11.3)
 *     - is_focused():        Whether the focus ring has focused this object (§12.2)
 *
 *     Hierarchy and dirty state:
 *     - set_parent_index(), get_parent_index(): Index into the screen's flat object array
 *     - mark_dirty(), is_dirty(), clear_dirty(): The object's own redraw flag
 *
 *     Data binding:
 *     - bind_text():         Bind display text to a subject
 *     - get_bound_text_subject(), get_bound_text_fmt(), get_bound_text_type():
 *                            What an active text binding reads, for the editor
 *     - bind_x(), bind_y():  Bind a position, container-relative, to an int subject ([D-20])
 *     - bind_width(), bind_height(): Bind a size to an int subject ([D-20])
 *     - bind_flag_if_eq(), bind_flag_if_not_eq(), bind_flag_if_gt(),
 *       bind_flag_if_lt():   Conditional flag from a subject's value
 *     - add_value_binding(): (protected) pool slot + observer for a widget's
 *                            own bind_* method
 *     - bound_text():        (protected) a text binding's current text, read at
 *                            render time
 *     - bound_value_subject(): (protected) the subject a widget's own value
 *                            binding observes, for input that writes it back
 *     - on_text_binding_changed(): (protected, virtual) the hook a bound
 *                            subject's change calls
 *
 *     Style and focus (§10, §12):
 *     - set_look():          The style the element was designed with
 *     - apply_style():       Lay a style over the look, replacing any earlier one
 *     - clear_style():       Take the applied style off again
 *     - get_resolved_style(): The style render() draws with: the look, then
 *                            the applied style, then the focus style
 *     - set_font(), set_draw_color(), set_invert(), set_padding(), set_border(),
 *       set_radius(), set_align(), set_valign(), set_font_mode(),
 *       set_bitmap_mode():   Removed: calling one is a compile error that says
 *                            to apply a style
 *     - on_font_changed():   (protected, virtual) the hook a new font calls
 *     - set_focused():       (framework) take or lose focus
 *     - on_press_input():    (virtual) a press reached this focused object; the
 *                            switch toggles
 *     - draws_inverted():    (protected) whether render() draws the inverted
 *                            look now: `invert`, or focus with no focus
 *                            style; never while disabled
 *     - begin_inverted_box(): (protected) fill the box for the inverted look;
 *                            returns the colour content draws in
 *
 *     Child events (design_spec "Child events for C++ extensions"):
 *     - on_child_event():    (virtual) something happened to a descendant;
 *                            return true to stop it travelling further up
 *     - offer_child_event(): (protected) offer an event that happened to this
 *                            element to its ancestors, nearest first
 *
 *     Lifecycle (virtual):
 *     - tick():              Advance animation; returns next deadline
 *     - render():            Draw to the U8G2 buffer
 *     - render_animation_update(): Redraw an animation while the loop is blocked
 *     - draws_own_outline(): Whether render() frames the box itself, so the
 *                            framework skips the style `border` outline
 *
 *     Collection storage and instance buffers (virtual, §9.2, §9.7):
 *     - attach_rows():       Receive a `<data>`'s generated storage at init
 *     - attach_buffer():     Receive a `<buffer>`'s generated bytes at init (§9.7)
 *
 *     Layout + C++ widgets (virtual, §6.5):
 *     - on_view_ready():     Its <view>'s elements are built and configured
 *
 * Exported Functions:
 * - u8g2gl_set_binding_pool(): Hand the runtime the pool every binding is made
 *                              in (§16); generated ui_init() calls it first
 *
 * Exported Macros:
 * - U8G2GL_SET_BINDING_POOL(): Declare a pool of N slots and set it, in one
 *                              line, for code that binds by hand (§16)
 *
 * Exported Constants:
 * - U8G2GL_BOUND_TEXT_BUFFER_SIZE: The buffer an int text binding formats into
 */
#ifndef U8G2GL_OBJ_H
#define U8G2GL_OBJ_H

#include <type_traits>

#include "core/u8g2gl_types.h"
#include "core/u8g2gl_tree.h"
#include "core/u8g2gl_config.h"
#include "binding/u8g2gl_subject.h"
#include "style/u8g2gl_style.h"

// Forward declaration of U8G2
class U8G2;
// A collection's rows (u8g2gl_rows.h); only a widget with <data> includes it.
class u8g2gl_rows;

/**
 * @brief Bytes of stack a text-drawing widget reserves to format an int-bound
 *        text (bind_text with an int subject), terminator included.
 *
 * A bound int has no string of its own to point at, so it is formatted at render
 * time into a buffer on the stack of render() — never a per-object buffer, which
 * would cost this much RAM in every label whether bound or not. The longest
 * int32_t is 11 characters, leaving room for a unit such as "°C" (3 bytes in
 * UTF-8). A longer result is truncated, never overflowed.
 * Define it before including this header to change it.
 */
#ifndef U8G2GL_BOUND_TEXT_BUFFER_SIZE
#define U8G2GL_BOUND_TEXT_BUFFER_SIZE 32
#endif

/**
 * @brief One slot of a binding pool: opaque storage for one binding.
 *
 * Every bind_*() call takes one slot from the active pool (§8). The slot's
 * contents are the runtime's private business; what is public is its size and
 * alignment, so a pool can be declared where its size is known — by generated
 * code, from the document's binding count ([D-21]) — and handed to the runtime
 * with u8g2gl_set_binding_pool(). That is what lets a library compiled on its
 * own, with no build flag, use a pool of exactly the project's size (§16).
 *
 * Declare an array of these with static storage and never touch its bytes.
 * The layout below mirrors the runtime's private descriptor member for member,
 * so its size and alignment match it on every target; src/core/u8g2gl_obj.cpp
 * static_asserts both, so a change to one that is not made to the other fails
 * to compile rather than corrupting memory. It is 20 bytes on a 32-bit target.
 */
struct u8g2gl_binding_slot {
    /// The private descriptor's members, type for type and in order.
    struct layout {
        void* pointers[2];
        union {
            const char* text;
            int32_t value;
        } operand;
        u8g2gl_observer_cb cb;
        uint8_t bytes[4];
    };
    /// Not for use outside the runtime.
    alignas(layout) unsigned char storage_[sizeof(layout)];
};

/**
 * @brief Hand the runtime the pool every later binding is made in (§16).
 *
 * Generated code calls this first in ui_init(), with a pool declared in
 * `ui.cpp` and sized from the document, so the firmware reserves exactly the
 * bindings it makes, on every toolchain, without a build flag.
 *
 * **There is no pool until one is set.** The runtime reserves none of its own,
 * so until this is called every bind_*() returns false and changes nothing.
 * **By default that false is the only sign, so check it.** Building the library
 * with U8G2GL_DEBUG defined (u8g2gl_config.h) makes such a bind stop with a
 * message instead, and so does one past @p count or @p per_obj_max. Code that
 * binds by hand, with no ui_init(), sets a pool first;
 * U8G2GL_SET_BINDING_POOL() does it in one line.
 *
 * **Call it before any binding.** A binding's slot is registered with its
 * subject by address, so a pool cannot be swapped under a live binding. A call
 * is refused, changing nothing, when:
 * - a pool has already been set: the first pool set is kept, so an application
 *   that sets a larger pool before ui_init() keeps it for its own bindings too.
 *   Calling again with the same pool, count and cap changes nothing and
 *   succeeds, so re-running ui_init() is harmless;
 * - @p count is 0.
 *
 * Every slot is reset when the pool is taken. The runtime keeps only a pointer
 * and two counts: it allocates nothing ([D-1]).
 *
 * @param slots       The pool, with static storage: it must outlive every
 *                    object bound in it. nullptr returns to having no pool,
 *                    refused while the active pool holds a binding.
 * @param count       Slots at @p slots. Binding past it returns false.
 * @param per_obj_max Most bindings one object may hold; one more returns false.
 * @return true when @p slots is the active pool on return (or, for nullptr,
 *         when there is none); false when the call was refused.
 */
bool u8g2gl_set_binding_pool(u8g2gl_binding_slot* slots, size_t count, uint8_t per_obj_max);

/**
 * @brief Declare a static binding pool of @p slot_count slots and set it (§16).
 *
 * The one line that code binding by hand needs, before its first bind_*():
 *
 * @code
 * void setup() {
 *     U8G2GL_SET_BINDING_POOL(4);          // room for four bindings
 *     label.bind_text(&temperature, "%d C");
 * }
 * @endcode
 *
 * One slot serves one binding, and costs 20 bytes of RAM on a 32-bit target.
 * One object may hold up to U8G2GL_MAX_BINDINGS_PER_OBJ of them; call
 * u8g2gl_set_binding_pool() directly for another cap. A project whose
 * generated ui_init() makes every binding does not need this. One that also
 * binds by hand uses it before ui_init(), with slots for both
 * (U8G2GL_MAX_TOTAL_BINDINGS plus its own) and needs the generated cap to
 * cover its own objects.
 *
 * An expression, so its result can be checked, or initialise a file-scope
 * constant. Each use in the source declares a pool of its own, and only the
 * first one set is taken, so use it once.
 *
 * @param slot_count Slots to reserve: a compile-time constant, at least 1.
 * @return As u8g2gl_set_binding_pool(): true when this pool is the active one.
 */
#define U8G2GL_SET_BINDING_POOL(slot_count)                                                   \
    ([]() -> bool {                                                                           \
        static_assert(U8G2GL_MAX_BINDINGS_PER_OBJ <= 255,                                     \
                      "u8g2gl_set_binding_pool() takes a uint8_t cap");                       \
        static u8g2gl_binding_slot pool[(slot_count)];                                        \
        return u8g2gl_set_binding_pool(pool, (slot_count), U8G2GL_MAX_BINDINGS_PER_OBJ);      \
    }())

class u8g2gl_obj {
public:
    u8g2gl_obj();
    virtual ~u8g2gl_obj();

    // --- Coordinates ---

    /**
     * @brief Set position and size, in device pixels.
     *
     * THE COORDINATE CONTRACT. A child's position is written relative to its
     * container in the XML, resolved to an absolute device position at build
     * time ([D-7]), and **stays relative to its container when the container
     * moves**: moving an object (a changed x or y, here or through set_x() /
     * set_y()) moves every descendant by the same amount, and the container
     * origin each descendant's position binding adds (bind_x(), bind_y()) with
     * it. So get_x() and get_y() are absolute, always, and a child keeps the
     * place it was given inside its container. Resizing moves nothing.
     *
     * Positions are stored absolute rather than relative ([A-3]): no object
     * grows, and drawing code reads its own box directly. The descendants are
     * found in the screen's tree, the one in the open u8g2gl_event_scope
     * (tick, render, input, generated init) or else the active screen's; an
     * object on neither moves alone. No layout is recomputed at run time.
     *
     * Marks the frame dirty if any of the four values actually changes, and
     * each carried descendant dirty with it.
     *
     * @param x Left edge.
     * @param y Top edge.
     * @param w Width; the element occupies x .. x+w-1 inclusive.
     * @param h Height; the element occupies y .. y+h-1 inclusive.
     */
    void set_coords(int16_t x, int16_t y, int16_t w, int16_t h);

    /**
     * @brief Set the left edge alone, in device pixels.
     *
     * Exists so a `bind_width`-style observer bound to a single geometry
     * subject ([D-20]) has a setter to call — it receives one value and has
     * nothing sensible to pass for the other three axes that set_coords()
     * requires. A change carries every descendant with it, as set_coords()
     * says. Marks the frame dirty if the value actually changes.
     *
     * @param x Left edge.
     */
    void set_x(int16_t x);

    /**
     * @brief Set the top edge alone, in device pixels.
     *
     * See set_x() for why a per-axis setter exists ([D-20]). A change carries
     * every descendant with it, as set_coords() says. Marks the frame dirty if
     * the value actually changes.
     *
     * @param y Top edge.
     */
    void set_y(int16_t y);

    /**
     * @brief Set the width alone, in device pixels.
     *
     * See set_x() for why a per-axis setter exists ([D-20]). Marks the frame
     * dirty if the value actually changes.
     *
     * @param w Width; the element occupies x .. x+w-1 inclusive.
     */
    void set_w(int16_t w);

    /**
     * @brief Set the height alone, in device pixels.
     *
     * See set_x() for why a per-axis setter exists ([D-20]). Marks the frame
     * dirty if the value actually changes.
     *
     * @param h Height; the element occupies y .. y+h-1 inclusive.
     */
    void set_h(int16_t h);

    int16_t get_x() const;  ///< @brief Left edge in device pixels.
    int16_t get_y() const;  ///< @brief Top edge in device pixels.
    int16_t get_w() const;  ///< @brief Width in device pixels.
    int16_t get_h() const;  ///< @brief Height in device pixels.

    // --- Flags ---

    /**
     * @brief Set a flag bit.
     * @param flag One of the U8G2GL_FLAG_* constants, e.g. U8G2GL_FLAG_HIDDEN.
     */
    void set_flag(uint8_t flag);

    /**
     * @brief Clear a flag bit.
     * @param flag One of the U8G2GL_FLAG_* constants.
     */
    void clear_flag(uint8_t flag);

    /**
     * @brief Test a flag bit on this object only.
     *
     * This does not consider ancestors. An object whose own HIDDEN flag is clear
     * may still be invisible because a container above it is hidden — use
     * u8g2gl_is_effectively_visible() when the answer must account for the
     * hierarchy, which is what the render loop does.
     *
     * @param flag One of the U8G2GL_FLAG_* constants.
     * @return true if the bit is set on this object.
     */
    bool has_flag(uint8_t flag) const;

    // Convenience wrappers over the two flags widgets use most
    /**
     * @brief Set or clear U8G2GL_FLAG_HIDDEN.
     *
     * Public API called imperatively (`obj->set_hidden(true)`), not only via a
     * binding — so unlike the flag-binding path, nothing else guarantees a
     * repaint here. Marks the frame dirty if the flag's value actually changes.
     *
     * **On an element with conditions on `hidden`, the conditions decide.** What
     * is set here lasts until the subject of one of them next changes; the flag
     * is then what the conditions say (bind_flag_if_eq()). So use one way or the
     * other for an element. To hide one for a reason of the program's own, give
     * it another condition, on a subject the program sets.
     *
     * @param h true to hide the object, false to show it.
     */
    void set_hidden(bool h);
    bool is_hidden() const;       ///< @brief This object's own hidden flag; ignores ancestors.

    /**
     * @brief Set or clear U8G2GL_FLAG_DISABLED.
     *
     * Public API called imperatively, same reasoning as set_hidden(), and the
     * same rule on an element with conditions on `disabled`. Marks the frame
     * dirty if the flag's value actually changes.
     *
     * @param d true to disable the object, false to enable it.
     */
    void set_disabled(bool d);
    bool is_disabled() const;     ///< @brief This object's own disabled flag.

    /**
     * @brief Choose what this object's drawing is clipped to (§11.3).
     *
     * U8G2GL_OVERFLOW_CLIP, the default, clips it to its own box within its
     * ancestors'; U8G2GL_OVERFLOW_VISIBLE to its parent's clip instead, so it
     * can draw past its own box but never past its container or the panel.
     * Its children are clipped as they always are, to their own boxes within
     * their ancestors'. Kept in U8G2GL_FLAG_OVERFLOW_VISIBLE, so it costs no
     * byte. Marks the frame dirty if the value actually changes.
     *
     * @param overflow U8G2GL_OVERFLOW_CLIP or U8G2GL_OVERFLOW_VISIBLE.
     */
    void set_overflow(u8g2gl_overflow_t overflow);
    u8g2gl_overflow_t get_overflow() const;  ///< @brief What this object is clipped to.

    // --- Parent index ---

    /**
     * @brief Record this object's parent as an index into the screen's array.
     *
     * The hierarchy is a flat array with one parent index per object rather than
     * a tree — see the design note in u8g2gl_tree.h for why. Generated code sets
     * this during init; U8G2GL_NO_PARENT marks a root.
     *
     * Marks the frame dirty if the index actually changes — reparenting affects
     * effective visibility and clipping (u8g2gl_tree.h), so it is a mutator that
     * changes what is drawn just as much as set_hidden() is (§11.2). This gap
     * was latent rather than live (generated init() code sets this once, before
     * the first frame), but PR-3R WO2 closes it anyway: WO1 established the rule
     * for every such mutator, and an undocumented exception here would read as
     * an oversight.
     *
     * @param idx Index of the parent within the same screen's object array, or
     *            U8G2GL_NO_PARENT for a top-level element.
     */
    void set_parent_index(uint8_t idx);

    /**
     * @brief This object's parent index.
     *
     * Used as a fallback by the ancestry walks when no parallel parent array is
     * supplied — see u8g2gl_is_effectively_visible().
     *
     * @return Parent index, or U8G2GL_NO_PARENT if this is a root.
     */
    uint8_t get_parent_index() const;

    // --- Dirty tracking ---

    /**
     * @brief Signal that this object's appearance has changed.
     *
     * Sets the per-object dirty flag and raises the screen-level flag that gates
     * the whole frame. Dirty tracking here decides whether a frame is drawn at
     * all — it never skips an individual object, because a full-frame redraw
     * follows clearBuffer() and skipping one object would simply leave a hole
     * ([D-4]). What it saves is the sendBuffer(), which is the expensive part.
     *
     * Widgets call this from tick() when animation state advances, and the
     * binding system calls it when an observed subject changes.
     */
    void mark_dirty();

    bool is_dirty() const;   ///< @brief Whether this object has changed since the last clear.
    void clear_dirty();      ///< @brief Reset the dirty flag; called by the framework after a frame.

    // --- Data Binding (§8, §13.8) ---
    // WO6 Round 2: parameters take the non-template `_base` types, not the
    // default-capacity aliases (u8g2gl_subject_int == u8g2gl_subject_int_n<>).
    // Any u8g2gl_subject_*_n<N> converts implicitly to its base, so a
    // right-sized subject (e.g. u8g2gl_subject_int_n<2>) can now actually be
    // bound through this API — Finding B's per-subject sizing was otherwise
    // unreachable. Existing call sites using the default aliases still
    // compile unchanged.
    // Binding capacity contract (PR-04 WO2): a successful first binding call
    // consumes exactly one slot of the shared binding pool and exactly one
    // observer slot on the subject, and a call that cannot have both consumes
    // neither and returns false. No pool set is the same refusal: every method
    // below needs one first (U8G2GL_SET_BINDING_POOL()). The generator counts capacities against this
    // invariant ([D-21]), so a method that consumed two of either would make
    // generated capacities silently too small.

    /**
     * @brief Bind this object's text to an int subject.
     *
     * The object registers as an observer; each change calls
     * on_text_binding_changed(), and a text-drawing widget formats the subject's
     * value when it renders (bound_text()). **An active binding wins over a
     * literal text** whichever was set first (the manifests: "Overridden when
     * bind_text is active"). The bind_text() overloads are mutually
     * exclusive per object: binding one replaces the other.
     *
     * The value is drawn as a plain decimal number, without snprintf(). For a
     * unit or padding, use the overload that takes a format.
     *
     * @code
     * U8G2GL_SET_BINDING_POOL(1);          // once, before the first binding
     * label.bind_text(&temperature);
     * @endcode
     *
     * @pre A binding pool is set: generated ui_init() sets one, and hand-written
     *      code calls U8G2GL_SET_BINDING_POOL(n) first.
     * @param subject Subject to observe. Must outlive this object — subjects are
     *                statically allocated by generated code, so this holds by
     *                construction for generated screens.
     * @return false if @p subject is null, no binding pool is set, or the pool
     *         or the subject's observer capacity is exhausted; no binding is
     *         registered.
     */
    bool bind_text(u8g2gl_subject_int_base* subject) {
        return bind_int_text(subject, nullptr, &u8g2gl_obj::format_plain);
    }

    /**
     * @brief Bind this object's text to an int subject, through a printf format.
     *
     * As the overload without a format, which draws the same as "%d". **Calling
     * this one links snprintf()**, about 1.3 KB of flash on a board whose
     * framework does not link it already (RP2040); it costs no RAM.
     *
     * @code
     * label.bind_text(&temperature, "%d C");
     * @endcode
     *
     * @param subject Subject to observe. Must outlive this object.
     * @param fmt     printf format for the value, given it as an `int`
     *                (e.g. "%d°C"); must outlive this object. nullptr means "%d".
     *                The result is truncated to U8G2GL_BOUND_TEXT_BUFFER_SIZE - 1
     *                bytes.
     * @return As the overload without a format.
     */
    bool bind_text(u8g2gl_subject_int_base* subject, const char* fmt) {
        return bind_int_text(subject, fmt, &u8g2gl_obj::format_printf);
    }

    /**
     * @brief Bind this object's text to a string subject.
     *
     * As the int overload, unformatted: a text-drawing widget draws the
     * subject's own buffer, so nothing is copied. An active binding wins over a
     * literal text whichever was set first.
     *
     * @pre A binding pool is set: generated ui_init() sets one, and hand-written
     *      code calls U8G2GL_SET_BINDING_POOL(n) first.
     * @param subject Subject to observe. Must outlive this object.
     * @return false if @p subject is null, no binding pool is set, or the pool
     *         or the subject's observer capacity is exhausted; no binding is
     *         registered.
     */
    bool bind_text(u8g2gl_subject_string_base* subject);

    /**
     * @brief Bind the left edge to an int subject, relative to a container
     *        ([D-20] and its 2026-09-19 amendment, §7.2).
     *
     * A bound coordinate means what a literal one means: a position inside the
     * element's container. The runtime stores absolute coordinates, so the
     * container's absolute origin is passed here and added to every value: a
     * child of a container at x=40 bound to 5 is at x=45. A screen-level
     * element passes 0. The generator emits the container's designed corner as
     * a literal, or, when an ancestor's position is bound on the same axis and
     * so has already moved the container, the container's corner as it is now,
     * `container.get_x()` (§7.2). After this binding is registered, a move of
     * the container moves the origin with it (set_coords()), so the next value
     * is still placed inside the container; a move made before it is
     * registered is not seen, which is why the origin is read at registration.
     *
     * Each change calls set_x(origin + value), so the frame is marked dirty only
     * when the position actually changes — a moved element on an otherwise
     * static screen is redrawn (§11.2). The current value is applied
     * immediately. Nothing re-resolves anchors. A container whose own position
     * is bound may hold children (§7.2, Q-16 closed): its move carries them as
     * any moved container's does. **The sum is clamped to int16_t, not each term**, so
     * a large origin plus a large value pins the element at the edge of the
     * coordinate space instead of wrapping.
     *
     * @pre A binding pool is set: generated ui_init() sets one, and hand-written
     *      code calls U8G2GL_SET_BINDING_POOL(n) first.
     * @param subject Subject to observe. Must outlive this object.
     * @param origin  The container's absolute left edge; 0 at screen level.
     * @return false if @p subject is null, no binding pool is set, or the pool
     *         or the subject's observer capacity is exhausted; no binding is
     *         registered.
     */
    bool bind_x(u8g2gl_subject_int_base* subject, int16_t origin);

    /** @brief Bind the top edge, relative to a container's top @p origin; see bind_x(). */
    bool bind_y(u8g2gl_subject_int_base* subject, int16_t origin);

    /**
     * @brief Bind the width to an int subject ([D-20]).
     *
     * A size is a length, not a position, so it takes no origin. Each change
     * calls set_w(); values outside the int16_t range are clamped to it.
     *
     * @pre A binding pool is set: generated ui_init() sets one, and hand-written
     *      code calls U8G2GL_SET_BINDING_POOL(n) first.
     */
    bool bind_width(u8g2gl_subject_int_base* subject);

    /** @brief Bind the height to an int subject; see bind_width(). */
    bool bind_height(u8g2gl_subject_int_base* subject);

    /**
     * @brief Set a flag while a subject's value meets a condition.
     *
     * An object may have several conditions on one flag, on one subject or
     * many: the flag is set while **any** of them holds, and clear when none
     * does, whatever order they were made in and their subjects change in.
     * Evaluated once immediately, so the flag is correct before the first frame.
     *
     * @pre A binding pool is set: generated ui_init() sets one, and hand-written
     *      code calls U8G2GL_SET_BINDING_POOL(n) first.
     * @param subject   Subject to observe. Must outlive this object.
     * @param ref_value Value to compare against.
     * @param flag      The flag (e.g., U8G2GL_FLAG_HIDDEN).
     * @return false if @p subject is null, no binding pool is set, or the pool
     *         or the subject's observer capacity is exhausted; no binding is
     *         registered.
     */
    bool bind_flag_if_eq(u8g2gl_subject_int_base* subject, int32_t ref_value, uint8_t flag);
    bool bind_flag_if_not_eq(u8g2gl_subject_int_base* subject, int32_t ref_value, uint8_t flag);
    bool bind_flag_if_gt(u8g2gl_subject_int_base* subject, int32_t ref_value, uint8_t flag);
    bool bind_flag_if_lt(u8g2gl_subject_int_base* subject, int32_t ref_value, uint8_t flag);

    /**
     * @brief The same comparisons on a bool subject, against a bool.
     *
     * One overload per subject type, so a call resolves on every target. A
     * second, int32_t overload made `bind_flag_if_eq(&b, 0, flag)` ambiguous
     * wherever int32_t is not int — on xtensa (ESP32) it is long, and a
     * literal 0 converts to long and to bool at the same rank. An integer
     * argument now converts to bool: 0 is false, any other value true.
     *
     * @pre A binding pool is set: generated ui_init() sets one, and hand-written
     *      code calls U8G2GL_SET_BINDING_POOL(n) first.
     */
    bool bind_flag_if_eq(u8g2gl_subject_bool_base* subject, bool ref_value, uint8_t flag);
    bool bind_flag_if_not_eq(u8g2gl_subject_bool_base* subject, bool ref_value, uint8_t flag);

    void* get_bound_text_subject() const;
    const char* get_bound_text_fmt() const;
    u8g2gl_subject_type_t get_bound_text_type() const;

    // --- Style (§10, §13.7) ---

    /**
     * @brief Give the element its look: the complete style it was designed with.
     *
     * Generated code calls it once per element, with a `const` style that
     * holds everything the design says about that element. The element keeps
     * only the pointer. One given no look has every property at its default.
     *
     * Hand-written code uses it the same way, for the elements it builds. To
     * change how an element looks for a while, use apply_style(), which can be
     * taken off again.
     *
     * Marks the frame dirty, and measures again whatever depends on the font.
     *
     * @param look The look. Must outlive this element.
     */
    void set_look(const u8g2gl_style& look);

    /** @brief Refused: a temporary style would be gone before it was drawn. */
    void set_look(const u8g2gl_style&& look) = delete;

    /**
     * @brief Lay a style over the element's look.
     *
     * Only the properties @p style sets are taken from it; the rest stay as
     * the look has them. An element has one applied style: a second call
     * replaces the first. clear_style() takes it off. While the element has
     * focus, its focus style goes over both.
     *
     * The element keeps only the pointer, so a `const` style stays in flash
     * and is shared by every element it is applied to. Applying the `const`
     * style it already has does nothing.
     *
     * @param style The style. Must outlive this element, or be cleared first.
     */
    void apply_style(const u8g2gl_style& style);

    /**
     * @brief Lay a style kept in RAM over the element's look.
     *
     * As for a `const` one, except that applying the same style again always
     * measures and draws the element again: the program may have changed the
     * style since, and the pointer cannot show that. So after changing one,
     * apply it again to each element that has it.
     *
     * @param style The style. Must outlive this element, or be cleared first.
     */
    void apply_style(u8g2gl_style& style);

    /** @brief Refused: a temporary style would be gone before it was drawn. */
    void apply_style(const u8g2gl_style&& style) = delete;

    /** @brief Take the applied style off, back to the element's look. Does
     *         nothing when there is none. */
    void clear_style();

    /**
     * @brief The style render() draws with now: the look, with the applied
     *        style's properties over it, then the focus style's while the
     *        element has focus.
     *
     * A value, not a reference to anything shared, so two results held at once
     * are independent and a later change to either element alters neither.
     * Worked out on each call: take it once at the top of a render().
     */
    u8g2gl_style get_resolved_style() const;

    /**
     * @brief Take or lose focus (§12.2). Called by the framework's focus ring
     *        only; an application moves focus by dispatching events.
     *
     * Sets or clears U8G2GL_FLAG_FOCUSED, and U8G2GL_FLAG_FOCUS_STYLED with
     * it when the ring entry has a focus style, which decides whether focus
     * alone inverts (draws_inverted()). The style itself is not kept here:
     * get_resolved_style() reads it from the active screen's ring, so an
     * element pays no RAM for it, and losing focus leaves nothing to undo.
     * The frame is marked dirty either way.
     *
     * @param focused true to take focus, false to lose it. The screen's
     *                focus_pos must be this element's ring entry when it is
     *                called: before the position moves away, after it arrives.
     * @param styled  Whether the ring entry has a focus style; ignored when
     *                focus is lost.
     */
    void set_focused(bool focused, bool styled = false);

    /** @brief Whether the focus ring has focused this object (U8G2GL_FLAG_FOCUSED). */
    bool is_focused() const;

    /**
     * @brief A press reached this object while it held focus.
     *
     * Called by u8g2gl_dispatch() (which the generated ui_dispatch() wraps)
     * before the object's `press` events run, so a
     * `press` callback sees what the press did. The default does nothing. The
     * switch overrides it to toggle (§12.3): input is the one place a value
     * changes from the device's side, and the only source of `value_changed`.
     * Adds a vtable slot only; no per-object bytes.
     *
     * @return true when the press changed the object's value, which fires the
     *         object's `value_changed` events.
     */
    virtual bool on_press_input();

    /**
     * @brief Something happened to an element this one contains, at any depth
     *        (design_spec "Child events for C++ extensions").
     *
     * The hook a C++ extension overrides to hear its children: a layout + C++
     * widget learns that a label in its `<view>` finished a scroll cycle, that
     * a nested switch was toggled, that focus moved onto one of its elements.
     * An event is offered to the source's parent first, then its parent's
     * parent, and so on, until a hook returns true or the root is passed. The
     * source itself is never offered its own event. The events are the
     * u8g2gl_trigger_t kinds; design_spec lists when each fires.
     *
     * Runs synchronously where the event is detected: in input dispatch, a
     * focus change, a tick, or a render. A handler may change any state (set a
     * label's text, move or hide an element); the change marks the frame dirty
     * and takes effect on the next frame. A handler must not call
     * u8g2gl_dispatch(), which is not re-entrant, and must not draw. Adds a
     * vtable slot only; no per-object bytes. The default handles nothing.
     *
     * @param source The element the event happened to; a descendant of this one.
     * @param event  What happened.
     * @return true when the event is handled, which stops it travelling further
     *         up; false to pass it on to the next ancestor.
     */
    virtual bool on_child_event(u8g2gl_obj* source, u8g2gl_trigger_t event);

    // --- Removed: one style property at a time ---
    // An element has no properties of its own to set: its look is a constant,
    // and changing it at run time means applying a style. Each call below was
    // that change once; the message says what to write instead. Templates, so
    // the message appears only where a call is written. A widget class may
    // still declare its own function by one of these names, which hides it.
    template <typename T>
    void set_font(T) {
        static_assert(!std::is_same_v<T, T>, "U8G2GL: an element has no set_font(). Declare a style, for example "
                                             "`static constexpr u8g2gl_style s = u8g2gl_style().with_font(...);`, "
                                             "and call apply_style(s)");
    }
    template <typename T>
    void set_draw_color(T) {
        static_assert(!std::is_same_v<T, T>, "U8G2GL: an element has no set_draw_color(). Declare a style, for example "
                                             "`static constexpr u8g2gl_style s = u8g2gl_style().with_draw_color(...);`, "
                                             "and call apply_style(s)");
    }
    template <typename T>
    void set_invert(T) {
        static_assert(!std::is_same_v<T, T>, "U8G2GL: an element has no set_invert(). Declare a style, for example "
                                             "`static constexpr u8g2gl_style s = u8g2gl_style().with_invert(...);`, "
                                             "and call apply_style(s)");
    }
    template <typename T>
    void set_padding(T) {
        static_assert(!std::is_same_v<T, T>, "U8G2GL: an element has no set_padding(). Declare a style, for example "
                                             "`static constexpr u8g2gl_style s = u8g2gl_style().with_padding(...);`, "
                                             "and call apply_style(s)");
    }
    template <typename T>
    void set_border(T) {
        static_assert(!std::is_same_v<T, T>, "U8G2GL: an element has no set_border(). Declare a style, for example "
                                             "`static constexpr u8g2gl_style s = u8g2gl_style().with_border(...);`, "
                                             "and call apply_style(s)");
    }
    template <typename T>
    void set_radius(T) {
        static_assert(!std::is_same_v<T, T>, "U8G2GL: an element has no set_radius(). Declare a style, for example "
                                             "`static constexpr u8g2gl_style s = u8g2gl_style().with_radius(...);`, "
                                             "and call apply_style(s)");
    }
    template <typename T>
    void set_align(T) {
        static_assert(!std::is_same_v<T, T>, "U8G2GL: an element has no set_align(). Declare a style, for example "
                                             "`static constexpr u8g2gl_style s = u8g2gl_style().with_align(...);`, "
                                             "and call apply_style(s)");
    }
    template <typename T>
    void set_valign(T) {
        static_assert(!std::is_same_v<T, T>, "U8G2GL: an element has no set_valign(). Declare a style, for example "
                                             "`static constexpr u8g2gl_style s = u8g2gl_style().with_valign(...);`, "
                                             "and call apply_style(s)");
    }
    template <typename T>
    void set_font_mode(T) {
        static_assert(!std::is_same_v<T, T>, "U8G2GL: an element has no set_font_mode(). Declare a style, for example "
                                             "`static constexpr u8g2gl_style s = u8g2gl_style().with_font_mode(...);`, "
                                             "and call apply_style(s)");
    }
    template <typename T>
    void set_bitmap_mode(T) {
        static_assert(!std::is_same_v<T, T>, "U8G2GL: an element has no set_bitmap_mode(). Declare a style, for example "
                                             "`static constexpr u8g2gl_style s = u8g2gl_style().with_bitmap_mode(...);`, "
                                             "and call apply_style(s)");
    }

    // --- Virtual lifecycle ---

    /**
     * @brief Advance animation state and report when attention is next needed.
     *
     * Called once per frame before rendering. A widget updates its own timing
     * here — scroll offset, blink phase, interpolation — and calls mark_dirty()
     * if anything visible changed.
     *
     * The return value is what lets the application sleep precisely rather than
     * poll: ui_handler() takes the minimum across every object and hands that to
     * the caller ([D-15]). A clock blinking at 500 ms returns the remainder to
     * its next toggle; a static label returns U8G2GL_IDLE.
     *
     * @param now_ms Current time in milliseconds, from the application's clock.
     * @return Milliseconds until this object next needs a tick, or U8G2GL_IDLE
     *         if it is not animating. Returning U8G2GL_IDLE is always safe —
     *         it costs only the sleep hint, never correctness.
     */
    virtual uint32_t tick(uint32_t now_ms);

    /**
     * @brief Draw this object into the display buffer.
     *
     * The framework has already set the clip window to this object's effective
     * bounds and saved the U8G2 state, so an implementation may set font and
     * draw colour freely without restoring them, and cannot paint outside its
     * own region (§11.3).
     *
     * Called every frame for every visible object — there is no per-object skip
     * ([D-4]). Implementations should therefore be cheap and must not allocate.
     *
     * @param display The U8G2 instance owned by the application.
     */
    virtual void render(U8G2& display);

    /**
     * @brief Whether render() draws this element's `border` itself.
     *
     * The framework draws a style's `border` as a frame of that width on the
     * element's box, after render(), for every element (§10). An element whose
     * render() frames its own box would then draw those pixels twice, which is
     * invisible in draw colours 0 and 1 but not under xor, where the second
     * pass erases the first and the frame disappears. Such an element answers
     * true, and the framework leaves its outline out. Three do: u8g2gl_button
     * and u8g2gl_progress_bar, which place their content inside a border one
     * pixel wide by default, and u8g2gl_switch, whose track is its frame.
     *
     * @return false by default: the framework draws the outline when the
     *         style's `border` is above 0.
     */
    virtual bool draws_own_outline() const;

    // --- Collection storage (§9.2) ---

    /**
     * @brief Receive one `<data>` block's storage: the buffer the generator
     *        sized for this instance, as a view.
     *
     * A collection widget does not allocate its own rows ([Q-19]). The
     * generator allocates one buffer per instance per `<data>`, capacity × row
     * bytes from the instance's props, and generated init calls this once per
     * block, after the setters and the static children, before any binding;
     * the editor host does the same with storage it allocates per scene. A
     * widget keeps the view and reads and writes its rows through it; with
     * none attached it has no rows, and its access method returns false. The
     * default does nothing: an element with no `<data>` has nothing to keep.
     *
     * @param data_index The `<data>`'s index in its manifest's declaration order.
     * @param rows       The view; the storage it names outlives the object.
     *                   Keep a copy, not the reference.
     */
    virtual void attach_rows(uint8_t data_index, const u8g2gl_rows& rows);

    /**
     * @brief Receive one `<buffer>`'s bytes: the block the framework sized for
     *        this instance from its props (§9.7).
     *
     * A widget that needs working memory at a size its instance declares —
     * a console's `columns × rows` characters — does not allocate it. Its
     * manifest declares a `<buffer>`; the generator emits one static array per
     * instance, the product of the buffer's factors, and generated init calls
     * this once per buffer, after every setter, the static children and the
     * `<data>` storage, before any binding. So the props the size was
     * computed from are final when the block arrives, and a widget may lay
     * itself out over it here. The default does nothing.
     *
     * The editor host may call it again for the same index with a new block,
     * when a property the size depends on changes: a widget must then drop
     * the old block and use only the new one. The old block stays valid until
     * this call returns, so a widget may copy from it.
     *
     * @param buffer_index The `<buffer>`'s index in its manifest's declaration order.
     * @param bytes        The block, aligned to 4. It outlives the object, or
     *                     until the next call for the same index. Never
     *                     nullptr: a buffer of no bytes is never attached.
     * @param size         Its length in bytes, the product of its factors.
     */
    virtual void attach_buffer(uint8_t buffer_index, uint8_t* bytes, size_t size);

    // --- Layout + C++ widgets (design_spec §6.5) ---

    /**
     * @brief Called once, at init, when a layout + C++ widget's `<view>` is
     *        ready: its elements are constructed, its member pointers to them
     *        are set, and every object on the screen is configured and bound.
     *
     * A widget with both a `<view>` and a C++ class derives from the generated
     * `<name>_view`, which holds a typed pointer to each named element of the
     * view. Those pointers are null while the widget's constructor runs, so a
     * constructor must never touch them; they are set before any setter is
     * called, and this hook runs after the whole of init, so it is the first
     * point at which the class may move, resize, hide or change its elements
     * from the designed state. A layout + C++ widget nested in another is
     * ready before the one containing it.
     *
     * Declared here rather than on each generated base so that the editor
     * host, which constructs objects by class name, can call it through any
     * `u8g2gl_obj*`. Adds a vtable slot only; no per-object bytes. The default
     * does nothing: an element with no `<view>` has nothing to prepare.
     */
    virtual void on_view_ready();

    // --- Escape hatch ---

    /**
     * @brief Redraw and push this object alone while the main loop is blocked.
     *
     * Exists only for the case where the application is stuck in a long
     * synchronous operation — a firmware download, a slow HTTP fetch — and the
     * display must still move. It is not the normal animation path ([D-5]);
     * tick() plus the next full frame is.
     *
     * An implementation repaints through `u8g2gl_repaint_object(display, *this)`
     * (u8g2gl_core.h). That call clips to the object's own bounds, clears them
     * (the buffer was not cleared on this path), calls render(), and runs inside
     * the same state guard as u8g2gl_render_object() (§11.3, [D-5]), so the
     * caller's U8G2 state survives. Do not hand-roll the clear: it would skip the
     * clip and the guard. The implementation then pushes the same bounds with
     * u8g2gl_partial_refresh() rather than computing tile coordinates itself.
     *
     * @see u8g2gl_repaint_object
     * @param display The U8G2 instance owned by the application.
     * @param now_ms  Current time in milliseconds.
     */
    virtual void render_animation_update(U8G2& display, uint32_t now_ms);

protected:
    // Members are ordered largest-alignment-first and kept deliberately few:
    // this type is instantiated once per element, so its size is multiplied
    // across every screen. See PD-3 for the measured budget.
    int16_t x_ = 0;
    int16_t y_ = 0;
    int16_t w_ = 0;
    int16_t h_ = 0;
    uint8_t flags_ = 0;
    uint8_t parent_index_ = U8G2GL_NO_PARENT;

    // --- The inverted look (`invert`, §10; focus, §12.2) ---

    /**
     * @brief Whether render() draws this element inverted now.
     *
     * The focus look (§12.2), stated once for every built-in. Never while
     * disabled: the ring skips a disabled element, and one disabled while
     * focused must not keep the highlight. Otherwise inverted when either
     *  - the resolved style sets `invert`: its look, its applied style, or
     *    its `focus_style` while it is focused; or
     *  - the focus ring has focused it and its ring entry has no
     *    `focus_style` (U8G2GL_FLAG_FOCUS_STYLED clear): inversion is the
     *    default focus cue.
     *
     * So a focus style that does not set `invert` (only a `border`, or only a
     * `font`) is the focused look on its own, with no inversion forced on top.
     */
    bool draws_inverted() const { return draws_inverted(get_resolved_style()); }

    /** @brief As above, for a render() that already holds its resolved style. */
    bool draws_inverted(const u8g2gl_style& style) const;

    /**
     * @brief Begin an element's draw in its normal or inverted look.
     *
     * When draws_inverted(), fills the element's box in its draw colour,
     * rounded by its radius, and returns 0, the colour its content then draws
     * in, so the whole box reads light on dark. Otherwise draws nothing and
     * returns the draw colour. The caller passes the result to setDrawColor().
     *
     * @param display The U8G2 instance render() was given.
     * @return The draw colour the element's content uses.
     */
    uint8_t begin_inverted_box(U8G2& display) const { return begin_inverted_box(display, get_resolved_style()); }

    /** @brief As above, for a render() that already holds its resolved style. */
    uint8_t begin_inverted_box(U8G2& display, const u8g2gl_style& style) const;

    // --- Child events (design_spec "Child events for C++ extensions") ---

    /**
     * @brief Offer an event that happened to this element to its ancestors'
     *        on_child_event() hooks, nearest first, until one handles it.
     *
     * Every place an event fires calls this, and only from where a child-event
     * scope is open (u8g2gl_event_scope): a tick, a render, input, a focus
     * change. It finds this element in the scope's tree and walks the tree's
     * parent indices upward, so an element needs no link to its parent. The
     * walk is bounded by the tree's size, so a malformed parent table cannot
     * loop. Allocates nothing.
     *
     * @param event What happened to this element.
     * @return true when the event was offered: a scope is open and this element
     *         is in its tree (whether or not a hook handled it). false when it
     *         could not be, which lets a widget detecting a change of state
     *         keep the change unreported and offer it again from a later tick.
     */
    bool offer_child_event(u8g2gl_trigger_t event);

    // Input dispatch offers a press's events (PRESS, LONG_PRESS,
    // VALUE_CHANGED) on the pressed element's behalf, after the element's own
    // response and its XML events; it is the one caller outside the class.
    friend bool u8g2gl_dispatch(u8g2gl_event_t event);

    // --- Value bindings for subclasses (§8.4, PR-04 WO2) ---

    /**
     * @brief Register a value binding in the shared binding pool.
     *
     * The common implementation behind a widget's own bind_* method (for example
     * u8g2gl_clock::bind_time()). The widget supplies the observer callback,
     * which receives an opaque binding handle; binding_object() and
     * binding_subject() turn that handle back into the widget and the subject.
     * On success @p cb is invoked once immediately, so the widget shows the
     * subject's current value on its first frame rather than after the first
     * change.
     *
     * The handle, not the widget, is what the subject holds: the destructor
     * frees the pool slot, so a subject notifying after the widget is destroyed
     * reaches a free slot instead of freed memory.
     *
     * @param subject Subject to observe, type-erased. Must outlive this object.
     * @param type    Which subject type @p subject actually points to.
     * @param cb      Observer callback; called with the binding handle.
     * @return false if @p subject or @p cb is null, no binding pool is set, or
     *         the pool or the subject's observer capacity is exhausted. Nothing
     *         is consumed then.
     */
    bool add_value_binding(void* subject, u8g2gl_subject_type_t type, u8g2gl_observer_cb cb);

    /**
     * @brief The object a binding handle belongs to.
     * @param binding Handle passed to a value-binding observer callback.
     * @return The bound object, or nullptr if the binding is no longer active.
     */
    static u8g2gl_obj* binding_object(void* binding);

    /**
     * @brief The subject a binding handle observes, type-erased.
     * @param binding Handle passed to a value-binding observer callback.
     * @return The subject, or nullptr if the binding is no longer active.
     */
    static void* binding_subject(void* binding);

    /**
     * @brief The subject this object's own value binding observes, or nullptr
     *        when it has none.
     *
     * For a widget whose input writes its value back (the switch, §12.3): the
     * write goes through the subject's own setter, so every other binding of
     * that subject updates, and this widget with them. A value binding is
     * found by the observer callback the widget registered it with, so a
     * widget with several value bindings can ask for each one.
     *
     * @param cb The callback the widget passed to add_value_binding().
     * @return The subject, type-erased; the caller knows its type from @p cb.
     */
    void* bound_value_subject(u8g2gl_observer_cb cb) const;

    // --- Text binding, for text-drawing widgets (§8.4) ---

    /**
     * @brief The text an active text binding shows now, or nullptr when this
     *        object has no text binding.
     *
     * Read at render time — the promise bind_text() makes — so nothing is
     * stored per object: a string subject's own buffer is returned as it is,
     * and an int subject is formatted into @p buffer, through its format or as
     * a plain decimal when it has none, truncated to fit. A widget draws this in preference
     * to its literal text, which is what makes a binding win over a literal
     * whichever was set first.
     *
     * Costs one scan of the active binding pool (in generated code, the pool
     * ui_init() sets, sized to the document) and, for an int subject, one
     * conversion: snprintf() only when the binding has a format.
     *
     * @param buffer   Scratch for an int subject's formatted value; normally a
     *                 U8G2GL_BOUND_TEXT_BUFFER_SIZE array on the caller's stack.
     * @param capacity Bytes at @p buffer.
     * @return The bound text, valid until the subject next changes or @p buffer
     *         goes out of scope; nullptr when no text binding is active.
     */
    const char* bound_text(char* buffer, size_t capacity) const;

    /**
     * @brief Called when a bound text subject changes, and when the binding is
     *        made.
     *
     * The default marks the frame dirty. A widget that caches anything derived
     * from its text — a label's measured width, which its dots and scroll modes
     * depend on — overrides it to invalidate that cache too, and must still mark
     * dirty.
     */
    virtual void on_text_binding_changed();

    /**
     * @brief Called by the geometry setters after the width or height actually
     *        changed. Never called for a pure move.
     *
     * The default does nothing. A widget that caches a measurement taken
     * against its size (a label's scroll decision) overrides it to discard the
     * cache. Adds a vtable slot only; no per-object bytes.
     */
    virtual void on_size_changed();

    /**
     * @brief Called when the font this element draws with may have changed: a
     *        new look, a style applied, changed or cleared, or focus gained or
     *        lost with a font in its focus style.
     *
     * The default does nothing. A widget that caches a measurement taken in
     * its font (a label's text width) overrides it to discard the cache; the
     * frame is marked dirty either way. Not called when the font is known to
     * be the same, so a style that only inverts disturbs nothing. Adds a
     * vtable slot only; no per-object bytes.
     */
    virtual void on_font_changed();

private:
    // The two styles an element can have of its own, as pointers: a look is
    // shared by every element designed alike, and an applied style by every
    // element it is applied to. Neither is written through.
    const u8g2gl_style* look_ = nullptr;     ///< As designed; nullptr is every default
    const u8g2gl_style* applied_ = nullptr;  ///< Laid over the look, or nullptr

    // u8g2gl_obj::lay_style
    // Both apply_style() calls.
    //   style    — the style to lay over the look
    //   variable — whether the program may change it in place
    void lay_style(const u8g2gl_style& style, bool variable);

    // u8g2gl_obj::restyled
    // The end of every style change: a new font discards measurements, and the
    // frame is dirty.
    //   old_font — the resolved font before the change
    //   unsure   — old_font cannot be trusted, because a style may have been
    //              changed in place, so measure again whatever it says
    void restyled(const uint8_t* old_font, bool unsure);

    // u8g2gl_obj::combine_styles
    // The slow path of get_resolved_style(): look, applied, focus, in order.
    // Reached only through a pointer that apply_style() and set_focused()
    // install, so a firmware that uses neither does not link it.
    static u8g2gl_style combine_styles(const u8g2gl_obj& obj);
    using combine_styles_fn = u8g2gl_style (*)(const u8g2gl_obj&);
    static volatile combine_styles_fn s_combine_styles_;

    /**
     * @brief Register a conditional flag binding in the shared binding pool.
     *
     * Common implementation behind every bind_flag_if_* overload; the public
     * overloads exist to give each comparison a type-safe signature.
     *
     * @param subject   Subject to observe, as an opaque pointer — the pool is
     *                  shared across subject types, so the concrete type is
     *                  carried separately in @p type.
     * @param type      Which subject type @p subject actually points to; used to
     *                  cast back when the binding is evaluated.
     * @param op        Comparison to apply against @p ref_value.
     * @param ref_value Value compared against the subject's current value.
     * @param flag      Flag set when the comparison holds, cleared when it does not.
     * @return false if no binding pool is set, or the pool or the subject's
     *         observer capacity is exhausted, in which case no binding is
     *         registered.
     */
    bool add_flag_binding(void* subject, u8g2gl_subject_type_t type, u8g2gl_binding_op_t op, int32_t ref_value, uint8_t flag);

    // Observer callback behind every bind_text() overload: calls the bound
    // object's on_text_binding_changed().
    static void on_text_bound(void* binding);

    // How an int text binding turns its value into text at render time. The
    // binding's own format is passed in; nullptr when it has none.
    using text_format_fn = void (*)(char* buffer, size_t capacity, const char* fmt, int32_t value);
    // The private binding slot stores one, so it needs the type's name.
    friend struct u8g2gl_binding_desc;

    // The two formatters. bind_text() names one of them here in the header, so a
    // firmware that never gives a format never refers to format_printf(), and
    // the linker drops it and snprintf() with it.
    static void format_plain(char* buffer, size_t capacity, const char* fmt, int32_t value);
    static void format_printf(char* buffer, size_t capacity, const char* fmt, int32_t value);

    // Behind both int overloads of bind_text(); see the public declarations.
    bool bind_int_text(u8g2gl_subject_int_base* subject, const char* fmt, text_format_fn format);

    // Unregister a binding slot's observer from its subject.
    static void remove_binding_observer(void* binding);

    // Observer callbacks behind bind_x/y/width/height(); each forwards the
    // subject's value to the matching per-axis setter, x and y after adding the
    // binding's container origin.
    static void on_x_bound(void* binding);
    static void on_y_bound(void* binding);
    static void on_width_bound(void* binding);
    static void on_height_bound(void* binding);

    /**
     * @brief Move every descendant of this object by the move it just made,
     *        and the origins their position bindings add (§7.2).
     *
     * Called by set_coords(), set_x() and set_y() after a change of x or y.
     * Finds the descendants in the open u8g2gl_event_scope's tree, otherwise
     * the active screen's; does nothing for an object on neither. Each sum is
     * clamped into int16_t. Allocates nothing; a non-virtual member, so it
     * costs no per-object bytes.
     *
     * @param dx Horizontal move.
     * @param dy Vertical move.
     */
    void carry_descendants(int32_t dx, int32_t dy);

    // A carried descendant's bind_x / bind_y origins, moved with its container.
    static void shift_position_origins(const u8g2gl_obj* obj, int32_t dx, int32_t dy);
};

#endif // U8G2GL_OBJ_H
