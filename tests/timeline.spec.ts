import { expect, test } from "@playwright/test";
import { z } from "zod";

import compact from "../examples/compact.json" with { type: "json" };
import firstReading from "../examples/first-reading.json" with { type: "json" };
import weather from "../examples/timeline.json" with { type: "json" };

const root = "http://127.0.0.1:4174/";
const [timeline] = weather.layout;
const preview = new URL("../dist/preview.html", import.meta.url).href;

for (const [width, size] of [
  [390, 100],
  [320, 200],
  [1280, 100]
]) {
  test(`compact labels keep Korean words together at ${width}px and ${size}%`, async ({
    page
  }) => {
    const label = "해상 10미터 높이의 10분 평균 풍속";
    const station = structuredClone(compact);
    station.layout[0].series[1].label = label;
    await page.route(`${root}stage.json`, async (route) => {
      await route.fulfill({ json: station });
    });
    await page.goto(root);
    const heading = page.getByText(label, { exact: true });
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate((percent) => {
      document.documentElement.style.fontSize = `${percent}%`;
    }, size);
    const splits = await heading.evaluate((el) => {
      const range = document.createRange();
      const content = [...el.childNodes].find(
        (node) => node.nodeType === Node.TEXT_NODE
      );
      if (!content) {
        throw new Error("Expected a rendered timeline label.");
      }
      let offset = 0;
      return el.textContent.split(" ").filter((word) => {
        range.setStart(content, offset);
        range.setEnd(content, offset + word.length);
        offset += word.length + 1;
        return (
          new Set([...range.getClientRects()].map((rect) => rect.top)).size > 1
        );
      });
    });
    expect(splits).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(width);
  });
}

test("compact lines share one reading, focus target and point event", async ({
  page
}) => {
  const events: unknown[] = [];
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({ json: compact });
  });
  await page.route(`${root}events`, async (route) => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.setViewportSize({ width: 768, height: 860 });
  await page.goto(root);
  const summary = page.getByRole("region", { name: "Hilltop readings" });
  await expect(summary.getByRole("button")).toHaveCount(2);
  const plot = summary.getByRole("button", { name: /Pin reading/u });
  await expect(plot).toHaveAccessibleName(
    /Latest .*12:00:00 UTC.*5\.25 °C.*≤ 7\.5 m\/s/u
  );
  const lines = plot.locator("svg[aria-hidden]");
  await expect(lines).toHaveCount(4);
  await expect(plot.getByText("Value only")).toBeVisible();
  const ranges = await lines.evaluateAll((charts) =>
    charts.map((chart) => {
      const { left, right } = chart.getBoundingClientRect();
      return [left, right];
    })
  );
  for (const range of ranges) {
    expect(range).toEqual(ranges[0]);
  }
  const width = await lines
    .first()
    .evaluate((el) => el.getBoundingClientRect().width);
  await lines.first().click({ position: { x: width / 3, y: 22 } });
  await expect(plot).toHaveAccessibleName(
    /Pinned .*08:00:00 UTC.*Temperature 0 °C.*Rain 0 mm.*Humidity Missing/u
  );
  const bounds = await lines.last().boundingBox();
  await lines.last().hover({ position: { x: (width * 2) / 3, y: 22 } });
  await expect(plot).toHaveAccessibleName(
    /Preview .*10:00:00 UTC.*6 m\/s · Resumed.*Daylight 250 lx.*Pinned .*08:00:00 UTC/u
  );
  expect(await lines.last().boundingBox()).toEqual(bounds);
  await page.mouse.move(0, 0);
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await plot.press("End");
  await plot.press("Escape");
  await expect(plot).toBeFocused();
  await expect(plot).toHaveAccessibleName(/Pinned .*08:00:00 UTC/u);
  await expect.poll(() => events.length).toBe(1);
  expect(events[0]).toMatchObject({ point: "h8", source: "weather" });
  await page.setViewportSize({ width: 320, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(320);
});

for (const sparklines of [[], ["air", "wind", "humidity"]]) {
  test(`keeps latest readings alongside inspection with ${sparklines.length} trends`, async ({
    page
  }) => {
    const events: unknown[] = [];
    const station = structuredClone(compact.layout[0]);
    station.series[1].samples = station.series[1].samples.map((sample) =>
      sample.point === "h10"
        ? { ...sample, display: "Approximately 6.0" }
        : sample
    );
    station.series[0].samples = station.series[0].samples.map((sample) => {
      if (sample.point === "h6") {
        return { ...sample, display: "0".repeat(34) };
      }
      return sample.point === "h10"
        ? { ...sample, display: "温".repeat(33) }
        : sample;
    });
    const node = {
      ...station,
      compact: { sparklines, showLatest: true }
    };
    const next = {
      ...node,
      points: [...node.points, { id: "h13", at: "2026-02-12T13:00:00Z" }]
    };
    await page.route(`${root}stage.json`, async (route) => {
      await route.fulfill({ json: { ...compact, layout: [node] } });
    });
    await page.route(`${root}events`, async (route) => {
      events.push(route.request().postDataJSON());
      await route.fulfill({ json: { ...compact, layout: [next] } });
    });
    await page.setViewportSize({ width: 320, height: 2000 });
    await page.goto(root);
    await page.evaluate(() => {
      document.documentElement.style.fontSize = "200%";
    });
    const plot = page.getByRole("button", { name: /Pin reading/u });
    await expect(plot.locator("path")).toHaveCount(sparklines.length);
    await expect(plot).toContainText("Latest 5.25 °C");
    const line = plot.locator("svg").first();
    const width = await line.evaluate((el) => el.getBoundingClientRect().width);
    await line.click({ position: { x: width / 3, y: 22 } });
    await expect(plot).toHaveAccessibleName(
      /Pinned .*08:00:00 UTC.*Temperature 0 °C.*Latest .*13:00:00 UTC.*Temperature Missing/u
    );
    await expect(plot).toContainText("Latest Missing (°C)");
    const pageBounds = async () =>
      await plot.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return {
          x: rect.x + window.scrollX,
          y: rect.y + window.scrollY,
          width: rect.width,
          height: rect.height
        };
      });
    const bounds = await pageBounds();
    await line.hover({ position: { x: (4 * width) / 7, y: 22 } });
    await expect(plot).toContainText(
      "Preview · Approximately 6.0 m/s · Resumed"
    );
    expect(await pageBounds()).toEqual(bounds);
    await plot.press("Escape");
    await expect(plot).toContainText("Pinned · 0 °C");
    await expect(plot).toBeFocused();
    expect(events).toMatchObject([{ source: "weather", point: "h8" }]);
  });
}

