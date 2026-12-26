// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
void run_job_in_one_go() {
    for (int part = 1; part <= 10; ++part) {
        delay(200);  // one tenth of the job
        ui_set_progress(part * 10);
        ui_handler(display);
    }
}
