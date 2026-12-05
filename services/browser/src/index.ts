import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { chromium } from "playwright";

const app = new Hono();

app.get("/health", (c) => c.json({ ok: true }));

// Placeholder: open a URL in a local browser and return its title.
app.post("/run", async (c) => {
  const { url } = await c.req.json<{ url: string }>();
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto(url);
    return c.json({ title: await page.title() });
  } finally {
    await browser.close();
  }
});

const port = Number(process.env.BROWSER_SERVICE_PORT ?? 4001);
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }); // local only
console.log(`browser service on http://127.0.0.1:${port}`);
