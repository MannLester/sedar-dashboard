export async function saveAttachment(
  file: Blob,
  boat: number,
  section: string,
): Promise<string> {
  const form = new FormData();
  form.set("file", file);
  form.set("boat", String(boat));
  form.set("section", section);
  const response = await fetch("/api/attachments", {
    method: "POST",
    body: form,
  });
  if (!response.ok) throw new Error("Unable to upload attachment (maximum 3 MB).");
  return (await response.json()).id;
}
export async function openAttachment(id: string): Promise<Blob | undefined> {
  const response = await fetch(`/api/attachments?id=${encodeURIComponent(id)}`);
  if (!response.ok) throw new Error("File unavailable.");
  return response.blob();
}
