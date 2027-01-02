# Imported pictures: the sketch

<!-- board: display -->
```cpp
#define DISPLAY_CS    5
#define DISPLAY_DC    16
#define DISPLAY_RESET 17

U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, DISPLAY_RESET);
```

<!-- board: loop -->
```cpp
// The two screens take turns, 8 seconds each.
void loop() {
    static uint32_t s_changed = 0;
    static bool s_methods = false;

    if (millis() - s_changed >= 8000) {
        s_changed = millis();
        s_methods = !s_methods;
        u8g2gl_set_active_screen(s_methods ? &ui_screen_methods : &ui_screen_main);
    }
    ui_handler(display);
}
```
