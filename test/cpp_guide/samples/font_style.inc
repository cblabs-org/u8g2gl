// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
static constexpr u8g2gl_style kBold = u8g2gl_style().with_font(u8g2_font_6x13B_tr);

void embolden_status() {
    ui_main_status.apply_style(kBold);
}
