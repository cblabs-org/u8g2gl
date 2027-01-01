# Charts: the sketch

<!-- board: display -->
```cpp
#define DISPLAY_CS    5
#define DISPLAY_DC    16
#define DISPLAY_RESET 17

U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, DISPLAY_RESET);
```

<!-- board: above-setup -->
```cpp
// The readings are made up. Put your own sensors' in their place.

#define BANDS 16

// One reading of a heart, 0 to 255. A beat is 50 of them.
static int32_t heart_reading() {
    static uint8_t place = 0;
    place = static_cast<uint8_t>((place + 1) % 50);
    switch (place) {
        case 8:  return 110;
        case 9:  return 120;
        case 15: return 60;
        case 16: return 250;
        case 17: return 20;
        case 24: return 115;
        case 25: return 130;
        case 26: return 115;
        default: return 90 + random(5);
    }
}

// A temperature that rises and falls, in tenths of a degree.
static int32_t outside_reading() {
    static float angle = 0.0f;
    angle += 0.065f;
    return 120 + static_cast<int32_t>(75.0f * sinf(angle)) + random(6);
}

// Sixteen bands that jump and die away, all set at once.
static void play_music() {
    static uint8_t levels[BANDS] = {};
    for (uint8_t i = 0; i < BANDS; ++i) {
        levels[i] = static_cast<uint8_t>(random(12) == 0 ? random(120, 256) : levels[i] * 9 / 10);
    }
    ui_set_bands(levels, BANDS);
}

// Whether `every` ms have passed since `last`, which then moves on.
static bool is_due(uint32_t& last, uint32_t every) {
    if (millis() - last < every) return false;
    last += every;
    return true;
}
```

<!-- board: loop -->
```cpp
// ui_handler() draws the whole screen if anything changed, and returns the ms it can wait.
void loop() {
    static uint32_t heart_ms = 0;
    static uint32_t outside_ms = 0;
    static uint32_t music_ms = 0;
    while (is_due(heart_ms, 20)) ui_add_heart(heart_reading());
    if (is_due(outside_ms, 200)) ui_add_outside(outside_reading());
    if (is_due(music_ms, 50)) play_music();
    ui_handler(display);
}
```
