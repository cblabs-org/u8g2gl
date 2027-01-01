# Sliders: the sketch

<!-- board: display -->
```cpp
#define DISPLAY_CS    5
#define DISPLAY_DC    16
#define DISPLAY_RESET 17

U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, DISPLAY_RESET);
```

<!-- board: above-setup -->
```cpp
// The Screen slider moved: make the display itself brighter or dimmer.
void on_brightness(u8g2gl_obj&, u8g2gl_trigger_t) {
    display.setContrast(static_cast<uint8_t>(ui_main_brightness.get_value()));
}
```

<!-- board: end-of-setup -->
```cpp
    display.setContrast(static_cast<uint8_t>(ui_main_brightness.get_value()));
    begin_inputs();
```

<!-- board: loop -->
```cpp
// ui_handler() draws the whole screen if anything changed, and returns the ms it can wait.
void loop() {
    read_inputs();
    ui_handler(display);
}
```
