import type { MouseEvent, ReactNode } from 'react';
import type { JourneyApp } from '../../journey/routes';
import { AppLauncher } from '../../journey/ui/AppLauncher';
import { AccountProductBoundary } from '../../auth/AccountManagementContext';

export interface AppShellProps {
  currentApp: JourneyApp;
  managementMenu?: ReactNode;
  statusRegion?: ReactNode;
  showLauncher?: boolean;
  children: ReactNode;
}

/** Moves focus past the launcher to the page's own main landmark, whichever screen rendered it. */
function skipToContent(event: MouseEvent<HTMLAnchorElement>) {
  const main = event.currentTarget.closest('.app-shell')?.querySelector<HTMLElement>('main');
  if (!main) return;
  event.preventDefault();
  if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
  main.focus();
}

export function AppShell({
  currentApp,
  managementMenu,
  statusRegion,
  showLauncher = true,
  children,
}: AppShellProps) {
  return (
    <div className="app-shell" data-testid="app-shell">
      {showLauncher ? <a className="ui-skip-link" href="#main" onClick={skipToContent}>본문으로 건너뛰기</a> : null}
      {showLauncher ? (
        <div className="app-shell__launcher-frame" data-testid="app-shell-launcher">
          <AppLauncher currentApp={currentApp} managementMenu={managementMenu} />
        </div>
      ) : null}
      {statusRegion}
      <AccountProductBoundary>{children}</AccountProductBoundary>
    </div>
  );
}