test("aligns gaps, zeros and out-of-order readings by elapsed time", async ({
  page
}) => {
  const series = timeline.series.map((row) => ({
    ...row,
    samples: [...row.samples.slice(3), ...row.samples.slice(0, 3)]
  }));
  const second = {
    ...timeline,
    id: "other",
    title: "Other",
    series: series.map((row) => ({
      ...row,
      samples: row.samples.map(({ point, value }) => ({ point, value }))
    }))
  };
  const layout = [
    { ...timeline, previewWhilePinned: undefined, series },
    { type: "group", id: "nested", columns: 1, children: [second] },
    {
      type: "chart",
      id: "bars",
      title: "Bars",
      points: [{ id: "t0900", label: "A", value: 4 }]
    }
  ];
  const posts: unknown[] = [];
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({ json: { ...weather, layout } });
  });
  await page.route(`${root}events`, async (route) => {
    posts.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.goto(root);
  const first = page.getByRole("region", { name: timeline.title });
  const plot = first.getByRole("button", { name: /Pin reading/u });
  await expect(plot).toBeVisible();
  const width = await plot.evaluate((el) => el.getBoundingClientRect().width);
  await plot.hover({ position: { x: width / 3, y: 220 } });
  await expect(plot).toHaveAccessibleName(
    /10:00:00 UTC, Air temperature 2 °C, Wind speed 0 m\/s/u
  );
  const position = { x: width / 4, y: 60 };
  await plot.hover({ position });
  await expect(plot).toHaveAccessibleName(
    /09:00:00 UTC, Air temperature 0 °C, Wind speed Missing/u
  );
  await expect(plot.locator("path")).toHaveCount(2);
  const segments = await plot
    .locator("path")
    .evaluateAll((paths) =>
      paths.map((path) => path.getAttribute("d")?.match(/M/gu)?.length)
    );
  expect(segments).toEqual([2, 3]);
  await expect(plot.locator("path").nth(1)).toHaveAttribute("d", /M75,/u);
  await expect(plot.locator("path").first()).toHaveAttribute("d", /L75,/u);
  const other = page.getByRole("region", { name: "Other" });
  await expect(other.locator("path").nth(1)).toHaveAttribute("d", /L75,/u);
  expect(posts).toEqual([]);
  await plot.click({ position });
  await expect(first.getByRole("button", { name: "Unpin" })).toBeVisible();
  await plot.hover({ position: { x: width * 0.8, y: 220 } });
  await expect(plot).toHaveAccessibleName(/09:00:00 UTC/u);
  await expect(
    page
      .getByRole("region", { name: "Other" })
      .getByRole("button", { name: /Pin reading/u })
  ).toHaveAccessibleName(/18:00:00 UTC/u);
  await expect(page.getByRole("region", { name: "Bars" })).toContainText("4");
  await first.getByRole("button", { name: "Unpin" }).click();
  await expect(plot).toHaveAccessibleName(/18:00:00 UTC/u);
  await plot.hover({ position: { x: (width * 3) / 4, y: 220 } });
  await expect(plot).toHaveAccessibleName(
    /15:00:00 UTC, Air temperature 6 °C, Wind speed 7 m\/s · Resumed/u
  );
  await plot.hover({ position: { x: (width * 7) / 12, y: 220 } });
  await expect(plot).toHaveAccessibleName(
    /13:00:00 UTC, Air temperature Missing .*Wind speed 8 m\/s/u
  );
  expect(posts).toEqual([
    { type: "point", event: "inspect", source: "harbor", point: "t0900" }
  ]);
});

