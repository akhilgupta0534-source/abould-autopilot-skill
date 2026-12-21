import assert from "node:assert/strict";
import test from "node:test";
import { healthCheck } from "../api/health/route.ts";

test("healthCheck reports E0", () => {
  assert.equal(healthCheck().env, "E0");
});
