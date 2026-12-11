import { test } from "@playwright/test";
test("fleet batches reject stale edits and roll back atomically", async () => {
  const headers = {
    apikey: process.env.SUPABASE_SECRET_KEY!,
    Authorization: "Bearer " + process.env.SUPABASE_SECRET_KEY,
    "Content-Type": "application/json",
  };
  const base = process.env.SUPABASE_URL + "/rest/v1/";
  const dataset = "backend-verification-" + Date.now();
  const row = {
    dataset,
    id: "test",
    data: {
      id: "test",
      boat: 1,
      section: "consumables",
      quantity: 10,
      name: "Test",
      history: [],
    },
    revision: 1,
  };
  try {
    let r = await fetch(base + "fleet_records", {
      method: "POST",
      headers,
      body: JSON.stringify(row),
    });
    if (!r.ok) throw Error("create " + r.status);
    const send = (changes: unknown) =>
      fetch(base + "rpc/save_fleet_batch", {
        method: "POST",
        headers,
        body: JSON.stringify({ p_dataset: dataset, changes }),
      });
    r = await send([
      { id: "test", revision: 1, data: { ...row.data, quantity: 9 } },
    ]);
    if (!r.ok) throw Error("save " + r.status);
    r = await send([
      { id: "test", revision: 1, data: { ...row.data, quantity: 1 } },
    ]);
    if (r.ok) throw Error("Stale update accepted");
    r = await send([
      { id: "test", revision: 2, data: { ...row.data, quantity: 8 } },
      { id: "missing", revision: 1, data: row.data },
    ]);
    if (r.ok) throw Error("Invalid batch accepted");
    const rows = await (
      await fetch(base + "fleet_records?dataset=eq." + dataset, { headers })
    ).json();
    if (rows[0].data.quantity !== 9 || rows[0].revision !== 2)
      throw Error("Rollback failed");
  } finally {
    await fetch(base + "fleet_records?dataset=eq." + dataset, {
      method: "DELETE",
      headers,
    });
  }
});
