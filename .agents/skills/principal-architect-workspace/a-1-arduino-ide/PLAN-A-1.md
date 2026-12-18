## Addendum (2026-12-18): Arduino users

Owner: "can we make the tutorials work for arduino users too - since much of his
userbase seems to be arduino based?"

**Where Arduino stands today (checked in the source):**
- The designer and CLI are the same for everyone (Node, `npx u8g2gl`). The
  design half of every tutorial already works for an Arduino user.
- The firmware half does not. design_spec §16 and Q-18 deferred an Arduino IDE
  library "until the first Arduino IDE user": there is no `library.properties`,
  and Arduino's library format compiles only `src/` while the public headers are
  in `include/u8g2gl/`.
- A second, harder gap: the generated capacities (`u8g2gl_generated_config.h`)
  must reach the runtime library's own compilation. PlatformIO and CMake do that
  with a `-D` build flag; the Arduino IDE has no per-sketch build flags, and it
  compiles libraries without the sketch folder on the include path.
- Hardware: Arduino-core boards in D-1's range (ESP32 family, RP2040, STM32) are
  fine. Classic 8-bit AVR (Uno, Nano, Mega) is out of scope by design (2 KB RAM);
  the docs must say so up front.

**Proposal: a product project A-1 (Arduino IDE support), run before D-1's
tutorial work orders**, so the tutorials can be written for both from the start:

| WO | What |
|---|---|
| A1 | Settle how capacities reach the library without build flags (e.g. the generator writes storage the sketch owns, or a sketch-side config header the library finds by a documented rule). A design decision for the owner, with options, before code. |
| A2 | A flattened Arduino release artefact (`library.properties`, everything under `src/`), built by a script from the working layout (Q-18's recommendation), installable with Sketch > Include Library > Add .ZIP Library. Library Manager listing stays out of scope (03-versioning). |
| A3 | `u8g2gl init --arduino` / a target option that lays out `generated/` inside the sketch folder the way the IDE expects, plus a starter `.ino`. |
| A4 | CI: compile a scenario's generated project with `arduino-cli` for an ESP32 board, so the Arduino path is tested like everything else. (Needs your OK to download arduino-cli and the ESP32 core in CI.) |

**What changes in D-1:**
- Every tutorial's last section, "Run it on your board", has two tracks:
  Arduino IDE and PlatformIO. The designer steps are shared.
- The quickstart and README lead with whichever the owner prefers (Q5).
- The reference gets an "Using U8G2GL from the Arduino IDE" page.
- WO1–WO3 (reference, capture harness) don't depend on A-1 and can start now.
