"use client";
import { useCallback, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAccess } from "./access-provider";
import { CaptainRepairForm, CaptainSupplyForm } from "./captain-request-forms";
import { JobRequisitionForm } from "./job-requisition-form";
import { MaterialRequisitionForm } from "./material-requisition-form";

/** The boat's account answers plain questions. The office fills in the official form itself. */
export function NewRequisitionScreen({ boat }: { boat: number }) {
  const params = useSearchParams(), access = useAccess();
  // Next.js keeps a page it left in memory. A request that was sent must not come back filled in and signed.
  const [sent, setSent] = useState(0);
  const onSent = useCallback(() => setSent((count) => count + 1), []);
  const key = `${params}:${sent}`, repair = params.get("type") === "SJR";
  if (access.assignedVessel) return repair ? <CaptainRepairForm key={key} boat={boat} onSent={onSent} /> : <CaptainSupplyForm key={key} boat={boat} onSent={onSent} prefill={params.getAll("item")} />;
  return repair ? <JobRequisitionForm key={key} boat={boat} onSent={onSent} /> : <MaterialRequisitionForm key={key} onSent={onSent} boat={boat} prefill={params.getAll("item")} />;
}
