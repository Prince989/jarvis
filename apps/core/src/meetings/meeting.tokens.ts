import { DEPARTMENT_IDS, type QuotaSnapshot } from '@jarvis/shared';

export const MEETING_RUNTIME_DIR = Symbol('MEETING_RUNTIME_DIR');

export const QUOTA_SNAPSHOT_PROVIDER = Symbol('QUOTA_SNAPSHOT_PROVIDER');

export type QuotaSnapshotProvider = () => Promise<readonly QuotaSnapshot[]> | readonly QuotaSnapshot[];

export function healthyMeetingSnapshots(now = new Date().toISOString()): readonly QuotaSnapshot[] {
  const windows = ['5h', 'weekly'] as const;
  const snapshots: QuotaSnapshot[] = [];
  for (const departmentId of DEPARTMENT_IDS) {
    for (const windowKind of windows) {
      snapshots.push({
        departmentId,
        windowKind,
        limit: 100,
        used: 0,
        capturedAt: now,
        resetsAt: now,
      });
    }
  }
  return snapshots;
}
