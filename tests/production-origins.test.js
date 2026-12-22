import { expect, it } from "vitest";
import { readFileSync } from "node:fs";

it("only exact, known origins may use the production database", () => {
  const app = readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const list = app.match(/const PRODUCTION_DATA_ORIGINS = \[([\s\S]*?)\];/)[1];
  expect(list.match(/"https:[^"]+"/g)).toEqual(['"https://design4-0-food-first-foodlog.danielhanna0001.workers.dev"']);
  expect(list).toContain("PRODUCTION_URL");
  expect(app).toContain("!PRODUCTION_DATA_ORIGINS.includes(window.location.origin)");
});
