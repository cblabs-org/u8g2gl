// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
void record_temperature(int celsius) {
    ui_set_temperature(celsius);  // the number on the main screen
    ui_add_history(celsius);      // and one more point on the graph
}

void record_sensor_fault() {
    ui_add_history(U8G2GL_NO_READING);  // a gap in the line
}

void show_history() {
    for (int minute = 0; minute < 60; ++minute) {
        record_temperature(20 + minute);
    }
    u8g2gl_screen_load(&ui_screen_history);
}
