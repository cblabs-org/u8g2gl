// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
static constexpr u8g2gl_style kFramed = u8g2gl_style()
    .with_align(U8G2GL_ALIGN_CENTER)
    .with_border(true);

void frame_status() {
    ui_main_status.apply_style(kFramed);
}
