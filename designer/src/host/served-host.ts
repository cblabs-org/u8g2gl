/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/host/served-host.ts
 * Purpose: The host `u8g2gl design` provides: its local design server
 *          (`cli/src/node/design/design-server.ts`). This is the one module
 *          in the designer that knows the server's routes beyond the file
 *          system, so every request the designer makes of it, and the session
 *          token each carries, is in one place, and a static build can leave
 *          the whole of it out.
 * Description: Each service is the request its caller used to make itself,
 *              moved here unchanged: the same route, method, headers and body,
 *              and the same reading of the answer, so the served designer
 *              behaves exactly as it did. Failures are returned as outcomes
 *              where the caller logs them, and thrown where the caller's own
 *              flow catches them (a build, the toolchain), with the messages
 *              the callers have always shown.
 *
 * Exports:
 * - BUILTIN_FONT_ROUTE:       The built-in font route
 * - TOOLCHAIN_ROUTE:          The toolchain status route
 * - TOOLCHAIN_INSTALL_ROUTE:  The toolchain install route
 * - TEST_RUN_REPORT_PATH:     Run's bug-report route
 * - ServedHost:               The host over one design session
 */

import type { EditedFile } from '@u8g2gl/core/generator/write-plan.js';
import { EXPECTED_VERSION_HEADER, type ServedProjectFileSystem } from '@u8g2gl/core/project-fs/served-project-file-system.js';
import type { DesignSession } from '../session';
import { UNPACKED_BUILD, type DesignerBuild } from './build-facts';
import {
  BUNDLED_FRAMEWORK_WASM,
  capabilitiesOf,
  type BuildService,
  type BuiltinFontAnswer,
  type DesignerHost,
  type FileOpener,
  type HostCapabilities,
  type HostConnection,
  type HostOutcome,
  type ProjectGenerated,
  type ProjectGenerator,
  type SampleSetRemover,
  type TestRunReports,
  type ToolchainService,
  type WasmLocation,
} from './designer-host';

/** The built-in font route (`cli/src/node/design/design-server.ts`). */
export const BUILTIN_FONT_ROUTE = '/api/font/builtin';

/** What an install would be and whether to offer it. */
export const TOOLCHAIN_ROUTE = '/api/toolchain';

/** Starts the install; refused unless the body says it was confirmed. */
export const TOOLCHAIN_INSTALL_ROUTE = '/api/toolchain/install';

/** The design server's bug-report route. */
export const TEST_RUN_REPORT_PATH = '/api/test-run/report';

/** The design server's job that writes the project's C++ (`cli/src/node/design/generate-job.ts`). */
const GENERATE_JOB = 'generate';

/** How often a running Generate's record is polled. */
const GENERATE_POLL_MS = 100;

/** The design server as the designer's host: one session, its token on every request. */
export class ServedHost implements DesignerHost {
  readonly capabilities: HostCapabilities;
  readonly build: DesignerBuild;
  readonly frameworkWasm: WasmLocation = BUNDLED_FRAMEWORK_WASM;
  readonly builds: BuildService;
  readonly generator: ProjectGenerator;
  readonly testRunReports: TestRunReports;
  readonly toolchain: ToolchainService;
  readonly files: FileOpener;
  readonly removeSampleSet: SampleSetRemover;
  readonly connection: HostConnection | undefined;
  /** None: the local designer never records or sends how it is used. */
  readonly usage = undefined;

  private readonly session: DesignSession;

  /**
   * @param session The server this page came from, and its token.
   * @param fs      The served project file system, whose event stream is the
   *                connection state; omitted, the host reports none.
   * @param build   Which build this is; omitted, a checkout's.
   */
  constructor(session: DesignSession, fs?: ServedProjectFileSystem, build: DesignerBuild = UNPACKED_BUILD) {
    this.build = build;
    this.session = session;
    this.connection = fs === undefined ? undefined : { get: () => fs.connection, onChange: (listener) => fs.onConnectionChange(listener) };
    this.builds = {
      submit: (job, params) =>
        this.api(`/api/build/${job}`, params === undefined ? { method: 'POST' } : { method: 'POST', body: JSON.stringify(params) }),
      record: (id) => this.api(`/api/build/${encodeURIComponent(id)}`),
      editorWasm: (buildId) => {
        const base = `${this.session.origin}/api/editor-wasm/${encodeURIComponent(buildId)}`;
        return { loader: `${base}/u8g2gl_editor.js`, wasm: `${base}/u8g2gl_editor.wasm`, headers: this.authorisation() };
      },
    };
    this.generator = { generate: (replace, onWaiting) => this.generate(replace, onWaiting) };
    this.testRunReports = { save: (report) => this.saveReport(report) };
    this.toolchain = {
      status: (request) => this.post(TOOLCHAIN_ROUTE, request),
      install: async () => {
        await this.post(TOOLCHAIN_INSTALL_ROUTE, { confirmed: true });
      },
    };
    this.files = {
      openInEditor: (path, line) => this.action('/api/open', line === undefined ? { path } : { path, line }),
      reveal: (path) => this.action('/api/reveal', { path }),
    };
    this.removeSampleSet = (path, version) => this.remove(path, version);
    this.capabilities = capabilitiesOf(this);
  }

