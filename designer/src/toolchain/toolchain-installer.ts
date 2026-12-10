/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/toolchain/toolchain-installer.ts
 * Purpose: "Install toolchain…" (ui_spec §6): when the design server has no
 *          Emscripten to build the project renderer with, the designer offers
 *          to install U8G2GL's own, where the author sees the placeholders,
 *          instead of sending them to a terminal. The download is large, so
 *          nothing is requested of the server until the author has read the
 *          size, the source and the destination in the designer's own
 *          confirmation and pressed Install.
 * Description: The design server does the install (`POST /api/toolchain/install`,
 *              with the CLI's own installer); this controller asks it what an
 *              install would be (`POST /api/toolchain`), holds the confirmation
 *              open, starts the install with `{ confirmed: true }`, and polls,
 *              writing each new progress line to Output. On success it asks
 *              for the editor Wasm to be rebuilt, which is what makes Run
 *              available; on failure Output has the reason and the offer
 *              stands again. Cancel only closes the confirmation: it sends
 *              nothing.
 *
 *              The phases:
 *              - `unknown`     not asked yet, or the server could not say
 *              - `offer`       no toolchain, and installing one would help
 *              - `confirming`  the confirmation is open
 *              - `installing`  the server is installing
 *              - `none`        nothing to offer: a toolchain exists, or the
 *                              session uses one on PATH that an install would
 *                              not change
 *
 * Exports:
 * - TOOLCHAIN_ROUTE, TOOLCHAIN_INSTALL_ROUTE: The server's routes
 * - ToolchainOffer:      What an install would be, as the server describes it
 * - InstallerPhase:      Where the offer stands
 * - wantsToolchain():    Whether the editor Wasm lacks only a toolchain
 * - ToolchainInstaller:  The controller
 *
 *     - phase, offer:     What the status bar, Run and the dialog read
 *     - refresh():        Ask the server whether to offer an install
 *     - ask():            Open the confirmation
 *     - cancel():         Close it, sending nothing
 *     - install():        Start the install and follow it to the end
 */

import type { DesignSession } from '../session';
import { Observable } from '../state/observable';
import type { WasmStatus } from '../wasm/editor-wasm-controller';

/** What an install would be and whether to offer it. */
export const TOOLCHAIN_ROUTE = '/api/toolchain';

/** Starts the install; refused unless the body says it was confirmed. */
export const TOOLCHAIN_INSTALL_ROUTE = '/api/toolchain/install';

/** How often a running install is polled. */
const POLL_MS = 500;

/** What an install would be, as the design server describes it. */
export interface ToolchainOffer {
  /** The pinned Emscripten release. */
  readonly version: string;
  /** The installed size, as the CLI quotes it. */
  readonly size: string;
  /** emsdk's repository, cloned at the pinned version. */
  readonly repository: string;
  /** The commit that version must resolve to. */
  readonly commit: string;
  /** The directory it is installed into: the user's cache. */
  readonly destination: string;
}

/** The status route's body. */
interface StatusBody extends ToolchainOffer {
  readonly available: boolean;
  readonly offer: boolean;
  readonly reason: string;
  readonly install: { readonly status: 'idle' | 'running' | 'succeeded' | 'failed'; readonly error?: string };
  readonly lines: readonly string[];
  readonly lineCount: number;
}

/** Where the offer stands; see the file header. */
export type InstallerPhase = 'unknown' | 'offer' | 'confirming' | 'installing' | 'none';

/**
 * @brief Whether the editor Wasm cannot build for want of an Emscripten, which
 *        an install fixes (a missing source tree is not: an install would not
 *        fix it).
 */
export function wantsToolchain(status: WasmStatus): boolean {
  return status.kind === 'none' && status.code === 'no-emscripten';
}

/** "Install toolchain…": the offer, the confirmation and the install. */
export class ToolchainInstaller {
  /** Where the offer stands. */
  readonly phase = new Observable<InstallerPhase>('unknown');
  /** What an install would be, once the server has said. */
  readonly offer = new Observable<ToolchainOffer | undefined>(undefined);

  private readonly session: DesignSession;
  private readonly log: (line: string) => void;
  private readonly onInstalled: () => void;
  private readonly showOutput: () => void;

  /**
   * @param session     The server and its token.
   * @param log         Output: each progress line, and the outcome.
   * @param onInstalled Called once an install succeeds: rebuild the editor Wasm.
   * @param showOutput  Brings Output to the front when an install starts.
   */
  constructor(session: DesignSession, log: (line: string) => void, onInstalled: () => void, showOutput: () => void) {
    this.session = session;
    this.log = log;
    this.onInstalled = onInstalled;
    this.showOutput = showOutput;
  }

  /**
   * @brief Asks the server whether an install would help, and what it would be.
   *        Leaves an open confirmation or a running install alone.
   */
  async refresh(): Promise<void> {
    try {
      const status = await this.post<StatusBody>(TOOLCHAIN_ROUTE, {});
      this.offer.set(offerOf(status));
      const phase = this.phase.get();
      if (phase !== 'confirming' && phase !== 'installing') {
        this.phase.set(status.install.status === 'running' ? 'installing' : status.offer ? 'offer' : 'none');
      }
      if (status.install.status === 'running' && phase !== 'installing') {
        void this.follow(status.lineCount);
      }
    } catch {
      // A server without the route (an older CLI) offers nothing.
      if (this.phase.get() === 'unknown') this.phase.set('none');
    }
  }

  /** @brief Opens the confirmation, when there is an offer to confirm. */
  ask(): void {
    if (this.phase.get() === 'offer' && this.offer.get() !== undefined) this.phase.set('confirming');
  }

  /** @brief Closes the confirmation. Nothing is sent to the server. */
  cancel(): void {
    if (this.phase.get() === 'confirming') this.phase.set('offer');
  }

  /**
   * @brief The author pressed Install: start it, then follow it to the end.
   *
   * @return Once the install has finished, whatever the outcome.
   */
  async install(): Promise<void> {
    // --- Step 1: Only from the open confirmation ---
    if (this.phase.get() !== 'confirming') return;
    this.phase.set('installing');
    this.showOutput();
    const offer = this.offer.get();
    this.log(`toolchain: installing Emscripten ${offer?.version ?? ''} into ${offer?.destination ?? 'the cache directory'}…`);

    // --- Step 2: Start it; a refusal is reported and the offer stands ---
    try {
      await this.post(TOOLCHAIN_INSTALL_ROUTE, { confirmed: true });
    } catch (error) {
      this.log(`toolchain: the install did not start: ${describe(error)}`);
      this.phase.set('offer');
      return;
    }

    // --- Step 3: Follow it into Output until it ends ---
    await this.follow(0);
  }

  // follow
  // Polls a running install, logging each line once, until it succeeds or
  // fails; then rebuilds on success, or reports and offers again on failure.
  //   since — how many of the install's lines are already in Output
  private async follow(since: number): Promise<void> {
    this.phase.set('installing');
    let seen = since;
    for (;;) {
      let status: StatusBody;
      try {
        status = await this.post<StatusBody>(TOOLCHAIN_ROUTE, { since: seen });
      } catch (error) {
        this.log(`toolchain: lost track of the install: ${describe(error)}`);
        this.phase.set('unknown');
        return;
      }
      for (const line of status.lines) this.log(`toolchain: ${line}`);
      seen = status.lineCount;
      if (status.install.status === 'succeeded') {
        this.log('toolchain: installed; rebuilding the project renderer');
        this.phase.set('none');
        this.onInstalled();
        return;
      }
      if (status.install.status === 'failed' || status.install.status === 'idle') {
        this.log(`toolchain: the install failed: ${status.install.error ?? 'no reason given'}`);
        this.phase.set(status.offer ? 'offer' : 'none');
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
  }

  // post
  // An authorised JSON POST to the design server.
  private async post<T>(path: string, body: unknown): Promise<T> {
    const response = await fetch(`${this.session.origin}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.session.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const answer = (await response.json()) as T & { readonly message?: string };
    if (!response.ok) {
      throw new Error(answer.message ?? `the design server answered ${response.status} to ${path}`);
    }
    return answer;
  }
}

// offerOf
// The confirmation's facts from a status body.
function offerOf(status: StatusBody): ToolchainOffer {
  return { version: status.version, size: status.size, repository: status.repository, commit: status.commit, destination: status.destination };
}

// describe
// An unknown thrown value as a sentence.
function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
