export type DemoRole = "VESSEL_CREW" | "SHORE_ADMIN";
export type Engine = { id: string; name: string; hours: number };
export type PmsTask = { id: string; name: string; engineId?: string; intervalHours?: number; dueHours?: number; dueDate?: string; lastCompleted?: string };
export type Completion = { id: string; taskId: string; date: string; logger: string; hours?: number; remarks: string };
export type DemoRequisition = { id: string; kind: "SR" | "SJR"; title: string; requester: string; date: string; priority: string; remarks: string; lines: { name: string; quantity: number; unit: string }[]; status: "Pending Approval" };
export type DemoDocument = { id: string; name: string; expires: string; status: "Valid" | "Expiring Soon" };
export type DemoCrew = { id: string; name: string; rank: string; status: "Onboard" | "Shore Leave" };
export type DemoStock = { id: string; name: string; sku: string; quantity: number; minimum: number; unit: string };
export type Sedar1Data = {
  vessel: { id: "sedar-1"; name: string; officialNo: string; callSign: string; yearBuilt: number; homePort: string; type: string; engines: string; bollardPull: string };
  engines: Engine[]; tasks: PmsTask[]; completions: Completion[]; requisitions: DemoRequisition[];
  documents: DemoDocument[]; crew: DemoCrew[]; inventory: DemoStock[];
};

export const sedar1Seed: Sedar1Data = {
  vessel: { id: "sedar-1", name: "M/TUG Sedar 1", officialNo: "PH-000451", callSign: "DUA-451", yearBuilt: 2008, homePort: "Batangas Port", type: "Harbor tug · Twin Z-drive", engines: "2 × Yanmar 6EY26W", bollardPull: "42.0 Tons" },
  engines: [
    { id: "port", name: "Main Engine (Port)", hours: 14460 },
    { id: "starboard", name: "Main Engine (Starboard)", hours: 14435 },
    { id: "aux1", name: "Aux Generator #1", hours: 8120 },
    { id: "aux2", name: "Aux Generator #2", hours: 7980 },
  ],
  tasks: [
    { id: "pms-01", name: "Port main engine lube oil and filter change", engineId: "port", intervalHours: 250, dueHours: 14500, lastCompleted: "2026-11-18" },
    { id: "pms-02", name: "Starboard main engine fuel filter inspection", engineId: "starboard", intervalHours: 250, dueHours: 14500, lastCompleted: "2026-11-16" },
    { id: "pms-03", name: "Aux generator #1 cooling circuit check", engineId: "aux1", intervalHours: 100, dueHours: 8200, lastCompleted: "2026-11-30" },
    { id: "pms-04", name: "Aux generator #2 alternator inspection", engineId: "aux2", intervalHours: 100, dueHours: 8000, lastCompleted: "2026-11-27" },
    { id: "pms-05", name: "Twin Z-drive hydraulic oil sampling", dueDate: "2026-12-20", lastCompleted: "2026-09-20" },
    { id: "pms-06", name: "Fire pump functional test", dueDate: "2026-12-18", lastCompleted: "2026-11-18" },
    { id: "pms-07", name: "Towing winch brake inspection", dueDate: "2026-12-22", lastCompleted: "2026-11-22" },
    { id: "pms-08", name: "Bilge alarm and float switch test", dueDate: "2026-12-27", lastCompleted: "2026-11-27" },
  ],
  completions: [
    { id: "log-01", taskId: "pms-01", date: "2026-11-18", logger: "C/E Roberto Santos", hours: 14250, remarks: "Oil and filters replaced; pressure normal." },
    { id: "log-02", taskId: "pms-05", date: "2026-09-20", logger: "C/E Roberto Santos", remarks: "Samples drawn and sent for analysis." },
    { id: "log-03", taskId: "pms-06", date: "2026-11-18", logger: "2/E Marco Reyes", remarks: "Pump started, flow and pressure verified." },
  ],
  requisitions: [
    { id: "SR-2026-001", kind: "SR", title: "Main engine filter replenishment", requester: "C/E Roberto Santos", date: "2026-12-10", priority: "Routine", remarks: "Restore minimum onboard spares.", lines: [{ name: "Yanmar fuel filter", quantity: 6, unit: "pcs" }], status: "Pending Approval" },
    { id: "SJR-2026-001", kind: "SJR", title: "Port Z-drive seal inspection", requester: "C/E Roberto Santos", date: "2026-12-11", priority: "Urgent", remarks: "Check observed seepage at port steering unit.", lines: [{ name: "Inspect port Z-drive seal", quantity: 4, unit: "hrs" }], status: "Pending Approval" },
  ],
  documents: [
    { id: "doc-01", name: "Certificate of Registry", expires: "2027-06-30", status: "Valid" },
    { id: "doc-02", name: "Safety Equipment Certificate", expires: "2027-03-15", status: "Valid" },
    { id: "doc-03", name: "Towing Gear Inspection Certificate", expires: "2026-12-28", status: "Expiring Soon" },
    { id: "doc-04", name: "Radio Station License", expires: "2027-08-10", status: "Valid" },
  ],
  crew: [
    { id: "crew-01", name: "Roberto Santos", rank: "Chief Engineer", status: "Onboard" },
    { id: "crew-02", name: "Marco Reyes", rank: "Second Engineer", status: "Onboard" },
    { id: "crew-03", name: "Antonio Cruz", rank: "Master", status: "Onboard" },
    { id: "crew-04", name: "Jose Mendoza", rank: "Deck Officer", status: "Onboard" },
    { id: "crew-05", name: "Luis Navarro", rank: "Able Seafarer", status: "Shore Leave" },
  ],
  inventory: [
    { id: "stock-01", name: "Yanmar fuel filter", sku: "YN-FL-26", quantity: 2, minimum: 6, unit: "pcs" },
    { id: "stock-02", name: "15W-40 marine lube oil", sku: "LO-1540", quantity: 1, minimum: 4, unit: "drums" },
    { id: "stock-03", name: "Z-drive hydraulic filter", sku: "ZD-HF-01", quantity: 8, minimum: 4, unit: "pcs" },
    { id: "stock-04", name: "Towing line", sku: "TL-064", quantity: 120, minimum: 100, unit: "m" },
  ],
};
