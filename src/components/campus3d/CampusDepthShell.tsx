import type { ReactNode } from 'react';
import './campus3d.css';

/** Optional surface wrapper for existing dashboard and order content.
 * No transform, event handler, new provider, authorization change or data store. */
export function CampusDepthShell({ children }: { children: ReactNode }) {
  return <div className="campus-depth-surface">{children}</div>;
}
