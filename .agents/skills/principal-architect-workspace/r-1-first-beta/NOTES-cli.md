# cli 0.47.24-beta.1

The first release of `u8g2gl`: a visual designer for monochrome displays, and
the generator that turns your screens into readable, heap-free C++ for U8g2.

**This is a beta.** It is ready to try, and things may still change before 1.0.

```bash
npx u8g2gl@beta init my-display
npx u8g2gl@beta design my-display
```

Needs Node 22.12 or newer. Widgets written in C++ also need a one-time compiler
download to show in the designer; it asks first and says how large it is.

Built beside runtime 0.29.10, which generated code requires, and tested against
U8G2 2.36.18.

[Tutorial 1](https://github.com/cblabs-org/u8g2gl/blob/main/docs/tutorials/01-first-screen.md) ·
[ChangeLog](https://github.com/cblabs-org/u8g2gl/blob/main/ChangeLog) ·
[Report a problem](https://github.com/cblabs-org/u8g2gl/issues)
