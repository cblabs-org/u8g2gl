/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/icon_menu/u8g2gl_icon_menu.h
 *
 * Purpose: A row of icons to move through, the current one always in the middle
 *          with its caption under it. It chooses as the list does (§12.5), and
 *          draws icons where the list draws rows.
 *
 * Description: The u8g2gl_icon_menu class. What draws an image, a font's icon
 *              or the dots is named only by the setter that asks for it, so a
 *              program links only what its menus use.
 *
 * Exported Types:
 * - u8g2gl_images: Images of one size, in flash
 *
 * Exported Constants:
 * - u8g2gl_images_of: The images of a menu, as one constant
 *     - bits: Each image's bytes
 *     - value: What set_images() takes
 *
 * Exported Classes:
 * - u8g2gl_icon_menu: The element
 *
 *     Icons, one for each option:
 *     - set_images():                       From images
 *     - set_glyphs(), set_icon_font():      From characters of a font
 *     - set_icon_gap(), get_icon_gap():     The space between two
 *
 *     Look:
 *     - set_dots(), get_dots(): Whether dots show how many there are, when not all fit
 *     - set_animate_duration_ms(), get_animate_duration_ms(): How long a move slides
 *
 *     Lifecycle (overrides):
 *     - tick(): Advance a slide [u8g2gl_obj]
 *     - render() [u8g2gl_obj]
 */
#ifndef U8G2GL_ICON_MENU_H
#define U8G2GL_ICON_MENU_H

#include <cstdint>
#include "widgets/choice/u8g2gl_choice.h"

// Forward declaration of U8G2 display class
class U8G2;

/** Images of one size, in flash. u8g2gl_images_of makes one. */
struct u8g2gl_images {
    const uint8_t* const* bits;  ///< Each image's XBM bytes
    uint16_t count;              ///< How many
    uint16_t width;              ///< Of every one, in pixels
    uint16_t height;             ///< Of every one, in pixels
};

/**
 * @brief Images of one size as a constant, `::value`.
 *
 * Kept in flash, and the same images in two menus are one constant.
 *
 * @code
 * menu.set_images(u8g2gl_images_of<16, 16, ui_image_clock, ui_image_sound>::value);
 * @endcode
 *
 * @tparam WIDTH  The width of every image, in pixels.
 * @tparam HEIGHT The height of every image, in pixels.
 * @tparam BITS   Their XBM bytes, in the order of the options. Each has to be a
 *                global, and not a static one.
 */
template <uint16_t WIDTH, uint16_t HEIGHT, const uint8_t*... BITS>
struct u8g2gl_images_of {
    static_assert(sizeof...(BITS) > 0, "Name at least one image.");
    static constexpr const uint8_t* bits[] = {BITS...};  ///< Each image's bytes
    static constexpr u8g2gl_images value = {bits, sizeof...(BITS), WIDTH, HEIGHT};  ///< What set_images() takes
};

template <uint16_t WIDTH, uint16_t HEIGHT, const uint8_t*... BITS>
constexpr const uint8_t* u8g2gl_images_of<WIDTH, HEIGHT, BITS...>::bits[];

template <uint16_t WIDTH, uint16_t HEIGHT, const uint8_t*... BITS>
constexpr u8g2gl_images u8g2gl_images_of<WIDTH, HEIGHT, BITS...>::value;

/**
 * @brief A menu of icons, moved through with next and previous.
 *
 * The current icon has a frame, or a filled box while it is being chosen.
 * Starts with no options and no icons, 8 pixels between icons, no dots, and no
 * slide: a move shows at once.
 */
class u8g2gl_icon_menu : public u8g2gl_choice {
public:
    /** @brief A menu with no icons yet. */
    u8g2gl_icon_menu();

    // --- Icons ---

    /**
     * @brief Draw the icons from images, one for each option. Stores a pointer.
     * @param images u8g2gl_images_of<…>::value, or another that outlives this menu.
     */
    void set_images(const u8g2gl_images& images);

