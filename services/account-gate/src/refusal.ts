/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/src/refusal.ts
 * Purpose: The one word by which the designer knows that the gate turned
 *          somebody away. Identity Platform and Google's sign-in library wrap
 *          a refusal in words of their own and give it the code they give any
 *          internal failure, so only the message can carry the difference
 *          (hosting_design.md 8.3).
 * Description: Constants only, and no imports, so the designer's tests can
 *              load it. NEVER CHANGE THE WORD: every released designer stays
 *              online at /vX.Y.Z/ and looks for it.
 *
 * Exports:
 * - NOT_INVITED:         The word
 * - NOT_INVITED_MESSAGE: The whole message of a refusal
 */

/** Letters and underscores only, so no quoting on the way to the browser can alter it. */
export const NOT_INVITED = 'U8G2GL_NOT_INVITED';

/** It must not contain " : ", where the sign-in library cuts a message short, nor say who was refused. */
export const NOT_INVITED_MESSAGE = `${NOT_INVITED} Accounts here are for invited people.`;
