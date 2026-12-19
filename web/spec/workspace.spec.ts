import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { compare, type Issue } from "../app/data";
async function check(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect
    .soft(violations.map((v) => [v.id, v.nodes.map((n) => n.target)]))
    .toEqual([]);
  expect
    .soft(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    )
    .toBe(true);
}
test("comparison distinguishes disappearance from fixed and reopened", () => {
  const issue = {
    title: "test",
    file: "unit",
    engine: "test",
    line: 10,
    severity: "Info",
    status: "Fixed",
  } as Issue;
  expect(compare([issue], [])[0].tags).toEqual(["Absent"]);
  expect(compare([issue], [{ ...issue, status: "Open" }])[0].tags).toEqual([
    "Reopened",
  ]);
});
for (const width of [1440, 820, 390]) {
  test("public navigation " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1440 ? 950 : 900 });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: test.info().outputPath("landing-" + width + ".png"),
    });
    await check(page);
    await page.getByText("See workflow").click();
    await expect(page).toHaveURL(/#workflow/);
    await page.getByText("What can I import?").click();
    await expect(page.getByText(/Register a repository by name/)).toBeVisible();
  });
}
test("workspace lifecycle", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const email = randomUUID() + "@example.test",
    password = randomUUID();
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = (name: string, value: string) =>
    page.getByLabel(name, { exact: true }).fill(value);
  const link = (name: string) =>
    page.getByRole("link", { name, exact: true }).first().click();
  const heading = (name: string) =>
    expect(
      page.getByRole("heading", { name, exact: true }).first(),
    ).toBeVisible();
  await page.goto("/");
  await link("Create workspace");
  await fill("Workspace name", "Engineering");
  await fill("Full name", "Test reviewer");
  await fill("Email", email);
  await fill("Password (12+ characters)", password);
  await click("Create workspace");
  await heading("Dashboard");
  await check(page);
  await page.screenshot({ path: test.info().outputPath("dashboard.png") });
  await link("Add repository");
  await fill("Repository name", "UI tests");
  await click("Add repository");
  await heading("UI tests");
  await link("New assessment");
  await fill("Revision", "release-one");
  await fill("Finding title", "UI test record");
  await fill("Confidence (%)", "90");
  await fill("Relative file path", "test.txt");
  await fill("Line", "3");
  await fill("Detection engine", "Test");
  await fill("Redacted evidence", "Local test data");
  await click("Save assessment");
  await heading("Assessment details");
  await click("Show map");
  await expect(page.locator(".react-flow__node")).toHaveCount(3);
  await click("Hide map");
  await link("Dashboard");
  await heading("Active findings by severity");
  await link("Medium (1)");
  await expect(page.getByText("1 matching records")).toBeVisible();
  await link("UI test record");
  await fill(
    "Proposed changes and verification steps",
    "Review the change with the team",
  );
  await click("Save proposal");
  await click("Approve proposal");
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await page
    .getByRole("combobox", { name: "Status", exact: true })
    .selectOption("Fixed");
  await click("Save review");
  await expect(page.getByText(/Open → Fixed/)).toBeVisible();
  await check(page);
  await link("Reports");
  for (const format of ["PDF", "HTML", "JSON", "CSV", "SARIF"]) {
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      link(format),
    ]);
    expect(await download.failure()).toBeNull();
    expect(download.suggestedFilename()).toMatch(
      new RegExp("\\." + format.toLowerCase() + "$"),
    );
    const stream = await download.createReadStream();
    const bytes: Buffer[] = [];
    for await (const chunk of stream) bytes.push(chunk);
    const content = Buffer.concat(bytes).toString("utf8");
    if (format === "PDF") expect(content.startsWith("%PDF-")).toBe(true);
    else expect(content).toContain("UI test record");
  }
  await link("Audit log");
  await expect(page.getByText(/Exported .* report for UI tests/)).toHaveCount(
    5,
  );
  await link("Assessments");
  await link("New assessment");
  await fill("Revision", "release-two");
  await page.getByLabel("Finding records").selectOption("JSON import");
  const records = page.getByRole("textbox", { name: "Review records" });
  await records.fill("bad json");
  await click("Save assessment");
  await expect(
    page.getByRole("alert").filter({ hasText: "Enter a valid JSON array." }),
  ).toBeVisible();
  await records.fill("[]");
  await click("Save assessment");
  await heading("Assessment details");
  await link("Compare");
  await expect(page.getByText("Absent", { exact: true })).toBeVisible();
  await page.keyboard.press("Control+k");
  await fill("Search pages and records", "Dashboard");
  await page.keyboard.press("Enter");
  await heading("Dashboard");
  await click("Switch theme");
  for (const name of [
    "Repositories",
    "Assessments",
    "Findings",
    "Reports",
    "Compare",
    "Members",
    "Audit log",
    "Account",
    "Dashboard",
  ]) {
    await link(name);
    await heading(name);
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect
        .soft(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          name + " at " + width,
        )
        .toBe(true);
    }
  }
  for (const width of [820, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await check(page);
  }
  await click("Toggle sidebar");
  await link("Account");
  await click("Sign out");
  await link("Sign in");
  await fill("Email", email);
  await fill("Password", password);
  await click("Sign in");
  await heading("Dashboard");
  await page.reload();
  await heading("Dashboard");
  await expect(page.getByText("UI tests / release-two")).toBeVisible();
  expect(errors).toEqual([]);
});

test("member permissions and password change", async ({ page }) => {
  const admin = randomUUID() + "@example.test";
  const viewer = randomUUID() + "@example.test";
  const oldPassword = randomUUID();
  const newPassword = randomUUID();
  const input = (name: string, value: string) =>
    page.getByLabel(name, { exact: true }).fill(value);
  const submit = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const navigate = (name: string) =>
    page.getByRole("link", { name, exact: true }).first().click();
  const login = async (password: string) => {
    await navigate("Sign in");
    await input("Email", viewer);
    await input("Password", password);
    await submit("Sign in");
    await expect(
      page.getByRole("heading", { name: "Dashboard" }),
    ).toBeVisible();
  };
  await page.goto("/");
  await navigate("Create workspace");
  await input("Workspace name", "Browser role test");
  await input("Full name", "Test administrator");
  await input("Email", admin);
  await input("Password (12+ characters)", randomUUID());
  await submit("Create workspace");
  await navigate("Members");
  await input("Full name", "Test viewer");
  await input("Email", viewer);
  await input("Password (12+ characters)", oldPassword);
  await page.getByRole("combobox", { name: "Role" }).selectOption("viewer");
  await submit("Add member");
  await expect(page.getByText(viewer, { exact: true })).toBeVisible();
  await navigate("Audit log");
  await expect(page.getByText("Added " + viewer + " as viewer")).toBeVisible();
  await navigate("Account");
  await submit("Sign out");
  await login(oldPassword);
  await expect(page.getByRole("link", { name: "Members" })).toHaveCount(0);
  await navigate("Repositories");
  await expect(page.getByRole("link", { name: "Add repository" })).toHaveCount(
    0,
  );
  await navigate("Account");
  await input("Current password", oldPassword);
  await input("New password (12+ characters)", newPassword);
  await submit("Update password");
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  await submit("Sign out");
  await login(newPassword);
});
