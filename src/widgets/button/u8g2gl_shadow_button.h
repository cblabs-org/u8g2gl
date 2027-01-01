/*
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 *
 * https://github.com/cblabs-org/u8g2gl
 *
 * SPDX-License-Identifier: MIT
 *
 * File: src/widgets/button/u8g2gl_shadow_button.h
 *
 * Purpose: The button that casts a shadow: u8g2gl_button, plus a solid edge
 *          along its right and bottom sides. A class of its own so that only a
 *          design with a shadow links its drawing and carries its thickness.
 *
 *          The element is still `<u8g2gl_button>`: the button's manifest names
 *          this class for one that writes `shadow`, and the generator
 *          constructs it. Hand-written code that wants a shadow declares one.
 *
 * Description: Declaration of u8g2gl_shadow_button: the shadow's thickness and
 *              the render override that makes room for it and draws it.
 *
 * Exported Classes:
 * - u8g2gl_shadow_button: A button with a shadow, inheriting from u8g2gl_button.
 *
 *     Appearance:
 *     - set_shadow(): Set the shadow's thickness in pixels
 *     - get_shadow(): Query it
 *
 *     Lifecycle (overrides):
 *     - render(): Draw the shadow, then the button in the space it leaves [u8g2gl_obj]
 */
#ifndef U8G2GL_SHADOW_BUTTON_H
#define U8G2GL_SHADOW_BUTTON_H

#include <cstdint>
#include "widgets/button/u8g2gl_button.h"

// Forward declaration of U8G2 display class
class U8G2;

/**
 * @brief A u8g2gl_button with a shadow below and to the right of it.
 *
 * Starts with none, and then draws exactly as a u8g2gl_button does.
 */
class u8g2gl_shadow_button : public u8g2gl_button {
public:
    /** @brief Default constructor; no shadow until set_shadow(). */
    u8g2gl_shadow_button();

    /**
     * @brief Set the shadow's thickness.
     *
     * The shadow lies inside the button's own box, so the button itself is
     * drawn smaller: by the thickness, and by one more pixel for the gap that
     * separates the two. It is drawn in the button's colour, and its corners
     * follow the style's radius. A shadow that would leave no room for the
     * button is not drawn, and the button fills its box.
     *
     * @param pixels Thickness in pixels; 0 draws none.
     */
    void set_shadow(uint8_t pixels);

    /**
     * @brief Query the shadow's thickness.
     * @return Thickness in pixels, as set.
     */
    uint8_t get_shadow() const;

    /**
     * @brief Draw the shadow, then the button in the space it leaves.
     * @param display U8G2 display context to draw into.
     */
    void render(U8G2& display) override;

private:
    uint8_t shadow_ = 0;  ///< Shadow thickness in pixels; 0 for none
};

#endif // U8G2GL_SHADOW_BUTTON_H
