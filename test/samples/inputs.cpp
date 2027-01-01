// The controls: a rotary encoder, two buttons, or both. Each is wired between its
// pin and GND. Leave out what you don't have: a pin with nothing on it does nothing.
#define ENCODER_A       32
#define ENCODER_B       33
#define PRESS_PIN       25  // the encoder's own push, or a third button
#define BUTTON_PREVIOUS 26
#define BUTTON_NEXT     27
#define STEPS_PER_CLICK 4  // some encoders make 2

#ifndef IRAM_ATTR  // ESP32 needs it on an interrupt's code; other boards don't have it
#define IRAM_ATTR
#endif

static volatile int32_t encoder_steps = 0;
static volatile uint8_t encoder_place = 2;

// Counts the encoder's steps as they happen, even while the screen is being drawn.
// A bounce goes there and back, so it cancels itself.
static void IRAM_ATTR on_encoder_change() {
    const uint8_t a = digitalRead(ENCODER_A) == HIGH ? 1 : 0;
    const uint8_t b = digitalRead(ENCODER_B) == HIGH ? 1 : 0;
    const uint8_t place = static_cast<uint8_t>((a << 1) | (a ^ b));
    const uint8_t moved = (encoder_place - place) & 3;
    if (moved == 1) {
        encoder_steps = encoder_steps + 1;
    } else if (moved == 3) {
        encoder_steps = encoder_steps - 1;
    }
    encoder_place = place;
}

struct push_button {
    uint8_t pin;
    u8g2gl_event_t event;
    bool down;
    uint32_t changed_ms;
};

static push_button buttons[] = {
    {BUTTON_PREVIOUS, U8G2GL_EVENT_BUTTON_PREV, false, 0},
    {BUTTON_NEXT, U8G2GL_EVENT_BUTTON_NEXT, false, 0},
    {PRESS_PIN, U8G2GL_EVENT_BUTTON_PRESS, false, 0},
};

static void begin_inputs() {
    pinMode(ENCODER_A, INPUT_PULLUP);
    pinMode(ENCODER_B, INPUT_PULLUP);
    for (const push_button& button : buttons) {
        pinMode(button.pin, INPUT_PULLUP);
    }
    on_encoder_change();
    encoder_steps = 0;
    attachInterrupt(digitalPinToInterrupt(ENCODER_A), on_encoder_change, CHANGE);
    attachInterrupt(digitalPinToInterrupt(ENCODER_B), on_encoder_change, CHANGE);
}

// Sends one event for each click turned and each press. A change within 30 ms of a
// button's last is contact bounce.
static void read_inputs() {
    static int32_t used_steps = 0;
    while (encoder_steps - used_steps >= STEPS_PER_CLICK) {
        used_steps += STEPS_PER_CLICK;
        ui_dispatch(U8G2GL_EVENT_ENCODER_CW);
    }
    while (used_steps - encoder_steps >= STEPS_PER_CLICK) {
        used_steps -= STEPS_PER_CLICK;
        ui_dispatch(U8G2GL_EVENT_ENCODER_CCW);
    }
    const uint32_t now = millis();
    for (push_button& button : buttons) {
        const bool down = digitalRead(button.pin) == LOW;
        if (down == button.down || now - button.changed_ms < 30) {
            continue;
        }
        button.down = down;
        button.changed_ms = now;
        if (down) {
            ui_dispatch(button.event);
        }
    }
}
