import { redirect } from "next/navigation";
/** Only the administrator adds accounts. */
export default function Page() { redirect("/login"); }
