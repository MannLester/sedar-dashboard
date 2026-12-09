"use client";

import { VesselRecordWorkspace, type VesselRecordWorkspaceProps } from "./vessel-record-workspace";

export function VesselDocuments(props: Omit<VesselRecordWorkspaceProps, "mode" | "onMove">) {
  return <VesselRecordWorkspace {...props} mode="documents" />;
}
