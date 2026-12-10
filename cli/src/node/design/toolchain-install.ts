/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: src/node/design/toolchain-install.ts
 * Purpose: Lets the designer install U8G2GL's own Emscripten, so an author
 *          whose canvas shows placeholders for want of a toolchain is offered
 *          the fix where they see the problem, not sent to a terminal. It runs
 *          the CLI's own installToolchain(), so the designer and `u8g2gl
 *          toolchain install` cannot differ in what they fetch, verify or
 *          clean up. The designer asks the author first, stating the size, the
 *          source and the destination this module reports; the install route
 *          refuses any request that does not say it was confirmed, so nothing
 *          is downloaded as a side effect.
 * Description: Two JSON routes on the design server, token-checked like every
 *              route:
 *              - `POST /api/toolchain` `{ since? }`: what an install would be
 *                (version, size, repository and commit, destination), whether
 *                a toolchain is usable now, whether to offer the install, and
 *                the install's state with its output lines from `since` on;
 *              - `POST /api/toolchain/install` `{ confirmed: true }`: start the
 *                install, 202; 400 unless confirmed, 409 while one runs.
 *              One install at a time per server. The install's progress lines
 *              (the installer's steps, then git's and emsdk's own output) are
 *              kept for the designer to poll into Output. A failed install
 *              leaves no partial checkout, as the CLI's does not. The designer
 *              rebuilds the editor Wasm itself once the state says succeeded.
 *
 * Exports:
 * - TOOLCHAIN_ROUTE:            The status route
 * - TOOLCHAIN_INSTALL_ROUTE:    The install route
 * - InstallState:               An install's progress
 * - ToolchainInstallOptions:    The machine and cache it installs into
 * - ToolchainInstaller:         One server's install, at most one at a time
 * - registerToolchainInstall(): Register both routes on a server
 */

import { detectToolchain, noToolchainMessage, selectionReason, type ToolchainRequest } from '../toolchain/detect-toolchain.js';
import { installToolchain } from '../toolchain/install-toolchain.js';
import { nodeToolchainHost, type ToolchainHost } from '../toolchain/toolchain-host.js';
import { EMSCRIPTEN_VERSION, EMSDK_COMMIT, EMSDK_REPOSITORY, INSTALLED_SIZE, managedLayout, toolchainCacheRoot } from '../toolchain/toolchain-paths.js';
import type { DesignServer, JsonRoute } from './design-server.js';

/** What the designer reads before and during an install. */
export const TOOLCHAIN_ROUTE = '/api/toolchain';

/** Starts the install; the body must say the author confirmed it. */
export const TOOLCHAIN_INSTALL_ROUTE = '/api/toolchain/install';

/** An install's progress, as the status route reports it. */
export type InstallState =
  | { readonly status: 'idle' }
  | { readonly status: 'running' }
  | { readonly status: 'succeeded' }
  | { readonly status: 'failed'; readonly error: string };

/** Where the install goes and how it reaches the machine. Every field has a real-machine default. */
export interface ToolchainInstallOptions {
  /** The machine; a fake in tests, so nothing is downloaded. */
  readonly host?: ToolchainHost;
  /** The toolchain cache directory the managed install goes beneath. */
  readonly cacheRoot?: string;
  /** The request the session's builds use, which decides whether installing would help. */
  readonly toolchain?: ToolchainRequest;
}

/** The request an install satisfies: U8G2GL's own copy, whatever is on PATH. */
const MANAGED: ToolchainRequest = { choice: 'managed', from: 'default' };

/**
 * One design server's toolchain install. Holds the state the routes report,
 * so a second request while one runs is refused rather than started.
 */
export class ToolchainInstaller {
  private readonly host: ToolchainHost;
  private readonly cacheRoot: string;
  private readonly request: ToolchainRequest | undefined;
  private state: InstallState = { status: 'idle' };
  private readonly lines: string[] = [];

  /** @param options The machine and cache; the real ones when omitted. */
  constructor(options: ToolchainInstallOptions = {}) {
    this.host = options.host ?? nodeToolchainHost();
    this.cacheRoot = options.cacheRoot ?? toolchainCacheRoot(this.host.platform, this.host.env, this.host.home);
    this.request = options.toolchain;
  }

  /**
   * @brief The status route's body: what an install would be, whether one is
   *        needed and would help, and the install's state with its lines.
   *
   * `offer` is true only when no toolchain is usable, no install is running,
   * and the session uses the managed install: with `--toolchain path` an
   * install would not change what the builds use.
   *
   * @param since How many output lines the caller already has; a negative
   *              count is taken as 0.
   * @return The body, with only the lines after `since`.
   */
  async describe(since: number): Promise<Record<string, unknown>> {
    const status = await detectToolchain(this.host, this.cacheRoot, this.request);
    const managedWanted = !('error' in status.request) && status.request.choice === 'managed';
    return {
      version: EMSCRIPTEN_VERSION,
      size: INSTALLED_SIZE,
      repository: EMSDK_REPOSITORY,
      commit: EMSDK_COMMIT,
      destination: managedLayout(this.cacheRoot, this.host.platform).root,
      available: status.selected !== undefined,
      offer: status.selected === undefined && managedWanted && this.state.status !== 'running',
      reason: selectionReason(status) ?? noToolchainMessage(status),
      install: this.state,
      lines: this.lines.slice(Math.max(0, since)),
      lineCount: this.lines.length,
    };
  }

  /**
   * @brief Starts the install, unless it is unconfirmed or one is running.
   *
   * Returns at once; the install continues, and `describe()` reports it.
   *
   * @param confirmed Whether the request says the author confirmed it.
   * @return The HTTP status and body for the install route.
   */
  start(confirmed: boolean): { readonly status: number; readonly body: unknown } {
    // --- Step 1: Refuse what must not start ---
    // The confirmation is the author's, given in the designer; a request that
    // does not carry it is refused, so no request can download by accident.
    if (!confirmed) {
      return { status: 400, body: { code: 'not-confirmed', message: 'the install was not confirmed: send { "confirmed": true }' } };
    }
    if (this.state.status === 'running') {
      return { status: 409, body: { code: 'busy', message: 'a toolchain install is already running' } };
    }

    // --- Step 2: Run the CLI's own install, consent already given ---
    this.state = { status: 'running' };
    this.lines.length = 0;
    const record = (line: string): void => {
      this.lines.push(line);
    };
    void installToolchain(this.host, {
      cacheRoot: this.cacheRoot,
      assumeYes: true,
      // Never asked: assumeYes. Refusing is the safe answer if it ever were.
      confirm: async () => false,
      log: record,
      output: record,
      request: MANAGED,
    }).then(
      (outcome) => {
        if (outcome.kind === 'installed' || outcome.kind === 'already') {
          record(`Emscripten ${outcome.toolchain.version} is ${outcome.kind === 'installed' ? 'installed' : 'already installed'}: ${outcome.toolchain.envScript ?? outcome.toolchain.emxx}`);
          this.state = { status: 'succeeded' };
        } else {
          const error = outcome.kind === 'failed' ? outcome.message : 'the install was declined';
          record(`install failed: ${error}`);
          this.state = { status: 'failed', error };
        }
      },
      (error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        record(`install failed: ${message}`);
        this.state = { status: 'failed', error: message };
      },
    );
    return { status: 202, body: { install: this.state } };
  }
}

/**
 * @brief Registers `POST /api/toolchain` and `POST /api/toolchain/install` on a server.
 *
 * @param server  A started design server.
 * @param options The machine and cache; the real ones when omitted.
 * @return The installer, for tests to inspect.
 */
export function registerToolchainInstall(server: DesignServer, options: ToolchainInstallOptions = {}): ToolchainInstaller {
  const installer = new ToolchainInstaller(options);
  const statusRoute: JsonRoute = async (body) => {
    const since = typeof body === 'object' && body !== null ? (body as { since?: unknown }).since : undefined;
    return { status: 200, body: await installer.describe(typeof since === 'number' && Number.isInteger(since) ? since : 0) };
  };
  const installRoute: JsonRoute = async (body) =>
    installer.start(typeof body === 'object' && body !== null && (body as { confirmed?: unknown }).confirmed === true);
  server.registerJsonRoute(TOOLCHAIN_ROUTE, statusRoute);
  server.registerJsonRoute(TOOLCHAIN_INSTALL_ROUTE, installRoute);
  return installer;
}
