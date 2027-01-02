// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
static bool reading = false;

void start_reading(u8g2gl_screen&) {
    ui_set_progress(0);  // in the first picture of the screen
    reading = true;      // loop() does the work
}

void stop_reading(u8g2gl_screen&) {
    reading = false;
}
