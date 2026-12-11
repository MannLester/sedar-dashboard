export let approvalPin = "";
export let approval: { preparedBy: string; verifiedBy: string } | null = null;
export function authorizeEngineer(
  pin: string,
  details?: { preparedBy: string; verifiedBy: string },
) {
  approvalPin = pin;
  approval = details || null;
}
export async function engineerRequest(boat: number, body?: unknown) {
  const sentPin = approvalPin;
  const response = await fetch(`/api/engineer?boat=${boat}`, {
    method: body ? "PUT" : "GET",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: body
      ? JSON.stringify({ ...(body as object), pin: sentPin, approval })
      : undefined,
  });
  if (!response.ok) throw new Error(await response.text());
  const result = await response.json();
  return result;
}
