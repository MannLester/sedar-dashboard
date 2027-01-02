import { redirect } from "next/navigation";
/** The Documents Manager used to have a separate list here. Everyone now works on the same documents. */
export default function Page() { redirect("/documents"); }
