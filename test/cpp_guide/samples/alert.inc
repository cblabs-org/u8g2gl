// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
void set_boiler_temperature(int celsius) {
    ui_set_temperature(celsius);  // the bound label shows the number
    if (celsius >= 75) {
        ui_main_reading.apply_style(ui_style_alert);
    } else {
        ui_main_reading.clear_style();  // back to how it was designed
    }
}
