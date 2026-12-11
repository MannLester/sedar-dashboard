import {assignedVessels,createInitialEngineLogs,createInitialPmsChecklists,robReceivedByVessel} from "../src/engineer/data/chiefEngineerMockData";
import { test as base, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { createSessionToken, hashPassword, SESSION_COOKIE } from "../src/lib/auth-crypto";
import { seed } from "../src/lib/mock";
import { defaultPermissions } from "../src/lib/permissions";
export async function database(query: string, init?: RequestInit) {
 const response = await fetch(process.env.SUPABASE_URL + "/rest/v1/demo_accounts" + query, { ...init, headers: { apikey: process.env.SUPABASE_SECRET_KEY!, Authorization: "Bearer " + process.env.SUPABASE_SECRET_KEY, "Content-Type": "application/json", Prefer: "return=representation" } });
 if (!response.ok) throw new Error("Test database operation failed: " + response.status);
 return response.status === 204 ? [] : response.json();
}
export const test = base.extend<object, { testAccount: { id: string; email: string } }>({
 testAccount: [async ({}, runTest) => {
   const id = randomUUID(), email = "fleet-test-" + id + "@example.com";
   await database("", { method: "POST", body: JSON.stringify({ id, email, password_hash: await hashPassword("password"), permissions: defaultPermissions(true) }) });
   try { await runTest({id,email}); } finally { await database("?id=eq."+id, {method:"DELETE"}); }
 }, {scope:"worker"}],
 page: async ({page,context,baseURL,testAccount},runTest) => {
   await replaceTestFleet(seed());
   const headers={apikey:process.env.SUPABASE_SECRET_KEY!,Authorization:"Bearer "+process.env.SUPABASE_SECRET_KEY,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates"};
   const reset=await fetch(process.env.SUPABASE_URL+"/rest/v1/engineer_state?on_conflict=dataset,boat",{method:"POST",headers,body:JSON.stringify(assignedVessels.map(v=>({dataset:"test",boat:Number(v.id.replace("sedar-","")),revision:1,data:{logs:createInitialEngineLogs(v),checklists:createInitialPmsChecklists(v),reviewStatus:"draft",hydraulicOilAdded:0,robReceived:robReceivedByVessel[v.id],signoff:null,history:[]}})))});
   if(!reset.ok)throw new Error("Unable to reset engineering test data");
   await context.addCookies([{ name: SESSION_COOKIE, value: createSessionToken(testAccount, process.env.SESSION_SECRET!), url: baseURL!, httpOnly:true, sameSite:"Lax" }]);
   await runTest(page);
 },
});
export { expect };

export async function replaceTestFleet(records: ReturnType<typeof seed>) {
 const headers={apikey:process.env.SUPABASE_SECRET_KEY!,Authorization:"Bearer "+process.env.SUPABASE_SECRET_KEY,"Content-Type":"application/json"};
 const url=process.env.SUPABASE_URL+"/rest/v1/fleet_records";
 const removed=await fetch(url+"?dataset=eq.test",{method:"DELETE",headers});if(!removed.ok)throw new Error("Test cleanup failed");
 if(records.length){const r=await fetch(url,{method:"POST",headers,body:JSON.stringify(records.map(data=>({dataset:"test",id:data.id,data,revision:1})))});if(!r.ok)throw new Error("Test setup failed");}
}
