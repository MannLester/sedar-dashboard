import { test, expect, database } from "./fixtures";
import { createSessionToken, SESSION_COOKIE } from "../src/lib/auth-crypto";
import { defaultPermissions } from "../src/lib/permissions";

test("ordinary users cannot open developer dashboard", async ({page}) => {
 await page.goto("/dev"); await expect(page).toHaveURL(/\/boats$/);
});

test("saved permissions persist and restrict an active user", async ({page,context,baseURL,testAccount,browser}) => {
 const [developer] = await database("?email=eq.devgods%40admin.com&select=id,email");
 await context.addCookies([{name:SESSION_COOKIE,value:createSessionToken(developer,process.env.SESSION_SECRET!),url:baseURL!,httpOnly:true}]);
 const memberContext = await browser.newContext();
 await memberContext.addCookies([{name:SESSION_COOKIE,value:createSessionToken(testAccount,process.env.SESSION_SECRET!),url:baseURL!,httpOnly:true}]);
 const member = await memberContext.newPage();
 try {
  await page.goto("/dev"); await expect(page.getByRole("heading",{name:"User permissions",exact:true})).toBeVisible();
  await page.getByRole("button",{name:new RegExp(testAccount.email.replaceAll(".","\\."))}).click();
  const access=page.getByRole("switch",{name:/^Sidebar destinations: Reports .* Allow Access$/});
  await access.click(); await expect(page.getByRole("main").getByRole("status")).toHaveText("Permissions saved");
  await page.reload(); await page.getByRole("button",{name:new RegExp(testAccount.email.replaceAll(".","\\."))}).click();
  await expect(access).toHaveAttribute("aria-checked","false");
  await member.goto(baseURL+"/reports"); await expect(member).toHaveURL(baseURL+"/boats");
  await expect(member.getByRole("navigation",{name:"Main navigation",exact:true}).getByRole("link",{name:"Reports",exact:true})).toHaveCount(0);
  const edit=page.getByRole("switch",{name:/^Vessel tabs.*Documents .* Allow Edits$/});
  await member.goto(baseURL+"/boats/1/documents");
  await expect(member.getByRole("button",{name:"Add a document",exact:true})).toBeEnabled();
  await edit.click();await expect(page.getByRole("main").getByRole("status")).toHaveText("Permissions saved");
  await member.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(member.getByRole("button",{name:"Add a document",exact:true})).toBeDisabled();
  await member.getByRole("searchbox").first().fill("Fire");
  const documents=page.getByRole("switch",{name:/^Vessel tabs.*Documents .* Allow Access$/});
  await documents.click(); await expect(page.getByRole("main").getByRole("status")).toHaveText("Permissions saved");
  await expect(edit).toBeDisabled();
  await member.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(member).toHaveURL(baseURL+"/boats");
  await member.goto(baseURL+"/boats/1/documents"); await expect(member).toHaveURL(baseURL+"/boats");
  const none=defaultPermissions(); for(const value of Object.values(none)) { value.allowAccess=false; value.allowEdits=false; }
  await database("?id=eq."+testAccount.id,{method:"PATCH",body:JSON.stringify({permissions:none})});
  await member.goto(baseURL+"/boats"); await expect(member).toHaveURL(/\/access-pending$/);
  await expect(member.getByRole("button",{name:"Sign out",exact:true})).toBeVisible();
  await page.getByRole("button",{name:/devgods@admin.com/}).click();
  for(const toggle of await page.getByRole("switch").all()) await expect(toggle).toBeDisabled();
 } finally { await database("?id=eq."+testAccount.id,{method:"PATCH",body:JSON.stringify({permissions:defaultPermissions(true)})}); await memberContext.close(); }
});
