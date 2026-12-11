import nextEnv from "@next/env";
const { loadEnvConfig } = nextEnv;
import { seed } from "../src/lib/mock.ts";
loadEnvConfig(process.cwd());
const dataset = process.env.FLEET_DATASET || "demo";
const response = await fetch(
  process.env.SUPABASE_URL + "/rest/v1/fleet_records?on_conflict=dataset,id",
  {
    method: "POST",
    headers: {
      apikey: process.env.SUPABASE_SECRET_KEY,
      Authorization: "Bearer " + process.env.SUPABASE_SECRET_KEY,
      "Content-Type": "application/json",
      Prefer: "resolution=ignore-duplicates",
    },
    body: JSON.stringify(
      seed().map((data) => ({ dataset, id: data.id, data })),
    ),
  },
);
if (!response.ok) throw new Error("Unable to seed fleet: " + response.status);
console.log("Fleet seed complete; existing records preserved.");
