import { getAccess } from "@/lib/access";
import { isBoat } from "@/lib/boats";
import { mayEdit, ownBoat, sectionKey } from "@/lib/permissions";
import { dataset, supabase } from "@/lib/fleet-store";
import { loadFleet } from "@/app/fleet-actions";
export async function POST(request: Request) {
  try {
    const access = await getAccess();
    if (!access) return new Response("Forbidden", { status: 403 });
    const form = await request.formData(),
      file = form.get("file"),
      boat = Number(form.get("boat")),
      section = String(form.get("section"));
    const allowedTypes = [
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/gif",
      // Safety drill evidence may be a PDF report as well as a photo.
      ...(section === "drills" || section === "oil" ? ["application/pdf"] : []),
    ];
    if (
      !["documents", "crew", "engineer", "drills", "oil"].includes(section) ||
      !mayEdit(access, section === "engineer" ? "engineer-pms" : sectionKey(section)) ||
      (access.assignedVessel && boat !== ownBoat(access))
    )
      return new Response("Forbidden", { status: 403 });
    if (
      !(file instanceof File) ||
      file.size > 3000000 ||
      !allowedTypes.includes(file.type) ||
      !isBoat(boat)
    )
      return new Response("Invalid image", { status: 400 });
    const id = `${dataset()}/${boat}/${crypto.randomUUID()}`;
    await supabase(`/storage/v1/object/fleet-certificates/${id}`, {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file,
    });
    return Response.json({ id });
  } catch {
    return new Response("Upload failed. Try again.", { status: 503 });
  }
}
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("id");
    if (
      !id ||
      !(await loadFleet()).some((r) => r.data.attachments?.includes(id)) && !await engineeringPhoto(id)
    )
      return new Response("Unavailable", { status: 404 });
    const file = await supabase(`/storage/v1/object/fleet-certificates/${id}`);
    return new Response(file.body, {
      headers: {
        "Content-Type":
          file.headers.get("Content-Type") || "application/octet-stream",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return new Response("File unavailable", { status: 503 });
  }
}

async function engineeringPhoto(id:string){const access=await getAccess();if(!access||!["engineer-pms","engineer-history","vessel-maintenance"].some(key=>access.developer||access.permissions[key as keyof typeof access.permissions].allowAccess))return false;if(access.assignedVessel && !id.startsWith(`${dataset()}/${ownBoat(access)}/`))return false;const rows=await(await supabase(`/rest/v1/engineer_state?dataset=eq.${encodeURIComponent(dataset())}${access.assignedVessel ? `&boat=eq.${ownBoat(access)}` : ""}&select=data`)).json();return rows.some((row:{data:unknown})=>JSON.stringify(row.data).includes(encodeURIComponent(id)));}
