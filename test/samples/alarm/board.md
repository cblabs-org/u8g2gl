# Alarm clock: the sketch

<!-- board: display -->
```cpp
#define DISPLAY_CS    5
#define DISPLAY_DC    16
#define DISPLAY_RESET 17

U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, DISPLAY_RESET);
```

<!-- board: above-setup -->
```cpp
// Save was pressed. A real clock would keep the time here, in flash or a clock chip.
void on_save(u8g2gl_obj&, u8g2gl_trigger_t) {
    Serial.print("Alarm at ");
    Serial.print(ui_main_hour.get_value());
    Serial.print(ui_main_minute.get_value() < 10 ? ":0" : ":");
    Serial.println(ui_main_minute.get_value());
}

// Says what a turn does now: it moves between the controls, until a press on a
// number starts changing that instead.
static void show_hint() {
    const u8g2gl_obj* focused = u8g2gl_get_focused();
    ui_set_hint(focused != nullptr && focused->is_adjusting() ? "Turn to change" : "Turn to move");
}
```

<!-- board: end-of-setup -->
```cpp
    Serial.begin(115200);
    begin_inputs();
```

<!-- board: loop -->
```cpp
// ui_handler() draws the whole screen if anything changed, and returns the ms it can wait.
void loop() {
    read_inputs();
    show_hint();
    ui_handler(display);
}
```