test("keeps both ends of a one-second pause selectable without a connecting stroke", async ({
  page
}) => {
  const [air, wind] = timeline.series;
  const [first, last] = timeline.points;
  const points = [first, { ...last, at: "2026-02-12T06:00:01Z" }];
  const series = [
    {
      ...wind,
      samples: [
        { point: last.id, value: 0, breakBefore: true },
        { point: first.id, value: 5 }
      ]
    },
    { ...air, samples: air.samples.slice(0, 2) }
  ];
  const layout = [{ ...timeline, points, series, event: undefined }];
  await page.goto(`${root}#local`);
  await page.getByLabel("Local document").setInputFiles({
    name: "pause.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...weather, events: [], layout }))
  });
  const plot = page.getByRole("button", { name: /Pin reading/u });
  await expect(plot.locator("path").first()).toHaveAttribute(
    "d",
    /^M0,[\d.]+h0M100,[\d.]+h0$/u
  );
  await expect(plot.locator("path").nth(1)).toHaveAttribute("d", /L100,/u);
  await plot.press("Home");
  await plot.press("Enter");
  await expect(plot).toHaveAccessibleName(
    /06:00:00 UTC, Wind speed 5 m\/s, Air temperature -3 °C/u
  );
  await plot.press("ArrowRight");
  await plot.press("Space");
  await expect(plot).toHaveAccessibleName(
    /06:00:01 UTC, Wind speed 0 m\/s · Resumed, Air temperature -4 °C/u
  );
  await expect(plot).toBeFocused();
  await expect(page.locator("pre")).toHaveText("No events yet.");
});

test("a pinned sample can change its readout without moving the plot", async ({
  page
}) => {
  await page.setViewportSize({ width: 320, height: 844 });
  const [air, wind] = timeline.series;
  const points = timeline.points.slice(-3);
  const [first, second, last] = points;
  const input = (display: string[]) => ({
    ...weather,
    layout: [
      {
        ...timeline,
        points,
        series: [
          {
            ...air,
            samples: [
              {
                point: first.id,
                value: 0,
                display: display[0]
              },
              { point: second.id, value: 10 },
              {
                point: last.id,
                value: 12.34567,
                display: display[1]
              }
            ]
          },
          {
            ...wind,
            samples: [
              { point: first.id, value: null },
              { point: second.id, value: 7.5 },
              {
                point: last.id,
                value: 7.5,
                breakBefore: true,
                display: display[2]
              }
            ]
          }
        ]
      }
    ]
  });
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({ json: input([]) });
  });
  await page.route(`${root}events`, async (route) => {
    await route.fulfill({ json: input(["0.0", "12.35", "≤ 7.5"]) });
  });
  await page.goto(root);
  const plot = page.getByRole("button", { name: /Pin reading/u });
  const geometry = async () =>
    await plot
      .locator("path")
      .evaluateAll((paths) => paths.map((path) => path.getAttribute("d")));
  await expect(plot).toHaveAccessibleName(
    /12\.34567 °C, Wind speed 7\.5 m\/s · Resumed/u
  );
  const before = await geometry();
  await plot.press("Enter");
  await expect(plot).toHaveAccessibleName(
    /12\.35 °C, Wind speed ≤ 7\.5 m\/s · Resumed$/u
  );
  await expect(plot).toContainText("12.35 °C");
  await expect(plot).toContainText("≤ 7.5 m/s · Resumed");
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await expect(plot).toBeFocused();
  expect(await geometry()).toEqual(before);
  await plot.press("ArrowLeft");
  await expect(plot).toHaveAccessibleName(
    /Wind speed 7\.5 m\/s, Pinned .*18:00:00 UTC$/u
  );
  await plot.press("Home");
  await expect(plot).toHaveAccessibleName(
    /0\.0 °C, Wind speed Missing \(m\/s\)/u
  );
  await plot.press("Escape");
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await expect(plot).toHaveAccessibleName(
    /18:00:00 UTC, Air temperature 12\.35/u
  );
  await expect(plot).toBeFocused();
  await plot.press("Escape");
  await expect(plot).toHaveAttribute("aria-pressed", "false");
});

