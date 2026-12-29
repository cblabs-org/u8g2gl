// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
void make_room_for_icon() {
    ui_main_status.set_x(20);   // 20 pixels in from the left of the screen
    ui_main_status.set_width(108);  // and narrower, so it still ends at the right edge
}

void take_whole_width() {
    ui_main_status.set_coords(0, 0, 128, 14);  // x, y, width, height
}
