# Gauges: the sketch

<!-- board: display -->
```cpp
#define DISPLAY_CS    5
#define DISPLAY_DC    16
#define DISPLAY_RESET 17

U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, DISPLAY_RESET);
```

<!-- board: above-setup -->
```cpp
// Stands in for your sensors: a number that climbs from lowest to highest and
// falls back again, once in every so many seconds.
static int32_t sweep(int32_t lowest, int32_t highest, uint32_t seconds) {
    const uint32_t half = seconds * 500;
    uint32_t at = millis() % (2 * half);
    if (at > half) {
        at = 2 * half - at;
    }
    return lowest + static_cast<int32_t>((highest - lowest) * static_cast<int64_t>(at) / half);
}
```

<!-- board: loop -->
```cpp
// The gauges and the bar take each number as it is: their ranges are in the design.
void loop() {
    ui_set_speed(sweep(0, 160, 12));
    ui_set_outside(sweep(-20, 50, 20));
    ui_set_fuel(sweep(0, 100, 30));
    ui_set_distance(sweep(0, 5000, 16));
    ui_handler(display);
}
```
