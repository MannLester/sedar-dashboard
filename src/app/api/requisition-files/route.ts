import { getAccess } from "@/lib/access";
import { dataset, supabase } from "@/lib/fleet-store";
import { mayAccess, mayEdit, vesselPath } from "@/lib/permissions";

const types = ["image/png", "image/jpeg", "image/webp", "application/pdf"];
export async function POST(request: Request) {
  try {
    const access = await getAccess();
    const form = await request.formData();
    const boat = Number(form.get("boat")), kind = String(form.get("kind"));
    const file = form.get("file");
    if (!access || access.id === "local-demo" || !Number.isInteger(boat) || boat < 1 || boat > 9 ||
        !mayAccess(access, vesselPath(access, boat, "requisitions")) ||
        !["SR", "SJR"].includes(kind) ||
        !mayEdit(access, access.assignedVessel ? "vessel-requisitions" : kind === "SR" ? "vessel-inventory" : "vessel-maintenance"))
      return new Response("Forbidden", { status: 403 });
    if (!(file instanceof File) || !types.includes(file.type) || file.size < 1 || file.size > 5000000)
      return new Response("Only images or PDFs up to 5 MB are allowed.", { status: 400 });
    const id = `${dataset()}/${boat}/requisitions/${crypto.randomUUID()}`;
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
    if (!Number.isInteger(boat) || !mayAccess(access, vesselPath(access, boat, "requisitions")))
      return new Response("Forbidden", { status: 403 });
    const rows = await (await supabase(`/rest/v1/vessel_requisitions?dataset=eq.${encodeURIComponent(dataset())}&boat=eq.${boat}&select=data`)).json() as { data: { attachments?: { id: string }[] } }[];
    if (!rows.some((row) => row.data.attachments?.some((file) => file.id === id)))
      return new Response("Unavailable", { status: 404 });
    const file = await supabase(`/storage/v1/object/requisition-support/${id}`);
    return new Response(file.body, { headers: { "Content-Type": file.headers.get("Content-Type") || "application/octet-stream", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch { return new Response("File unavailable.", { status: 503 }); }
}
