# Messages for U8g2

**Status: not posted.** The two pull requests below wait for the owner's yes, and go out
under the owner's account. They are separate, so either can be merged alone, and each
mentions the other.

**Double-size text:** the owner decided on 2026-12-30 not to comment on
olikraus/u8g2#2812.

## 1. XOR on rounded shapes: pull request to `olikraus/u8g2`

The code is [u8g2-circle-disc-xor.patch](u8g2-circle-disc-xor.patch): one file,
`csrc/u8g2_circle.c`, against U8g2 `761f68c0`.

**Title:** Draw each pixel of circles and discs only once, fixes XOR mode

> `drawRFrame()` and `drawRBox()` leave scrambled corners in XOR mode (#1753), and
> `drawCircle()` and `drawDisc()` leave gaps (#2480, #977). The circle code draws some
> pixels twice, so the second draw clears them.
>
> This change draws each pixel once:
>
> - Circle: the four pixels on the axes belong to two quarters, so they are drawn before
>   the loop. The diagonal pixel is drawn once, and the last step is skipped when it only
>   repeats the one before (`x > y`).
> - Disc: each column is drawn once, at its final height. The upper and lower halves
>   share one line.
>
> `u8g2_box.c` did not need a change: `drawRBox()` and `drawRFrame()` use these quarters.
>
> **Tests**, on a PC with a 128x64 buffer, compared with current master (761f68c0):
>
> - 2.7 million cases: circle, disc, RBox and RFrame, all quarter options, radius up
>   to 200 (62 in 8 bit mode, 14 for the corners), partly off screen, all rotations, full and page buffer, clip window, 8 and 16 bit.
> - Color 1 and color 0 give the same pixels as before.
> - XOR gives the same shape as color 1, and drawing it twice restores the background.
>   Before the change, about 1.1 million of these cases were wrong.
>
> **Flash** for circle and disc together, `-Os`:
>
> | | Before | After |
> |---|---:|---:|
> | AVR, 16 bit | 1060 | 1092 |
> | AVR, 8 bit | 684 | 712 |
> | Cortex-M0+ | 662 | 672 |
> | ESP32 | 704 | 695 |
>
> **Speed**, instructions on an emulated ATmega2560, change from before:
>
> | | Small to large radius |
> |---|---|
> | Disc | 63% to 37% fewer |
> | Circle | 33% to 2% fewer |
> | RBox | 3% to 11% fewer |
> | RFrame | 8% fewer to 4% more |
>
> **Not covered:** not tested on a real display. RBox and RFrame need `w` and `h` of at
> least `2*(r+1)`, as documented. Ellipses, arcs and triangle outlines still draw some
> pixels twice. I left out `U8G2_MIRROR_VERTICAL` with a page buffer, because it already
> writes outside the buffer on master (also noted in #2806). That has its own pull
> request: #<number of 2>. With both applied, that mode passes these tests too.
>
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)

If it is merged, the notes in the U8g2 manual that circles and discs do not support XOR
can go. Ellipses could follow as a second pull request.

Project 2.1 can use the same method, and does not depend on U8g2 accepting it.

## 2. Vertical mirroring with a page buffer: pull request to `olikraus/u8g2`

The code is [u8g2-mirror-vertical.patch](u8g2-mirror-vertical.patch): one word in
`csrc/u8g2_setup.c`, against U8g2 `761f68c0`. Open this one first, so that the other can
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
> `U8G2_MIRROR` is unchanged. The code size on AVR is the same. After the change it also
> passes in 8 bit mode. Not tested on a real display.
>
> Found while testing #<number of 1>. The changes do not depend on each other.
>
> 🤖 Generated with [Claude Code](https://claude.com/claude-code)
