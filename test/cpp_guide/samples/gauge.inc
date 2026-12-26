// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
void show_tank(int percent) {
    ui_gauge_tank.set_level(percent);
    u8g2gl_screen_load(&ui_screen_gauge);
}
