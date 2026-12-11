"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import styles from "./dashboard-loader.module.css";

export function DashboardLoader({ opening = false }: { opening?: boolean }) {
  const [visible, setVisible] = useState(true);
  const alreadyShown = useSyncExternalStore(
    () => () => {},
    () => window.sessionStorage.getItem("sedar-opening-shown") === "true",
    () => false,
  );

  useEffect(() => {
    if (!opening || alreadyShown) return;
    // One opening animation per browser tab, not on each dashboard navigation.
    window.sessionStorage.setItem("sedar-opening-shown", "true");
    const timer = window.setTimeout(() => setVisible(false), 1400);
    return () => window.clearTimeout(timer);
  }, [opening, alreadyShown]);

  if (!visible || alreadyShown) return null;

  return (
    <div className={styles.screen} role="status" aria-label="Loading Sedar">
      <Image className={styles.logo} src="/images/sedar-logo.png" alt="" width={140} height={140} priority />
    </div>
  );
}
