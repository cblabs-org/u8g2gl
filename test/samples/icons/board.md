# Icon menu: the sketch

<!-- board: display -->
```cpp
#define DISPLAY_CS    5
#define DISPLAY_DC    16
#define DISPLAY_RESET 17

U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, DISPLAY_RESET);
```

<!-- board: above-setup -->
```cpp
#define PAGES 3
#define PAGE_MS 3000
#define CONNECTING_MS 1500

// An icon was chosen: open its screen.
void on_menu(u8g2gl_obj&, u8g2gl_trigger_t) {
    u8g2gl_screen* const screens[] = {&ui_screen_light, &ui_screen_heating, &ui_screen_timer, &ui_screen_status};
    u8g2gl_screen_load(screens[ui_main_menu.get_value()]);
}

// Made-up readings. Put your own in their place: with Wi-Fi, WiFi.RSSI().
static void show_readings() {
    ui_set_wifi_strength(-60 - random(8));
    ui_set_battery_percent(72);
    ui_set_indoor("21.5°C");
}

// Shows the status screen's next page every three seconds.
// For its first moments the Wi-Fi page looks for a network, which is made up too: a
// spinner turns until ui_set_connecting(false).
static void turn_pages() {
    static uint32_t turned_ms = 0;
    static uint8_t page = 0;
    ui_set_connecting(page == 0 && millis() - turned_ms < CONNECTING_MS);
    if (millis() - turned_ms < PAGE_MS) {
        return;
    }
    turned_ms = millis();
    page = static_cast<uint8_t>((page + 1) % PAGES);
    ui_set_page(page);
    show_readings();
}
```

<!-- board: end-of-setup -->
```cpp
    begin_inputs();
    show_readings();
```

<!-- board: loop -->
```cpp
// ui_handler() draws the whole screen if anything changed, and returns the ms it can wait.
void loop() {
    read_inputs();
    turn_pages();
    ui_handler(display);
}
```
