/**
 * Light-mode loading skeleton shaped like the ERP shell (navy rail, white
 * workspace cards). The route's Suspense fallback renders it before hydration
 * and the dashboard renders it while fleet data loads, so opening or changing
 * a screen never shows a blank canvas. Pure markup: safe to render from both
 * the server and the client, with no event handlers.
 */
export function ShellSkeleton({ exiting = false }: { exiting?: boolean }) {
  const navItems = [118, 132, 104, 126, 112, 120];
  return (
    <div
      className={`shell-skeleton${exiting ? " shell-skeleton-exit" : ""}`}
      role="status"
    >
      <span className="load-announcer">Loading Sedar workspace</span>
      <div className="shell-skeleton-rail" aria-hidden="true">
        <div className="sk-brand">
          <span className="sk-block sk-logo" />
          <span className="sk-block sk-brand-name" />
        </div>
        <div className="sk-nav">
          <span className="sk-block sk-section" />
          {navItems.map((width) => (
            <span className="sk-nav-item" key={width}>
              <span className="sk-block sk-icon" />
              <span className="sk-block sk-line" style={{ width }} />
            </span>
          ))}
        </div>
      </div>
      <div className="shell-skeleton-workspace" aria-hidden="true">
        <div className="sk-topbar">
          <div className="sk-crumbs">
            <span className="sk-block sk-crumb" />
            <span className="sk-block sk-crumb-sep" />
            <span className="sk-block sk-crumb" />
            <span className="sk-block sk-crumb-sep" />
            <span className="sk-block sk-crumb wide" />
          </div>
          <span className="sk-block sk-bell" />
        </div>
        <div className="sk-page">
          <span className="sk-block sk-eyebrow" />
          <span className="sk-block sk-title" />
          <span className="sk-block sk-subtitle" />
          <div className="sk-kpis">
            {[0, 1, 2, 3].map((index) => (
              <div className="sk-card" key={index}>
                <span className="sk-block sk-card-label" />
                <span className="sk-block sk-card-value" />
                <span className="sk-block sk-card-foot" />
              </div>
            ))}
          </div>
          <div className="sk-panel">
            {[0, 1, 2, 3, 4].map((index) => (
              <span className="sk-block sk-row" key={index} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
