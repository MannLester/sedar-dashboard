import { getAccess } from "@/lib/access";
import { loadToSign } from "@/app/requisition-actions";
import { isBoat } from "@/lib/boats";
import { dataset, supabase } from "@/lib/fleet-store";
import { mayAccess, mayEdit, vesselPath, type Access } from "@/lib/permissions";

const types = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
/** The office checks deliveries from the Inventory inbox, without access to the boat's own pages. */
const officeInbox = (access: Access) => !access.assignedVessel && access.inventoryProfile === "inventory-manager" && mayAccess(access, "/inventory");
export async function POST(request: Request) {
  try {
    const access = await getAccess();
    const form = await request.formData();
    const boat = Number(form.get("boat")), kind = String(form.get("kind"));
    const file = form.get("file");
    if (!access || access.id === "local-demo" || !isBoat(boat) ||
        !mayAccess(access, vesselPath(access, boat, "requisitions")) ||
        !["SR", "SJR"].includes(kind) ||
        !mayEdit(access, access.assignedVessel ? "vessel-requisitions" : kind === "SR" ? "vessel-inventory" : "vessel-maintenance"))
      return new Response("Forbidden", { status: 403 });
    if (!(file instanceof File) || !types.includes(file.type) || file.size < 1 || file.size > 5000000)
      return new Response("Only images or PDFs up to 5 MB are allowed.", { status: 400 });
    const delivery = form.get("purpose") === "delivery";
    if (delivery && !file.type.startsWith("image/")) return new Response("Delivery evidence must be a photo.", { status: 400 });
    const id = `${dataset()}/${boat}/requisitions/${delivery ? "delivery-" : ""}${crypto.randomUUID()}`;
    await supabase(`/storage/v1/object/requisition-support/${id}`, {
      method: "POST", headers: { "Content-Type": file.type }, body: file,
    });
    return Response.json({ id, name: file.name.slice(0, 250) });
  } catch { return new Response("Unable to upload supporting file.", { status: 503 }); }
}

export async function GET(request: Request) {
  try {
    const access = await getAccess();
    const id = new URL(request.url).searchParams.get("id");
    if (!access || !id || !id.startsWith(`${dataset()}/`)) return new Response("Unavailable", { status: 404 });
    const boat = Number(id.split("/")[1]);
    const viewer = Number.isInteger(boat) && mayAccess(access, vesselPath(access, boat, "requisitions"));
    if (!Number.isInteger(boat)) return new Response("Forbidden", { status: 403 });
    // Someone asked to sign a repair may see its photos, even without access to that boat's pages.
    if (!viewer && (await loadToSign()).rows.some((row) => row.boat === boat && row.data.attachments?.some((file) => file.id === id))) return await fileResponse(id);
    if (!viewer && !officeInbox(access)) return new Response("Forbidden", { status: 403 });
    const rows = await (await supabase(`/rest/v1/vessel_requisitions?dataset=eq.${encodeURIComponent(dataset())}&boat=eq.${boat}${officeInbox(access) ? "&kind=eq.SR" : ""}&select=data`)).json() as { data: { attachments?: { id: string }[]; delivery?: { items: Record<string, { photo?: string; past?: { photo?: string }[] }> } } }[];
    if (!rows.some((row) => row.data.attachments?.some((file) => file.id === id) || Object.values(row.data.delivery?.items || {}).some((item) => item.photo === id || item.past?.some((round) => round.photo === id))))
      return new Response("Unavailable", { status: 404 });
    return await fileResponse(id);
  } catch { return new Response("File unavailable.", { status: 503 }); }
}
async function fileResponse(id: string) {
  const file = await supabase(`/storage/v1/object/requisition-support/${id}`);
  return new Response(file.body, { headers: { "Content-Type": file.headers.get("Content-Type") || "application/octet-stream", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
