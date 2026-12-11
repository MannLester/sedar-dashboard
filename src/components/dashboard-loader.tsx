"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import styles from "./dashboard-loader.module.css";

export function DashboardLoader({ opening = false }: { opening?: boolean }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (!opening) return;
    const timer = window.setTimeout(() => setVisible(false), 1400);
    return () => window.clearTimeout(timer);
  }, [opening]);

  if (!visible) return null;

  return (
    <div className={styles.screen} role="status" aria-label="Loading Sedar">
      <Image className={styles.logo} src="/images/sedar-logo.png" alt="" width={140} height={140} priority />
    </div>
  );
}
