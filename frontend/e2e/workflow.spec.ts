import { expect, test } from "@playwright/test";

test.describe("BriefReady workflow", () => {
  test("mask, analyse, brief and reply loop on the cafe sample", async ({
    page,
    context,
  }) => {
    await context
      .grantPermissions(["clipboard-read", "clipboard-write"])
      .catch(() => {});
    await page.goto("/");

    // Step 1: masking sample -> email, phone and URL are masked locally
    await page
      .getByRole("button", { name: "Sample with email/phone/URL" })
      .click();
    const masked = page.locator("#approved-masked-text");
    await expect(masked).toHaveValue(/\[EMAIL_1\]/);
    await expect(masked).toHaveValue(/\[PHONE_1\]/);
    await expect(masked).toHaveValue(/\[URL_1\]/);
    await expect(masked).not.toHaveValue(/98765/);
    await expect(page.getByText("Detected & masked items (3)")).toBeVisible();
    if (process.env.E2E_SCREENSHOTS) {
      await page.screenshot({
        path: `${process.env.E2E_SCREENSHOTS}/1-mask-${test.info().project.name}.png`,
        fullPage: true,
      });
    }

    // Step 2: analyse -> readiness check and decisions
    await page.getByRole("button", { name: "Analyse Request" }).click();
    await expect(page.getByText("Clarification needed")).toBeVisible();
    const table = page.locator("table");
    await expect(
      table.getByRole("row", { name: /Booking method/ }),
    ).toContainText("Unclear");
    await expect(table.getByText("“a way to book tables”")).toBeVisible();
    await expect(table.getByText("“No online payments.”")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Decision Dependency Map" }),
    ).toBeVisible();
    if (process.env.E2E_SCREENSHOTS) {
      await page.screenshot({
        path: `${process.env.E2E_SCREENSHOTS}/2-review-${test.info().project.name}.png`,
        fullPage: true,
      });
    }

    // Step 3: brief and questions
    await page.getByRole("button", { name: "Open Editable Brief" }).click();
    await expect(
      page.getByRole("heading", { name: "Questions to send the client" }),
    ).toBeVisible();
    const questions = page.locator("ol textarea");
    expect(await questions.count()).toBeLessThanOrEqual(7);
    await expect(questions.first()).toHaveValue(/Booking/);
    await expect(page.getByText(/Confirmed Exclusions/)).toBeVisible();
    if (process.env.E2E_SCREENSHOTS) {
      await page.screenshot({
        path: `${process.env.E2E_SCREENSHOTS}/3-brief-${test.info().project.name}.png`,
        fullPage: true,
      });
    }

    // Step 4: client reply loop
    await page.getByRole("button", { name: "Go to Reply Loop" }).click();
    await page.getByRole("button", { name: "Load Sample Reply" }).click();
    await page.getByRole("button", { name: "Reconcile Reply" }).click();
    await page.getByTestId("proposal").first().waitFor();
    for (const item of await page.getByTestId("proposal").all()) {
      await item
        .getByRole("button", {
          name: /Use reply|Client approved|Keep as unclear/,
        })
        .click();
    }
    await page.getByRole("button", { name: "Apply decisions" }).click();
    const diffRow = (name: string) =>
      page
        .getByTestId("diff-row")
        .filter({ visible: true })
        .filter({ hasText: name });
    await expect(diffRow("Page count")).toContainText("Changed");
    await expect(diffRow("Booking method")).toContainText("Resolved");
    await expect(diffRow("Launch date")).toContainText("Resolved");
    await expect(diffRow("Text content owner")).toContainText("Still open");
    await expect(
      page.getByRole("heading", { name: "Preserved Evidence History" }),
    ).toBeVisible();
    if (process.env.E2E_SCREENSHOTS) {
      await page.screenshot({
        path: `${process.env.E2E_SCREENSHOTS}/4-reply-${test.info().project.name}.png`,
        fullPage: true,
      });
    }
  });

  test("manual override needs evidence and re-ranks questions", async ({
    page,
  }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Cafe sample" }).click();
    await page.getByRole("button", { name: "Analyse Request" }).click();
    await expect(page.getByText("Clarification needed")).toBeVisible();

    await page
      .getByRole("button", { name: "Edit or override Booking method" })
      .click();
    await page.getByLabel("Status label").selectOption("Confirmed");
    await page.getByRole("button", { name: "Save override" }).click();
    await expect(page.getByText(/how this was confirmed/)).toBeVisible();

    await page
      .getByLabel(/Evidence: the client/)
      .fill("Agreed on a call: request form only");
    await page
      .getByLabel("Decision summary")
      .fill("Request form (manual confirmation)");
    await page.getByRole("button", { name: "Save override" }).click();

    const row = page.locator("tr", { hasText: "Booking method" });
    await expect(row).toContainText("User note");
    await expect(row).toContainText("Confirmed");
    await expect(page.getByText(/Questions re-ranked/)).toBeVisible();

    await page.getByRole("button", { name: "Open Editable Brief" }).click();
    await expect(page.locator("ol textarea").first()).not.toHaveValue(
      /Booking/,
    );
  });

  test("sentences no rule covers are listed as not assessed", async ({
    page,
  }) => {
    await page.goto("/");
    await page
      .locator("#raw-client-message")
      .fill(
        "We need a menu page. We also want online ordering and delivery tracking for drivers.",
      );
    await page.getByRole("button", { name: "Preview Masked Text" }).click();
    await page.getByRole("button", { name: "Analyse Request" }).click();
    const panel = page.getByRole("region", { name: "Not assessed" });
    await expect(panel).toContainText("online ordering and delivery tracking");
  });

  test("keyboard users can reach the skip link and the workflow", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "keyboard flow is checked on desktop");
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main-content$/);
  });
});

