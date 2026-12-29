/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: services/account-gate/src/handler.ts
 * Purpose: Answers Identity Platform's one question, "may this person go on?",
 *          before an account is made and before each sign-in. Only a checked
 *          token and a listed address give a yes; every other path, a failure
 *          of its own included, is a no.
 * Description: The request and the answers have the shapes of Firebase's
 *              callable functions: `{ data: { jwt } }` in, `{}` for yes, and
 *              `{ error: { status, message } }` for no. Someone turned away is
 *              told so by refusal.ts's word; a request that is not to be
 *              believed is told nothing.
 *
 *              The log has fixed messages and codes. It never has an address,
 *              a name or any part of a token.
 *
 * Exports:
 * - LIMITS:          Sizes and times
 * - LogLine:         One line of the log
 * - Deps:            What the handler is given
 * - createHandler(): The request handler
 */

import type { IncomingMessage, ServerResponse } from 'node:http';
import { whyRefused, type AllowList } from './allow-list.js';
import { NOT_INVITED_MESSAGE } from './refusal.js';
import { TokenError, type SignIn } from './token.js';

/**
 * A token carries the provider's own tokens and details, so a few kilobytes.
 * Strangers' requests get one log line of a kind in `quietMs`, so nobody can
 * fill the log.
 */
export const LIMITS = { bodyBytes: 64 * 1024, bodyMs: 3000, quietMs: 60_000 } as const;

export interface LogLine {
  readonly severity: 'INFO' | 'WARNING' | 'ERROR';
  readonly message: string;
  readonly code: string;
  /** For a token meant for another address: that address. */
  readonly audience?: string;
}

export interface Deps {
  readonly verify: (token: string) => Promise<SignIn>;
  readonly list: AllowList;
  readonly log: (line: LogLine) => void;
  readonly now?: () => number;
}

/** One answer: its HTTP status, and its body. */
interface Answer {
  readonly status: number;
  readonly body: unknown;
}

const YES: Answer = { status: 200, body: {} };
const NOT_INVITED: Answer = { status: 403, body: { error: { status: 'PERMISSION_DENIED', message: NOT_INVITED_MESSAGE } } };
const BAD_REQUEST: Answer = { status: 400, body: { error: { status: 'INVALID_ARGUMENT', message: 'Bad Request' } } };
const BAD_TOKEN: Answer = { status: 401, body: { error: { status: 'UNAUTHENTICATED', message: 'Unauthenticated' } } };
const FAILED: Answer = { status: 503, body: { error: { status: 'UNAVAILABLE', message: 'Unavailable' } } };

/** The body, or undefined when it is too long, too slow or broken off. */
function readBody(request: IncomingMessage): Promise<string | undefined> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    const timer = setTimeout(() => finish(undefined), LIMITS.bodyMs);
    const finish = (body: string | undefined): void => {
      clearTimeout(timer);
      request.pause();
      resolve(body);
    };
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > LIMITS.bodyBytes) finish(undefined);
      else chunks.push(chunk);
    });
    request.on('end', () => finish(Buffer.concat(chunks).toString('utf8')));
    request.on('error', () => finish(undefined));
    request.on('close', () => finish(undefined));
  });
}

/** The token in a request's body, or undefined. */
function tokenIn(body: string | undefined): string | undefined {
  try {
    const jwt = (JSON.parse(body ?? '') as { data?: { jwt?: unknown } } | null)?.data?.jwt;
    return typeof jwt === 'string' ? jwt : undefined;
  } catch {
    return undefined;
  }
}

/** The request handler. It never rejects. */
export function createHandler({ verify, list, log, now = Date.now }: Deps): (request: IncomingMessage, response: ServerResponse) => Promise<void> {
  /** Until when each code of a stranger's request stays out of the log. */
  const quietUntil = new Map<string, number>();

  // logSeldom
  // Logs a line that anybody on the internet can cause.
  function logSeldom(line: LogLine): void {
    if (now() < (quietUntil.get(line.code) ?? 0)) return;
    quietUntil.set(line.code, now() + LIMITS.quietMs);
    log(line);
  }

  // answerTo
  // Does the work.
  async function answerTo(request: IncomingMessage): Promise<Answer> {
    // --- Step 1: The token ---
    if (request.method !== 'POST' || !/^application\/json\b/i.test(request.headers['content-type'] ?? '')) return BAD_REQUEST;
    const token = tokenIn(await readBody(request));
    if (token === undefined) return BAD_REQUEST;

    // --- Step 2: Whether to believe it ---
    let signIn: SignIn;
    try {
      signIn = await verify(token);
    } catch (error) {
      if (error instanceof TokenError) {
        logSeldom({ severity: 'WARNING', message: 'A token was not accepted', code: error.fault, ...(error.audience === undefined ? {} : { audience: error.audience }) });
        return BAD_TOKEN;
      }
      logSeldom({ severity: 'ERROR', message: 'Google’s keys could not be fetched, so nobody can sign in', code: 'no-keys' });
      return FAILED;
    }

    // --- Step 3: Whether the person is listed ---
    const refused = whyRefused(list, signIn.email, signIn.emailVerified);
    if (refused === undefined) return YES;
    log(
      refused === 'bad-list'
        ? { severity: 'ERROR', message: 'The list cannot be used, so everyone is refused', code: refused }
        : { severity: 'INFO', message: `Refused at ${signIn.event}`, code: refused },
    );
    return NOT_INVITED;
  }

  return async (request, response) => {
    // A caller that goes away mid-answer must not become an uncaught error.
    response.on('error', () => undefined);
    let answer: Answer;
    try {
      answer = await answerTo(request);
    } catch {
      logSeldom({ severity: 'ERROR', message: 'The account gate failed', code: 'internal' });
      answer = FAILED;
    }
    const body = JSON.stringify(answer.body);
    // Closing the connection drops whatever is left of a body that was not read.
    const close = answer === BAD_REQUEST ? { Connection: 'close' } : {};
    response.writeHead(answer.status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body), ...close }).end(body);
  };
}
