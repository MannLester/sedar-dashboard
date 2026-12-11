import "server-only";
export const dataset = () => process.env.FLEET_DATASET || "demo";
export async function supabase(path: string, init?: RequestInit) {
  const key = process.env.SUPABASE_SECRET_KEY!;
  const response = await fetch(process.env.SUPABASE_URL + path, {
    ...init,
    cache: "no-store",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      ...init?.headers,
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw new Error("Unable to save or load fleet data. Reload and try again.");
  return response;
}