test("agent uses topic metadata and keeps unrelated edits after a reply", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Cafe sample" }).click();
  await page.getByRole("button", { name: "Analyse Request" }).click();
  await page.getByRole("button", { name: "Open Editable Brief" }).click();
  await page.getByLabel("Project brief title").fill("My edited project");
  await page
    .getByLabel("Confirmed Exclusions item")
    .first()
    .fill("No payment flow");
  await page.getByLabel("Follow-up goal").selectOption("launch");
  const pending = page.waitForRequest("**/api/plan");
  await page.getByRole("button", { name: "Draft follow-up" }).click();
  const body = (await pending).postDataJSON();
  expect(body.goal).toBe("launch");
  expect(Object.keys(body.topics[0]).sort()).toEqual(["category", "critical"]);
  await expect(page.getByLabel("Client follow-up")).toHaveValue(/3\. /);
  await page.getByRole("button", { name: "Go to Reply Loop" }).click();
  await page.getByRole("button", { name: "Load Sample Reply" }).click();
  await page.getByRole("button", { name: "Reconcile Reply" }).click();
  await page.getByTestId("proposal").first().waitFor();
  for (const item of await page.getByTestId("proposal").all()) {
    await item
      .getByRole("button", {
        name: /Use reply|Client approved|Keep as unclear/,
      })
      .click();
  }
  await page.getByRole("button", { name: "Apply decisions" }).click();
  await expect(
    page.getByRole("heading", { name: "Preserved Evidence History" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Edit & Copy/ }).click();
  await expect(page.getByLabel("Project brief title")).toHaveValue(
    "My edited project",
  );
  await expect(
    page.getByLabel("Confirmed Exclusions item").first(),
  ).toHaveValue("No payment flow");
});

test("changing the source asks before clearing the previous project", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Cafe sample" }).click();
  await page.getByRole("button", { name: "Analyse Request" }).click();
  await expect(page.getByText("Clarification needed")).toBeVisible();
  await page.getByRole("button", { name: /Paste & Mask/ }).click();
  page.once("dialog", (d) => d.accept());
  await page.locator("#raw-client-message").fill("A new project");
  await expect(
    page.getByRole("button", { name: /Verify Scope/ }),
  ).toBeDisabled();
  await expect(page.locator("#approved-masked-text")).toHaveCount(0);
});