    /** @brief Refused: temporary images would be gone before they were drawn. */
    void set_images(const u8g2gl_images&& images) = delete;

    /**
     * @brief Draw the icons from characters of set_icon_font()'s font, one for
     *        each option. Stores the pointer; copies nothing.
     * @param glyphs UTF-8 characters, which must outlive their use, or nullptr
     *               for none.
     */
    void set_glyphs(const char* glyphs);

    /**
     * @brief Set the font set_glyphs()' characters are in.
     * @param font U8G2 font data, or nullptr for none.
     */
    void set_icon_font(const uint8_t* font);

    /**
     * @brief Set the space between two icons.
     * @param pixels At least 2, for the current icon's frame.
     */
    void set_icon_gap(uint8_t pixels);

    /** @brief The space between two icons, in pixels. */
    uint8_t get_icon_gap() const { return icon_gap_; }

    // --- Look ---

    /**
     * @brief Set whether a row of dots along the bottom shows how many icons
     *        there are and which is the current one. It takes 5 pixels. They are
     *        drawn only when the menu is too narrow to show every icon wherever
     *        it is turned to.
     * @param on true for dots when they are needed, false for none at all.
     */
    void set_dots(bool on);

    /** @brief Whether dots are drawn when they are needed. */
    bool get_dots() const { return draw_dots_ != nullptr; }

    /**
     * @brief Set how long the icons take to slide when the current one changes.
     *
     * The display is drawn and sent for every step, about 60 times a second if
     * it can, and the sketch waits for each.
     *
     * @param ms Milliseconds, or 0 to jump.
     */
    void set_animate_duration_ms(uint16_t ms);

    /** @brief How long a slide takes, in milliseconds; 0 when they jump. */
    uint16_t get_animate_duration_ms() const { return duration_ms_; }

    // --- Lifecycle ---

    /**
     * @brief Start a slide when the current icon has changed, and advance it.
     * @param now_ms Current timestamp in milliseconds.
     * @return The time of a frame while the icons slide, otherwise U8G2GL_IDLE.
     */
    uint32_t tick(uint32_t now_ms) override;

    /**
     * @brief Draw the icons, the current one's mark and caption, and the dots.
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    /** What draws an icon: into `cell`, or for an index below 0, only sets the cell's size. */
    typedef void (*draw_icon_t)(U8G2& display, const u8g2gl_icon_menu& menu, int32_t index, u8g2gl_rect& cell);
    /** u8g2gl_draw_page_dots(). */
    typedef void (*draw_dots_t)(U8G2& display, const u8g2gl_rect& box, uint16_t count, int32_t value);

    // u8g2gl_icon_menu::draw_image
    // A draw_icon_t for icons from images.
    static void draw_image(U8G2& display, const u8g2gl_icon_menu& menu, int32_t index, u8g2gl_rect& cell);

    // u8g2gl_icon_menu::draw_glyph
    // A draw_icon_t for icons from a font.
    static void draw_glyph(U8G2& display, const u8g2gl_icon_menu& menu, int32_t index, u8g2gl_rect& cell);

    uint8_t icon_gap_ = 8;                ///< Pixels between two icons; first, in the base's padding
    const void* icons_ = nullptr;         ///< The images or the characters, as draw_icon_ reads them; not owned
    const uint8_t* icon_font_ = nullptr;  ///< The font of the characters; not owned
    draw_icon_t draw_icon_ = nullptr;     ///< Which of the two, or nullptr for no icons
    draw_dots_t draw_dots_ = nullptr;     ///< nullptr for no dots
    int32_t at_ = -1;                     ///< The icon the row rests at or slides to; -1 before the first tick
    int16_t from_ = 0;                    ///< How far off the slide began, in 256ths of an icon; 0 at rest
    int16_t offset_ = 0;                  ///< How far off the row is now
    uint16_t started_ms_ = 0;             ///< When the slide began, the low half of the clock
    uint16_t duration_ms_ = 0;            ///< How long a slide takes
};

#endif  // U8G2GL_ICON_MENU_H