test("keeps a first reading selectable as more observations arrive", async ({
  page
}) => {
  const [air] = timeline.series;
  const [, wind] = firstReading.layout[0].series;
  const many = { ...weather, layout: [{ ...timeline, series: [air, wind] }] };
  const waiting = {
    ...weather,
    layout: [{ type: "status", id: "waiting", label: "Waiting for readings" }]
  };
  const posts: string[] = [];
  let document: typeof waiting | typeof firstReading = waiting;
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({ json: document });
  });
  await page.route(`${root}events`, async (route) => {
    posts.push(
      z.object({ point: z.string() }).parse(route.request().postDataJSON())
        .point
    );
    await route.fulfill({
      json: posts.length === 1 ? many : firstReading
    });
  });
  await page.goto(root);
  await expect(page.getByText("Waiting for readings")).toBeVisible();
  const plot = page.getByRole("button", { name: /Pin reading/u });
  await expect(plot).toHaveCount(0);
  document = firstReading;
  await page.getByRole("button", { name: "Reload document" }).click();
  await expect(plot).toHaveAccessibleName(
    /09:00:00 UTC, Air temperature 0 °C, Wind speed Missing \(m\/s\)/u
  );
  await expect(plot.locator("path")).toHaveCount(0);
  await plot.press("End");
  await plot.press("Space");
  await expect(plot.locator("path").first()).toBeAttached();
  await expect(plot).toBeFocused();
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await expect(plot).toHaveAccessibleName(/09:00:00 UTC/u);
  await plot.press("End");
  await expect(plot).toHaveAccessibleName(
    /18:00:00 UTC, Air temperature 1 °C, Wind speed Missing/u
  );
  await plot.press("Enter");
  await expect(plot).toHaveAccessibleName(/09:00:00 UTC/u);
  await expect(plot).toHaveAttribute("aria-pressed", "false");
  expect(posts).toEqual(["t0900", "t1800"]);
});

test("pins by keyboard across a refresh and forgets a removed instant", async ({
  page
}) => {
  const [air, wind] = timeline.series;
  const replacement = {
    ...timeline,
    points: timeline.points.slice(1),
    series: [wind, air].map((row) => ({
      ...row,
      samples: row.samples.slice(1)
    }))
  };
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({ json: weather });
  });
  const posts: string[] = [];
  await page.route(`${root}events`, async (route) => {
    posts.push(
      z.object({ point: z.string() }).parse(route.request().postDataJSON())
        .point
    );
    await route.fulfill({
      json: {
        ...weather,
        layout: [
          posts.length === 1
            ? replacement
            : {
                ...timeline,
                points: timeline.points.slice(0, 3),
                series: [{ ...air, samples: air.samples.slice(0, 3) }]
              }
        ]
      }
    });
  });
  await page.goto(root);
  const plot = page.getByRole("button", { name: /Pin reading/u });
  await plot.press("Home");
  await expect(plot).toHaveCSS("outline-style", "solid");
  await plot.press("ArrowRight");
  await plot.press("ArrowRight");
  await plot.press("ArrowRight");
  await plot.press("ArrowRight");
  await expect(plot).toHaveAccessibleName(/09:30:00 UTC/u);
  expect(posts).toEqual([]);
  await plot.press("Enter");
  await expect(plot).toHaveAccessibleName(
    /09:30:00 UTC, Wind speed 2 m\/s, Air temperature 1 °C/u
  );
  await expect(plot).toBeFocused();
  await expect(plot).toHaveAttribute("aria-pressed", "true");
  await plot.press("Escape");
  await expect(plot).toHaveAccessibleName(/18:00:00 UTC/u);
  await plot.press("ArrowLeft");
  await plot.press("Space");
  await expect(plot).toHaveAccessibleName(/08:00:00 UTC/u);
  await expect(plot).toHaveAttribute("aria-pressed", "false");
  expect(posts).toEqual(["t0930", "t1700"]);
});

