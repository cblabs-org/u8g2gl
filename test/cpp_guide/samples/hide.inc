// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
void set_locked(bool locked) {
    ui_main_bar.set_hidden(locked);        // not drawn at all
    ui_main_details.set_disabled(locked);  // drawn, but it can't be selected
}
