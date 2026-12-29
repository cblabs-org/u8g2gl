// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
static u8g2gl_style reading_style;  // static: the label keeps using it

void mark_reading(bool too_hot, bool from_sensor) {
    reading_style.set_invert(too_hot);
    reading_style.set_border(from_sensor ? 1 : 0);
    // Centred, the number stands clear of the border's left side.
    reading_style.set_align(from_sensor ? U8G2GL_ALIGN_CENTER : U8G2GL_ALIGN_LEFT);
    ui_main_reading.apply_style(reading_style);  // apply it again after every change
}
