import type { ReactNode } from 'react';
import { statusTone, type StatusTone } from '@/lib/status-tone';
import styles from './status-badge.module.css';
/** Shared status presentation. Pass untranslated status keys and optional translated content. */
export function StatusBadge({ status, tone, children, className = '' }: { status: string; tone?: StatusTone; children?: ReactNode; className?: string }) {
  return <span className={`${styles.badge} ${className}`} data-sedar-status data-status={status} data-tone={tone || statusTone(status)}><span className={styles.dot} aria-hidden="true"/>{children ?? status}</span>;
}
