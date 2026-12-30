# Messages for U8g2

**Status: not posted.** Each one needs the owner's yes, and goes out under the owner's account.

## 1. Double-size text: a comment on olikraus/u8g2#2812

Ready to post.

> I ran into the same problem and can confirm this fix.
>
> I compared `u8g2_DrawStrX2()` with a pixel-doubled copy of `u8g2_DrawStr()`, drawing
> "gjAy" in a 128x64 full buffer on current master (761f68c0):
>
> | Font | Expected pixels | Missing before | Missing after |
> |---|---:|---:|---:|
> | `u8g2_font_helvB10_tf` | 592 | 177 | 0 |
> | `u8g2_font_6x10_tf` | 248 | 116 | 0 |
> | `u8g2_font_ncenR14_tf` | 728 | 426 | 0 |
>
> There are no extra pixels after the fix either. I applied only the two changed lines
> in `u8g2_font_2x_decode_glyph()`, and tested in memory, not on a display.

## 2. XOR on curves: a pull request, after project 2.1

Not a bug report. The manual already says draw colour 2 is not supported for circles,
discs and ellipses (it does not mention arcs or rounded boxes). It has been reported
in olikraus/u8g2#977, olikraus/u8g2#1753 and olikraus/u8g2#2480, all closed without a
fix. In the second, the author says a fix needs someone to work out the circle method.

We have one that draws each pixel once. In trials it matched U8g2's own colour-1
pixels exactly for 300 circles and discs and 15,000 ellipses, whole and quarters.
Start with circle and disc only. Rounded boxes, also asked for in olikraus/u8g2#1753, need the
corners and edges joined without overlap, which we have not tried.

Before offering it:

- Build and test it in 2.1.
- Measure flash and speed on an 8-bit AVR, which U8g2 supports and we have not tried.
- Check page-buffer mode, clipping and 8-bit coordinates.

It may be declined on size or speed, so 2.1 must not depend on it.
