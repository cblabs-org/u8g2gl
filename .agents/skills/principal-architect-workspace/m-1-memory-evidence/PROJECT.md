# M-1: Memory evidence — measured RAM and flash, before the beta

**Status: APPROVED by the owner 2026-12-18 ("Approve all three": D-1, A-1 and M-1 as planned, every decision as recommended).**

**Plan:** [PLAN-M-1.md](PLAN-M-1.md).
**Base:** U8G2GL `origin/main` @ `10d604bd`.
**Source:** a review of an external analysis of the U8G2 community (memory and Arduino are its first concerns); the owner: "Approved Add a memory-measurement project (M-1) alongside A-1".

## Approved scope

- **Q1a:** measure on ESP32 (classic), ESP32-C3 and RP2040. The owner approved downloading the PlatformIO RP2040 platform and Arduino-Pico core, locally and in CI.
- **Q2a:** `generate` reports figures from a committed, measured, per-target table; WO3 proposes the design_spec §13.7 amendment for the owner's approval before changing it.
- **Q3a:** if U8G2 2.37.1 builds and the suites pass, the pin moves to 2.37.1 (a runtime patch bump).
- **WO1** reference builds; **WO2** linker-map attribution; **WO3** measured figures in `generate`; **WO4** CI size check; **WO5** U8G2 2.37.1 and one AVR build; **WO6** the Memory page and README table.

## Status log

| Date | Event |
|---|---|
| 2026-12-18 | Plan drafted; size probes (32-bit ARM: element 40 B, label 68 B, observer 8 B). |
| 2026-12-18 | **Approved.** Owner, verbatim: "Approve all three". WO1 issued. |
| 2026-12-18 | WO1 delivered (`28b8e3f1`): ESP32 and RP2040 built and measured; PA rebuilt two ESP32 envs, figures identical. ESP32-C3 blocked: needs `toolchain-riscv32-esp` 14.4.0 (8.4.0 installed). |
| 2026-12-18 | **Approved:** the ESP32-C3 toolchain download. Owner, verbatim: "Yes, download it". |
| 2026-12-18 | WO1 ESP32-C3 builds (`ded9f8f4`); PA rebuilt `esp32c3_smoke`, figures identical. **Disclosed:** the platform also installed `tool-riscv32-esp-elf-gdb` 17.1.0 (the RISC-V debugger, installed by pioarduino for any RISC-V board), beyond the toolchain the owner approved; unused by the builds. Reported to the owner. |
| 2026-12-18 | **WO1 merged** (#111, head `f81abe2d`, merge `3a9d5043`). **WO2 verified by the PA:** 26 attribution tests pass; `--check` passes against the worker's rebuilt 18 envs; per-board lines sum to the measured deltas; findings spot-checked in source and the RP2040 ELF (`bound_text()`'s `snprintf`, the RFrame/RBox callers, `_svfprintf_r`). |
