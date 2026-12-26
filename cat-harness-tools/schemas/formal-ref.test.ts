/**
 * formal-ref: a content layer hands a folio's source packages to whichever
 * formalism layer is installed, without naming that formalism.
 */
import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import {
  configureFormalPackages,
  configureFormalRefResolver,
  formalPackagesConfigured,
  type FormalRefResolverAPI,
} from "./formal-ref.ts";

const bare: FormalRefResolverAPI = { resolve: () => undefined };

describe("a folio's formal packages", () => {
  beforeEach(() => configureFormalRefResolver(bare));
  afterAll(() => configureFormalRefResolver(bare));

  test("a layer that keeps no list refuses one, and says so", () => {
    expect(configureFormalPackages([{ name: "p" }])).toBe(false);
    expect(formalPackagesConfigured()).toBe(false);
  });

  test("a layer that keeps a list is handed the folio's records unread", () => {
    let held: readonly unknown[] | undefined;
    configureFormalRefResolver({
      ...bare,
      packages: { configure: (l) => void (held = l), configured: () => held !== undefined },
    });
    expect(formalPackagesConfigured()).toBe(false);
    const list = [{ name: "p", anything: 1 }];
    expect(configureFormalPackages(list)).toBe(true);
    expect(held).toBe(list);
    expect(formalPackagesConfigured()).toBe(true);
  });

  test("an empty list is declared, not missing", () => {
    let held: readonly unknown[] | undefined;
    configureFormalRefResolver({
      ...bare,
      packages: { configure: (l) => void (held = l), configured: () => held !== undefined },
    });
    expect(configureFormalPackages([])).toBe(true);
    expect(formalPackagesConfigured()).toBe(true);
  });
});
