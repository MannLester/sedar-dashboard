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

/** Phone photos are often larger than the 3 MB the server accepts, so they are resized before upload. */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) throw new Error("Choose a photo.");
  if (file.size <= 1_000_000 && ["image/png", "image/jpeg", "image/webp", "image/gif"].includes(file.type)) return file;
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!photo) throw new Error("This photo cannot be read.");
  return new File([photo], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}
export const attachmentUrl = (id: string) => `/api/attachments?id=${encodeURIComponent(id)}`;
