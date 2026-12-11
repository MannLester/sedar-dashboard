import { getAccess } from "@/lib/access";
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
};
export async function GET() {
  try {
    return Response.json(await getAccess(), { headers });
  } catch {
    return Response.json(
      { error: "Unable to check permissions." },
      { status: 503, headers },
    );
  }
}
