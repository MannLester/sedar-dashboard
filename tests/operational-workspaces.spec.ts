import { test, expect } from "./fixtures";
test("vessel views are read only and records open dedicated workspaces", async ({
  page,
}) => {
  await page.goto("/boats/1/documents");
  await expect(
    page.getByRole("heading", { name: "Documents", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add a document", exact: true }),
  ).toBeHidden();
  await page
    .getByRole("button", { name: /Fire extinguisher service certificate/ })
    .click();
  await expect(page).toHaveURL(/documents\?boat=1&record=/);
  await expect(
    page.getByRole("button", { name: "Upload new copy", exact: true }),
  ).toBeVisible();
});
test("approved Chief Engineer pages retain vessel context and show routines", async ({
  page,
}) => {
  await page.goto("/chief-engineer/pms?vessel=sedar-2");
  await expect(
    page.getByRole("heading", { name: "PMS Console", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".engineer-workspace")).toContainText(
    "M/TUG SEDAR 2",
  );
  await page
    .getByRole("button", { name: /Start Checklist/ })
    .first()
    .click();
  await expect(page).toHaveURL(/pms\/execute/);
  await expect(
    page.getByRole("button", { name: /Review Summary/ }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: /Review Summary/ }),
  ).toBeVisible();
});

test("PMS checklist can be reviewed downloaded and signed with retained history", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto("/chief-engineer/pms?vessel=sedar-3");
  await page
    .getByRole("button", { name: /Start Checklist/ })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Done", exact: true }).first(),
  ).toBeVisible();
  for (const button of await page
    .getByRole("button", { name: "Done", exact: true })
    .all())
    await button.click();
  await page.getByRole("button", { name: /Review Summary/ }).click();
  await page
    .getByLabel("Prepared by (duty engineer)")
    .selectOption({ index: 1 });
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download PMS Report (PDF)", exact: true })
    .click();
  await downloaded;
  await page
    .getByRole("button", { name: "Confirm & Sign-Off", exact: true })
    .click();
  await page.locator(".signoff-pin-input").fill("1234");
  await page
    .getByRole("button", { name: "Confirm & Submit", exact: true })
    .click();
  await expect
    .poll(async () => {
      const r = await page.request.get("/api/engineer?boat=3");
      return (await r.json()).data.history.length;
    }, {timeout:20000})
    .toBeGreaterThan(0);
  await page.goto("/chief-engineer/pms/history/main-engine?vessel=sedar-3");
  await expect(page.locator("details")).not.toHaveCount(0);
});

test('engineering API rejects unauthorized sign-off and stale snapshots',async({page})=>{
 const row=await(await page.request.get('/api/engineer?boat=4')).json();const data=structuredClone(row.data);const c=data.checklists[0];c.isDone=true;c.tasks=c.tasks.map((t:object)=>({...t,condition:'done'}));
 const denied=await page.request.put('/api/engineer?boat=4',{data:{data,revision:row.revision,pin:'0000',approval:{preparedBy:'Duty Engineer',verifiedBy:'Chief Engineer'}}});expect(denied.status()).toBe(403);
 const stale=await page.request.put('/api/engineer?boat=4',{data:{data:row.data,revision:row.revision-1}});expect(stale.status()).toBe(409);
});