test("keeps dense and isolated readings reachable without a host event", async ({
  page
}) => {
  const points = Array.from({ length: 2048 }, (_, i) => ({
    id: `p${i}`,
    at: new Date(i * 1000).toISOString().replace(".000Z", "Z")
  }));
  const series = [
    { ...timeline.series[0], samples: [{ point: "p1", value: -5 }] },
    {
      ...timeline.series[1],
      samples: points.map(({ id }, i) => ({ point: id, value: i }))
    }
  ];
  const layout = [{ ...timeline, event: undefined, points, series }];
  await page.goto(`${root}#local`);
  await page.getByLabel("Local document").setInputFiles({
    name: "dense.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...weather, events: [], layout }))
  });
  const plot = page.getByRole("button", { name: /Pin reading/u });
  await plot.press("Home");
  await plot.press("ArrowRight");
  await plot.press("Enter");
  await expect(plot).toHaveAccessibleName(
    /00:00:01 UTC, Air temperature -5 °C, Wind speed 1 m\/s/u
  );
  await expect(page.locator("pre")).toHaveText("No events yet.");
  await plot.press("End");
  await expect(plot).toHaveAccessibleName(/2047 m\/s/u);
});

test("the viewer rejects an unknown point before rendering", async ({
  page
}) => {
  const series = [
    { ...timeline.series[0], samples: [{ point: "unknown", value: null }] }
  ];
  await page.route(`${root}stage.json`, async (route) => {
    await route.fulfill({
      json: { ...weather, layout: [{ ...timeline, series }] }
    });
  });
  await page.goto(root);
  await expect(page.getByRole("alert")).toHaveText("Invalid Stage document.");
  await expect(page.getByRole("button", { name: /Pin reading/u })).toHaveCount(
    0
  );
});

test.describe("touch exploration", () => {
  test.use({ hasTouch: true, offline: true, reducedMotion: "reduce" });

  test("shows a long reading as text without overflowing the plot", async ({
    page
  }) => {
    const [node] = firstReading.layout;
    const [air] = node.series;
    const [sample] = air.samples;
    const display = `<b>${"1".repeat(57)}</b>`;
    const series = [{ ...air, samples: [{ ...sample, display }] }];
    const layout = [{ ...node, series }];
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto(preview);
    await page.getByLabel("Local document").setInputFiles({
      name: "reading.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ ...firstReading, layout }))
    });
    const plot = page.getByRole("button", { name: /Pin reading/u });
    const checkTheme = async (colorScheme: "light" | "dark") => {
      await page.emulateMedia({ colorScheme });
      await expect(
        plot.getByText(`${display} °C`, { exact: true })
      ).toBeVisible();
      await expect(plot.locator("b")).toHaveCount(0);
      await expect(plot).toHaveAccessibleName(
        `Pin reading, 2026-02-12 · 09:00:00 UTC, Air temperature ${display} °C`
      );
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth)
      ).toBe(320);
    };
    await checkTheme("light");
    await checkTheme("dark");
  });

  for (const width of [320, 390, 1280]) {
    test(`reads both charts offline at ${width}px`, async ({ page }) => {
      const requests: string[] = [];
      page.on("request", (request) => {
        if (request.url() !== preview) {
          requests.push(request.url());
        }
      });
      await page.setViewportSize({ width, height: 844 });
      await page.goto(preview);
      await page.getByRole("button", { name: "Timeline" }).tap();
      const plot = page.getByRole("button", { name: /Pin reading/u });
      const x = await plot.evaluate(
        (el) => el.getBoundingClientRect().width / 4
      );
      await plot.tap({ position: { x, y: 220 } });
      const checkTheme = async (colorScheme: "light" | "dark") => {
        await page.emulateMedia({ colorScheme });
        await expect(page.locator(".schema-stage")).toHaveAttribute(
          "data-theme",
          colorScheme
        );
        await expect(plot).toHaveAccessibleName(
          /09:00:00 UTC, Air temperature 0 °C, Wind speed Missing/u
        );
        await expect(page.locator("pre")).toContainText('"point": "t0900"');
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth)
        ).toBeLessThanOrEqual(width);
      };
      await checkTheme("light");
      await checkTheme("dark");
      await plot.tap({ position: { x: (x * 8) / 3, y: 220 } });
      await expect(plot).toHaveAccessibleName(
        /14:00:00 UTC, Air temperature 7 °C, Wind speed 5 m\/s/u
      );
      await expect(page.locator("pre")).toContainText('"point": "t1400"');
      await plot.tap({ position: { x: x * 3, y: 220 } });
      await expect(plot).toContainText("7 m/s · Resumed");
      await expect(page.locator("pre")).toContainText('"point": "t1500"');
      await page.getByRole("button", { name: "Unpin" }).tap();
      await expect(plot).toHaveAccessibleName(/18:00:00 UTC/u);
      expect(requests).toEqual([]);
    });
  }
});
