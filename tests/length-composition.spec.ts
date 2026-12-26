import { expect, test } from "@playwright/test";

const mount = "http://127.0.0.1:4174/";

const note = (revision: string) => ({
  version: 1,
  id: `label-${revision}`,
  events: [`save-${revision}`],
  schema: {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    type: "object",
    additionalProperties: false,
    properties: {
      specimen: {
        type: "string",
        title: "Specimen label",
        description: "Use one character, or three to five characters.",
        examples: revision === "first" ? ["", "o", "oak", "o"] : ["fern"],
        allOf: [{ minLength: 1 }, { maxLength: 5 }],
        anyOf: [{ maxLength: 1 }, { minLength: 3 }]
      }
    },
    required: ["specimen"]
  },
  data: {},
  layout: [
    {
      type: "form",
      id: "entry",
      title: "Label a specimen",
      fields: [{ ref: "#/properties/specimen" }],
      submit: "Save label",
      event: `save-${revision}`
    }
  ]
});

test("keeps an edited label ready after an equivalent host reload and requires review for a real change", async ({
  page
}) => {
  const original = note("first");
  const { specimen } = original.schema.properties;
  const equivalent = {
    ...specimen,
    description: "Equivalent rules from the host.",
    anyOf: [{ maxLength: 1 }, { minLength: 3, maxLength: 4 }, { minLength: 4 }]
  };
  const changed = {
    ...equivalent,
    description: "The host now permits at most four characters.",
    allOf: [{ minLength: 1 }, { maxLength: 4 }]
  };
  let property: typeof equivalent = specimen;
  const attempts: unknown[] = [];
  await page.route(`${mount}stage.json`, async (route) => {
    await route.fulfill({
      json: {
        ...original,
        schema: { ...original.schema, properties: { specimen: property } }
      }
    });
  });
  await page.route(`${mount}events`, async (route) => {
    attempts.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto(mount);

  const label = page.getByLabel("Specimen label");
  const reload = page.getByRole("button", { name: "Reload document" });
  const save = page.getByRole("button", { name: "Save label" });
  const accept = page.getByRole("button", { name: "Accept changes" });
  await label.fill("fern");

  property = equivalent;
  await reload.press("Enter");
  await expect(page.getByText(equivalent.description)).toBeVisible();
  await expect(label).toHaveValue("fern");
  await expect(save).toBeEnabled();
  await expect(accept).toHaveCount(0);
  await save.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Received");

  await label.fill("oak");
  property = changed;
  await reload.press("Enter");
  await expect(page.getByText(changed.description)).toBeVisible();
  await expect(label).toHaveValue("oak");
  await expect(save).toBeDisabled();
  expect(attempts).toHaveLength(1);
  await accept.press("Enter");
  await save.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Received");
  expect(attempts).toEqual([
    {
      type: "submit",
      event: "save-first",
      source: "entry",
      values: { specimen: "fern" }
    },
    {
      type: "submit",
      event: "save-first",
      source: "entry",
      values: { specimen: "oak" }
    }
  ]);
});

test("blocks an invalid length and starts a fresh draft when the host replaces a stale view", async ({
  page
}) => {
  let revision = "first";
  const attempts: unknown[] = [];
  await page.route(`${mount}stage.json`, async (route) => {
    await route.fulfill({ json: note(revision) });
  });
  await page.route(`${mount}events`, async (route) => {
    attempts.push(route.request().postDataJSON());
    if (revision === "first") {
      revision = "second";
      await route.fulfill({ status: 412 });
      return;
    }
    await route.fulfill({ status: 204 });
  });
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto(mount);

  const label = page.getByLabel("Specimen label");
  const save = page.getByRole("button", { name: "Save label" });
  expect(
    await label.evaluate((element) =>
      element instanceof HTMLInputElement
        ? Array.from(element.list?.options ?? [], (option) => option.value)
        : []
    )
  ).toEqual(["o", "oak"]);
  await label.fill("가나");
  await save.press("Enter");
  await expect(label).toBeFocused();
  await expect(label).toHaveAttribute("aria-invalid", "true");
  expect(attempts).toHaveLength(0);

  await label.fill("🌱");
  await save.press("Enter");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(label).toHaveValue("🌱");
  await save.press("Enter");
  expect(attempts).toHaveLength(1);

  await page.getByRole("button", { name: "Reload document" }).click();
  await expect(label).toHaveValue("");
  await expect(page.getByPlaceholder("fern")).toBeVisible();
  await label.fill("가나다");
  await save.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Received");
  expect(attempts).toEqual([
    {
      type: "submit",
      event: "save-first",
      source: "entry",
      values: { specimen: "🌱" }
    },
    {
      type: "submit",
      event: "save-second",
      source: "entry",
      values: { specimen: "가나다" }
    }
  ]);
});