  /** {@inheritDoc DesignerHost.builtinFont} */
  async builtinFont(name: string): Promise<BuiltinFontAnswer> {
    try {
      const response = await fetch(`${this.session.origin}${BUILTIN_FONT_ROUTE}?name=${encodeURIComponent(name)}`, {
        headers: this.authorisation(),
      });
      if (!response.ok) {
        const reason = ((await response.json().catch(() => ({}))) as { message?: string }).message ?? `answered ${response.status}`;
        return { ok: false, kind: 'refused', reason };
      }
      return { ok: true, bytes: new Uint8Array(await response.arrayBuffer()) };
    } catch (error) {
      return { ok: false, kind: 'unreachable', reason: error instanceof Error ? error.message : String(error) };
    }
  }

  // api
  // An authorised JSON request to the build queue; a JSON body is sent as such.
  //   path — the route
  //   init — the method and body
  private async api(path: string, init: RequestInit = {}): Promise<unknown> {
    const headers = init.body === undefined ? this.authorisation() : { ...this.authorisation(), 'Content-Type': 'application/json' };
    const response = await fetch(`${this.session.origin}${path}`, { ...init, headers });
    if (!response.ok) {
      throw new Error(`the design server answered ${response.status} to ${path}`);
    }
    return (await response.json()) as unknown;
  }

  // post
  // An authorised JSON POST whose answer is JSON; a refusal throws the
  // server's own message.
  //   path — the route
  //   body — the JSON body
  private async post(path: string, body: unknown): Promise<unknown> {
    const response = await fetch(`${this.session.origin}${path}`, {
      method: 'POST',
      headers: { ...this.authorisation(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const answer = (await response.json()) as { readonly message?: string };
    if (!response.ok) {
      throw new Error(answer.message ?? `the design server answered ${response.status} to ${path}`);
    }
    return answer;
  }

  // action
  // A token-carrying JSON POST that answers only success or a reason: a
  // non-2xx answer gives the server's own message, a network failure its error.
  //   route — the server route
  //   body  — the JSON body
  private async action(route: string, body: unknown): Promise<HostOutcome> {
    try {
      const response = await fetch(`${this.session.origin}${route}`, {
        method: 'POST',
        headers: { ...this.authorisation(), 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (response.ok) return { ok: true };
      const answer = (await response.json().catch(() => ({}))) as { readonly message?: unknown };
      return { ok: false, message: typeof answer.message === 'string' ? answer.message : `HTTP ${response.status}` };
    } catch (cause) {
      return { ok: false, message: cause instanceof Error ? cause.message : String(cause) };
    }
  }

  // generate
  // One `generate` job, polled to its end. Its body, if any, is only the edited
  // files the author agreed to lose: the server refuses any other, so that
  // nothing here can say what is written or where.
  //   replace   — those files
  //   onWaiting — called once if another job is running first
  private async generate(replace: readonly EditedFile[], onWaiting: () => void): Promise<ProjectGenerated> {
    type Record = { readonly id: string; readonly status: string; readonly result?: ProjectGenerated; readonly error?: string };
    let record = (await this.builds.submit(GENERATE_JOB, replace.length === 0 ? undefined : { replace })) as Record;
    let waited = false;
    while (record.status === 'queued' || record.status === 'running') {
      await new Promise((resolve) => setTimeout(resolve, GENERATE_POLL_MS));
      record = (await this.builds.record(record.id)) as Record;
      if (record.status === 'queued' && !waited) {
        waited = true;
        onWaiting();
      }
    }
    if (record.result === undefined) throw new Error(record.error ?? 'the design server gave no result');
    return record.result;
  }

  // saveReport
  // Run's bug report: the server writes it to the build cache and answers its directory.
  //   report — the report body
  private async saveReport(report: unknown): Promise<{ readonly ok: true; readonly path: string } | { readonly ok: false; readonly message: string }> {
    const response = await fetch(`${this.session.origin}${TEST_RUN_REPORT_PATH}`, {
      method: 'POST',
      headers: { ...this.authorisation(), 'Content-Type': 'application/json' },
      body: JSON.stringify(report),
    });
    const answer = (await response.json()) as { path?: string; message?: string };
    if (!response.ok || answer.path === undefined) return { ok: false, message: String(answer.message ?? response.status) };
    return { ok: true, path: answer.path };
  }

  // remove
  // The design server's conditional removal (`DELETE /api/file`, sample sets
  // only), at the version last read.
  //   path    — project-relative
  //   version — the version the documents last read
  private async remove(path: string, version: string): Promise<{ readonly ok: boolean; readonly message?: string }> {
    try {
      const response = await fetch(`${this.session.origin}/api/file?path=${encodeURIComponent(path)}`, {
        method: 'DELETE',
        headers: { ...this.authorisation(), [EXPECTED_VERSION_HEADER]: version },
      });
      if (response.ok) return { ok: true };
      const answer = (await response.json().catch(() => ({}))) as { readonly message?: unknown };
      return { ok: false, message: typeof answer.message === 'string' ? answer.message : `HTTP ${response.status}` };
    } catch (cause) {
      return { ok: false, message: cause instanceof Error ? cause.message : String(cause) };
    }
  }

  // authorisation
  // The session token, as every request carries it.
  private authorisation(): Record<string, string> {
    return { Authorization: `Bearer ${this.session.token}` };
  }
}
