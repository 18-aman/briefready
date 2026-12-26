import { test, expect } from "@playwright/test";

test("Hindi request, Hinglish correction, selective approval and deferred work", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "हिन्दी उदाहरण" }).click();
  await page.getByRole("button", { name: "Analyse Request" }).click();
  await page
    .getByRole("button", { name: /Reply Loop/ })
    .first()
    .click();
  await page.getByText("Try a conflicting reply with extra work").click();
  await page.getByRole("button", { name: "Reconcile Reply" }).click();
  const proposals = page.getByTestId("proposal");
  await expect(proposals).toHaveCount(3);
  const pages = proposals.filter({ hasText: "Page count" });
  await expect(pages).toContainText("पाँच");
  await expect(pages).toContainText("Ab teen pages karo");
  await expect(pages).toContainText("Conflict");
  const apply = page.getByRole("button", { name: "Apply decisions" });
  await expect(apply).toBeDisabled();
  await pages.getByText("Keep current").click();
  await proposals.filter({ hasText: "Stripe" }).getByText("Ask client").click();
  await proposals
    .filter({ hasText: "Dashboard" })
    .getByText("Client approved")
    .click();
  await apply.click();
  await expect(page.getByLabel("Pending client questions")).toHaveValue(
    /payments/,
  );
  await page.getByRole("button", { name: /Edit & Copy/ }).click();
  const labels = await page
    .getByLabel("Confirmed Deliverables item")
    .evaluateAll((nodes) =>
      nodes.map((n) => (n as HTMLTextAreaElement).value).join(" "),
    );
  expect(labels).toMatch(/Five pages/);
  expect(labels).toMatch(/Dashboard/);
  expect(labels).not.toMatch(/Stripe|Three pages/);
});
