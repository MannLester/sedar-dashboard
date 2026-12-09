"use client";

import { VesselRecordWorkspace, type VesselRecordWorkspaceProps } from "./vessel-record-workspace";

export function VesselCrew(props: Omit<VesselRecordWorkspaceProps, "mode">) {
  return <VesselRecordWorkspace {...props} mode="crew" />;
}
