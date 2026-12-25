// From docs/reference/customising-with-cpp.md. Change it there, then run: node scripts/extract-cpp-guide.mjs
static int job_step = -1;  // -1: no job is running

void start_job() {
    job_step = 0;
    ui_main_status.set_text("Working");
}

void run_job() {
    if (job_step < 0) {
        return;
    }
    delay(200);  // one tenth of the job: put your own work here
    ++job_step;
    ui_set_progress(job_step * 10);
    if (job_step == 10) {
        job_step = -1;
        ui_main_status.set_text("Done");
    }
}
