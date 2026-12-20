/**
 * A paper-profile kind declared by a layer's `block-kinds/` graph renders as a
 * theorem-like environment of its own name, without a line in `ENV_NAMES`; a
 * kind no layer declares still throws.
 */
import { describe, expect, test } from "bun:test";

import { MATH_BLOCK_KINDS } from "../../schemas/content/block-kinds.ts";
import { ENV_NAMES, envNameOf } from "../../pipeline/render-latex";

describe("environment of a block kind", () => {
  test("a listed kind keeps its listed environment", () => {
    expect(envNameOf("algorithm")).toBe(ENV_NAMES.algorithm);
  });

  test("every declared paper kind has an environment", () => {
    for (const k of MATH_BLOCK_KINDS) expect(envNameOf(k)).toBe(ENV_NAMES[k] ?? k);
  });

  test("an undeclared kind has none", () => {
    expect(envNameOf("no-such-kind")).toBeUndefined();
  });
});
