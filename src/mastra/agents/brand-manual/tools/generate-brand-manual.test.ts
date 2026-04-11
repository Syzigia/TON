import assert from "node:assert/strict"
import test from "node:test"

import {
  normalizeBrandPalette,
  normalizeHexColor,
  normalizeRequestedPageCount,
  normalizeWorkspaceLogoPath,
} from "./generate-brand-manual"

test("normalizeHexColor expands short hex values", () => {
  assert.equal(normalizeHexColor("#abc"), "#AABBCC")
  assert.equal(normalizeHexColor(" #0f172a "), "#0F172A")
})

test("normalizeHexColor rejects invalid values", () => {
  assert.throws(() => normalizeHexColor("blue"), /Invalid hex color/)
})

test("normalizeBrandPalette derives missing secondary and accent colors", () => {
  const result = normalizeBrandPalette({
    primary: ["#0f172a", "#22c55e"],
  })

  assert.deepEqual(result.palette.primary, ["#0F172A", "#22C55E"])
  assert.equal(result.palette.secondary.length, 2)
  assert.equal(result.palette.accent.length, 1)
  assert.deepEqual(result.warnings, [
    "Secondary colors were not provided, so the system derived a supporting pair.",
    "Accent colors were not provided, so the system derived one accent color.",
  ])
})

test("normalizeRequestedPageCount clamps values into the accepted range", () => {
  assert.equal(normalizeRequestedPageCount(undefined), 7)
  assert.equal(normalizeRequestedPageCount(4), 5)
  assert.equal(normalizeRequestedPageCount(7.4), 7)
  assert.equal(normalizeRequestedPageCount(10), 9)
})

test("normalizeWorkspaceLogoPath returns a Studio-loadable workspace path", () => {
  assert.equal(normalizeWorkspaceLogoPath("./TON_Logooficial.svg"), "TON_Logooficial.svg")
  assert.equal(normalizeWorkspaceLogoPath("/logos\\TON_Logooficial.svg"), "logos/TON_Logooficial.svg")
  assert.throws(() => normalizeWorkspaceLogoPath("../TON_Logooficial.svg"), /Invalid logo path/)
})
