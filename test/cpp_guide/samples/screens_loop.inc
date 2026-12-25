// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
void loop() {
    static uint32_t changed_ms = 0;
    if (millis() - changed_ms >= 3000) {  // every three seconds
        changed_ms = millis();
        if (!u8g2gl_screen_back()) {               // go back, if there is a way back
            u8g2gl_screen_load(&ui_screen_details);  // otherwise, go on
        }
    }
    ui_handler(display);
}
