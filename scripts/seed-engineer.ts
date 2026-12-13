import { loadEnvConfig } from "@next/env";
import { meterRowIdForEngine } from "../src/lib/mock";
import {
  displayMeterOf,
  pmsOdometer,
  nextDueHours,
} from "../src/engineer/utils/engineLog";
import {
  PMS_INTERVAL_HOURS,
  assignedVessels,
  createInitialEngineLogs,
  createInitialPmsChecklists,
  robReceivedByVessel,
} from "../src/engineer/data/chiefEngineerMockData";
loadEnvConfig(process.cwd());
async function main() {
  const headers = {
    apikey: process.env.SUPABASE_SECRET_KEY!,
    Authorization: "Bearer " + process.env.SUPABASE_SECRET_KEY,
    "Content-Type": "application/json",
    Prefer: "resolution=ignore-duplicates",
  };
  for (const dataset of ["demo", "test"]) {
    const fleet = await (
      await fetch(
        process.env.SUPABASE_URL +
          "/rest/v1/fleet_records?dataset=eq." +
          dataset +
          "&select=id,data",
        { headers },
      )
    ).json();
    const rows = assignedVessels.map((v) => {
      const boat = Number(v.id.replace("sedar-", ""));
      const logs = createInitialEngineLogs(v).map((log) => {
        const meterRow = meterRowIdForEngine(boat, log.engineId);
        const hours =
          fleet.find((r: { id: string }) => r.id === meterRow)?.data
            .hours || log.meterPrevious;
        return {
          ...log,
          meterPrevious: hours,
          meterCurrent: hours,
          lastDrydockMeter: hours - (log.meterPrevious - log.lastDrydockMeter),
        };
      });
      return {
        dataset,
        boat,
        data: {
          logs,
          checklists: createInitialPmsChecklists(v),
          reviewStatus: "draft",
          hydraulicOilAdded: 0,
          robReceived: robReceivedByVessel[v.id],
          signoff: null,
          history: [],
        },
      };
    });
    const r = await fetch(
      process.env.SUPABASE_URL +
        "/rest/v1/engineer_state?on_conflict=dataset,boat",
      { method: "POST", headers, body: JSON.stringify(rows) },
    );
    if (!r.ok) throw Error("Seed " + r.status);
    const existing = await (
      await fetch(
        process.env.SUPABASE_URL +
          "/rest/v1/engineer_state?dataset=eq." +
          dataset,
        { headers },
      )
    ).json();
    for (const row of existing) {
      const meters = row.data.logs.flatMap(
        (log: import("../src/engineer/types/engineLog").EngineLog) => {
          const id = meterRowIdForEngine(row.boat, log.engineId);
          const checks = row.data.checklists.filter(
            (c: import("../src/engineer/types/pmsChecklist").PMSChecklist) =>
              c.engineId === log.engineId,
          );
          if (!id || !checks.length) return [];
          return [
            {
              id,
              hours: displayMeterOf(log),
              next:
                displayMeterOf(log) +
                Math.min(
                  ...checks.map(
                    (
                      c: import("../src/engineer/types/pmsChecklist").PMSChecklist,
                    ) =>
                      nextDueHours(
                        PMS_INTERVAL_HOURS[c.interval],
                        c.completedOdometer,
                      ) - pmsOdometer(log),
                  ),
                ),
            },
          ];
        },
      );
      const sync = await fetch(
        process.env.SUPABASE_URL + "/rest/v1/rpc/save_engineer_state",
        {
          method: "POST",
          headers,
          body: JSON.stringify({
            p_dataset: dataset,
            p_boat: row.boat,
            p_revision: row.revision,
            p_data: row.data,
            p_meters: meters,
          }),
        },
      );
      if (!sync.ok) throw Error("Summary sync failed");
    }
    console.log("Engineering dataset ready:", dataset);
  }
}
main();
