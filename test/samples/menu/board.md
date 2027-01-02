# Menu and lists: the sketch

<!-- board: display -->
```cpp
#define DISPLAY_CS    5
#define DISPLAY_DC    16
#define DISPLAY_RESET 17

U8G2_SSD1322_NHD_256X64_F_4W_HW_SPI display(U8G2GL_TARGET_ROTATION, DISPLAY_CS, DISPLAY_DC, DISPLAY_RESET);
```

<!-- board: above-setup -->
```cpp
// Made-up networks. With Wi-Fi, list what WiFi.scanNetworks() found instead.
static const char* const NETWORKS[] = {"Home", "Guest", "Workshop", "Next door", "Cafe upstairs", "Printer", "Garage"};

// The networks screen is opening: fill its list, so it is right in the first picture.
// WiFi.scanNetworks() takes seconds: start it here with (true), and fill the list
// from loop() when it finishes.
void list_networks(u8g2gl_screen&) {
    ui_networks_found_items.begin();
    for (const char* network : NETWORKS) {
        ui_networks_found_items.add_row(network);
    }
    ui_networks_found_items.commit();
}

// A row of the menu was chosen: open its screen.
void on_menu(u8g2gl_obj&, u8g2gl_trigger_t) {
    u8g2gl_screen* const screens[] = {&ui_screen_fan, &ui_screen_networks, &ui_screen_about};
    u8g2gl_screen_load(screens[ui_main_menu.get_value()]);
}

// A network was chosen: show its name on the menu. The screen goes back by itself.
void on_join(u8g2gl_obj&, u8g2gl_trigger_t) {
    ui_set_network(NETWORKS[ui_networks_found.get_value()]);
}
```

<!-- board: end-of-setup -->
```cpp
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
