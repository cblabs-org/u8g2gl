// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
int volume = 5;

void on_volume(u8g2gl_obj&, u8g2gl_trigger_t) {
    volume = ui_sound_volume.get_level();
}
