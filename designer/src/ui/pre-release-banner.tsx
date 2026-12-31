/**
 * U8G2GL — declarative UI for U8G2 monochrome displays
 * Copyright (c) 2026 Matt McNeill (CB Labs)
 * SPDX-License-Identifier: MIT
 *
 * File: designer/src/ui/pre-release-banner.tsx
 *
 * Purpose: Says across the top of the window that this is not a stable
 *          release, which it is, and where to report a problem, so nobody
 *          takes a build that is still being tried for the finished one
 *          (docs/release_strategy.md).
 * Description: Shown by every build but a stable release, wherever it runs,
 *              and it cannot be dismissed. The build knows which it is
 *              (host/build-facts.ts), so no site has to add anything. The link
 *              is Help's *Report a bug*, with the same facts filled in. The
 *              end-to-end build leaves it out: it is never served to anyone,
 *              and the tutorials' pictures are of a release.
 *
 * Exports:
 * - PreReleaseBanner:  The component
 */

import { buildFacts, preRelease } from '../host/build-facts';
import { bugReportUrl } from './feedback-menu';
import { useWorkspace } from './workspace-context';

/** @brief The banner, or nothing in a stable release. */
export function PreReleaseBanner(): React.JSX.Element | null {
  const { build } = useWorkspace().host;
  const version = preRelease(build);
  if (__U8G2GL_TEST_HOOKS__ || version === undefined) return null;
  return (
    <aside className="pre-release" aria-label="Pre-release">
      <strong>{version}</strong> Things may change.{' '}
      <a href={bugReportUrl(buildFacts(build, navigator.userAgent))} target="_blank" rel="noopener noreferrer">
        Report a problem
      </a>
    </aside>
  );
}
