/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: scripts/agent-skill.mjs
 * Purpose: Makes the package's skills/u8g2gl/SKILL.md from docs/agents.md, so
 *          the guide has one source, and the skill an agent finds in an
 *          installed package is the page the documentation links to.
 * Description: The skill is the guide under the front matter agents look for:
 *              a name, and a description that says when to read it. Its own
 *              module so a test can make the skill without packing.
 *
 * Exports:
 * - agentSkill(): The skill's text
 */

/** What an agent matches a request against, so it names what a person would ask for. */
const DESCRIPTION =
  'Build user interfaces for monochrome OLED and LCD displays that U8g2 drives (SSD1306, SH1106, SSD1322, ST7920 and more) ' +
  'on ESP32, RP2040, STM32 and similar boards, with the u8g2gl command: write screens as XML, draw them to PNG without a board, ' +
  'and generate C++ for the Arduino IDE or PlatformIO. Use for a status screen, dashboard, clock or menu on a small display.';

/**
 * @brief The packaged skill's text.
 *
 * @param guide docs/agents.md.
 * @return The guide with the front matter a skill needs.
 */
export function agentSkill(guide) {
  return `---\nname: u8g2gl\ndescription: ${JSON.stringify(DESCRIPTION)}\n---\n\n${guide}`;
}
