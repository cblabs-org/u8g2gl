/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/toolchain-install.tsx
 * Purpose: The two places "Install toolchain…" shows (the status bar's editor
 *          Wasm indicator and Run's unavailable reason) and the confirmation
 *          it opens. The confirmation is the designer's own, never an
 *          operating-system dialog, and it states everything the author is
 *          agreeing to before anything is downloaded: how large the install
 *          is, where it comes from, and where it goes.
 * Description: `InstallToolchainButton` renders only while the editor Wasm has
 *              no Emscripten (`no-emscripten`, not a missing source tree,
 *              which an install would not fix) and the installer has an offer;
 *              during the install it is a disabled "Installing toolchain…".
 *              `ToolchainInstallDialog` renders while the installer is
 *              confirming: Install starts the install, Cancel (or Escape)
 *              closes it and sends nothing.
 *
 * Exports:
 * - wantsToolchain():          Whether the editor Wasm lacks only a toolchain
 * - InstallToolchainButton:    The offer
 * - ToolchainInstallDialog:    The confirmation
 */

import type { WasmStatus } from '../wasm/editor-wasm-controller';
import { useObservable } from './use-observable';
import { useWorkspace } from './workspace-context';

/** @brief Whether the editor Wasm cannot build for want of an Emscripten, which an install fixes. */
export function wantsToolchain(status: WasmStatus): boolean {
  return status.kind === 'none' && status.code === 'no-emscripten';
}

/**
 * @brief "Install toolchain…", where the designer says there is no toolchain.
 *
 * @param place Which offer this is, for its class name: the status bar's or Run's.
 */
export function InstallToolchainButton({ place }: { readonly place: 'status' | 'run' }): React.JSX.Element | null {
  const workspace = useWorkspace();
  const status = useObservable(workspace.wasm.status);
  const phase = useObservable(workspace.toolchain.phase);
  if (!wantsToolchain(status) || (phase !== 'offer' && phase !== 'confirming' && phase !== 'installing')) return null;
  const installing = phase === 'installing';
  return (
    <button
      type="button"
      className={`install-toolchain install-toolchain-${place}`}
      disabled={installing}
      title={installing ? 'Installing: progress is in Output' : "Install U8G2GL's own Emscripten, after showing what it downloads"}
      onClick={() => workspace.toolchain.ask()}
    >
      {installing ? 'Installing toolchain…' : 'Install toolchain…'}
    </button>
  );
}

/** @brief The confirmation, while the installer is confirming; nothing otherwise. */
export function ToolchainInstallDialog(): React.JSX.Element | null {
  const installer = useWorkspace().toolchain;
  const phase = useObservable(installer.phase);
  const offer = useObservable(installer.offer);
  if (phase !== 'confirming' || offer === undefined) return null;
  return (
    <div className="toolchain-dialog-backdrop">
      <div
        className="toolchain-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Install toolchain"
        onKeyDown={(event) => {
          if (event.key === 'Escape') installer.cancel();
        }}
      >
        <h4>Install Emscripten {offer.version}?</h4>
        <p>The project renderer and Run are built with U8G2GL's own Emscripten, and this machine has none.</p>
        <dl>
          <dt>Size</dt>
          <dd className="toolchain-size">{offer.size}</dd>
          <dt>Source</dt>
          <dd className="toolchain-source">
            emsdk's repository, <code>{offer.repository}</code>, at {offer.version} (commit <code>{offer.commit.slice(0, 12)}</code>); emsdk then
            downloads the compiler itself, checking each archive.
          </dd>
          <dt>Destination</dt>
          <dd className="toolchain-destination">
            <code>{offer.destination}</code>, in your cache directory. Deleting it loses nothing but the download.
          </dd>
        </dl>
        <div className="toolchain-actions">
          <button type="button" className="action primary" autoFocus onClick={() => void installer.install()}>
            Install
          </button>
          <button type="button" className="action" onClick={() => installer.cancel()}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
