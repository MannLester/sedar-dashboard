/** Saves one supporting photo or PDF for a repair request. */
export async function uploadSupport(boat: number, file: File): Promise<{ id: string; name: string }> {
  const upload = new FormData();
  upload.set("boat", String(boat)); upload.set("kind", "SJR"); upload.set("file", file);
  const response = await fetch("/api/requisition-files", { method: "POST", body: upload });
  if (!response.ok) throw new Error("File not saved");
  return response.json();
}
