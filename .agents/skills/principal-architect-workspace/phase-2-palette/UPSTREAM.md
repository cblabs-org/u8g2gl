# Messages for U8g2

**Status: submitted by the owner on 2026-12-30.** The owner edited the wording first, so
**the text on U8g2 is the current one**, not the copy below:

1. XOR on curves: https://github.com/olikraus/u8g2/pull/2838
2. Vertical mirroring: https://github.com/olikraus/u8g2/pull/2837

The branches `xor-curves` and `mirror-vertical-page-buffer` in the owner's fork feed these
pull requests: keep them until both are merged or closed.

**Hardware test: passed, 2027-01-01.** The owner ran the sketch in
[upstream-board-test/](upstream-board-test/README.md) on an ESP32 with a 256x64 SSD1322, and all
three pages were right.

**Double-size text:** the owner decided on 2026-12-30 not to comment on
olikraus/u8g2#2812.

## 1. XOR on curves: pull request to `olikraus/u8g2`

The code is [u8g2-xor-curves.patch](u8g2-xor-curves.patch): `csrc/u8g2_circle.c` and
`csrc/u8g2_arc.c`, against U8g2 `761f68c0`.

**Title:** Draw each pixel of circles, ellipses and arcs only once, fixes XOR mode

> Fixes #1753
> Fixes #2480
> Fixes #977
>
> These issues are already closed, but the problem is still on master. In XOR mode,
> `drawRFrame()` and `drawRBox()` have scrambled corners (#1753), and `drawCircle()` and
> `drawDisc()` have gaps (#2480, #977). Ellipses and arcs have the same problem. Some pixels are drawn twice, and the second draw clears them.
>
> This change draws each pixel once:
>
> - Circle and ellipse: a pixel on an axis belongs to two quarters and is now drawn once.
>   Pixels that repeat an earlier step are skipped.
> - Disc and filled ellipse: each column is drawn once, at its final height. The upper
>   and lower halves share one line.
> - Arc: a pixel shared by two of the eight sections is drawn once.
>
> Circles and ellipses now share their quarter code. `u8g2_box.c` did not need a change,
> because `drawRBox()` and `drawRFrame()` use the circle and disc quarters.
>
> **Tests**, on a PC with a 128x64 buffer, compared with master (761f68c0):
>
> - About 7.9 million cases: all seven functions, all quarter options, the full range of arc angles,
>   partly off screen, all rotations, full and page buffer, clip window, 8 and 16 bit.
> - Radius up to 200 for circles and arcs, 150 for ellipses, 14 for rounded corners. In
>   8 bit mode up to 62 for circles and 60 for arcs and ellipses.
> - Color 1 and color 0 give the same pixels as before.
> - XOR gives the same shape as color 1, and drawing it twice restores the background.
>   Before the change, about 3.8 million of these cases were wrong.
>
> **Flash** in bytes, `-Os`, 16 bit mode:
>
> | Used by the program | AVR | Cortex-M0+ | ESP32 |
> |---|---:|---:|---:|
> | Circle only | 514 → 556 | 318 → 372 | 338 → 364 |
> | Disc only | 546 → 488 | 344 → 338 | 366 → 325 |
> | Ellipse only | 1104 → 1182 | 392 → 480 | 380 → 440 |
> | Filled ellipse only | 1120 → 1174 | 408 → 484 | 392 → 457 |
> | Arc only | 1352 → 1410 | 712 → 796 | 706 → 790 |
> | All five | 4636 → 4414 | 2174 → 2160 | 2182 → 2096 |
>
> **Speed**, instructions on an emulated ATmega2560, from small to large radius:
>
> | | Change |
> |---|---|
> | Disc | 62% to 36% fewer |
> | Filled ellipse | 45% to 23% fewer |
> | Circle | 30% to 2% fewer |
> | Arc | 21% to 1% fewer |
> | Ellipse | 10% to 1% fewer |
> | RBox | 2% to 8% fewer |
> | RFrame | 4% fewer to 6% more |
>
> **Not covered:** not tested on a real display. RBox and RFrame need `w` and `h` of at
> least `2*(r+1)`, as documented. `drawEllipse()` with both radii 0 never returns, on
> master as well; I did not change that here.
>
> I tested `U8G2_MIRROR_VERTICAL` with the fix from #<number of 2>, because on master it
> writes outside a page buffer. The two changes do not depend on each other.
>
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)

If it is merged, the notes in the U8g2 manual that circles and ellipses do not support
XOR can go.

Project 2.1 can use the same method, and does not depend on U8g2 accepting it.

## 2. Vertical mirroring with a page buffer: pull request to `olikraus/u8g2`

The code is [u8g2-mirror-vertical.patch](u8g2-mirror-vertical.patch): one word in
`csrc/u8g2_setup.c`, against U8g2 `761f68c0`. No issue found for this fault, open or closed
(searched 2026-12-30). Open this one first, so that the other can
give its number; then add the other's number here.

**Title:** Fix out-of-buffer writes for U8G2_MIRROR_VERTICAL with a page buffer

> With `U8G2_MIRROR_VERTICAL` and a page buffer (`_1` or `_2` constructors), the picture
> is wrong and drawing can write outside the buffer. Full buffer mode is not affected.
>
> `u8g2_draw_mirror_vertical_r0()` flips y, but the page window was the one for
> `U8G2_R0`, which is not flipped. Lines that belong to another page passed the clipping
> and were written at an offset outside the buffer. `u8g2_update_page_win_r2()` already
> has the flipped window, so this change uses it.
>
> **Tests**, on a PC: 40,000 random shapes for each setup, some with a clip window.
> Each picture was compared with the flipped full buffer picture, and memory around the
> buffer was checked.
>
> | Setup | Wrong pictures before | Wrote outside the buffer before | Both, after |
> |---|---:|---:|---:|
> | 128x64, `_1` and `_2` | 21,790 each | at least 15,361 each | 0 |
> | 96x39, `_1` and `_2` | 22,397 each | at least 13,352 each | 0 |
> | 128x64, `_f` | 0 | 0 | 0 |
>
> I found no issue for this. The failing page buffer guard with vertical mirroring was
> noted in #2806, which leaves it unfixed.
>
> `U8G2_MIRROR` is unchanged. The code size on AVR is the same. After the change it also
> passes in 8 bit mode. Not tested on a real display.
>
> Found while testing #<number of 1>. The changes do not depend on each other.
>
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)
