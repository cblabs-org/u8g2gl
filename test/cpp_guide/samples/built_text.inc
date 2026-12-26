// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
static char status_text[24];  // static: the label reads it every time it draws

void show_minutes(int minutes) {
    snprintf(status_text, sizeof(status_text), "%d min left", minutes);
    ui_main_status.set_text(status_text);
    ui_main_status.refresh_text();  // the same buffer, with new words in it
}
