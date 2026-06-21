import { describe, it, expect, beforeEach } from "vitest"
import en from "./locales/en.json"
import de from "./locales/de.json"
import { detectLocale, loadLocaleMessages, setLocale, i18n, SUPPORTED_LOCALES } from "./index"

function keyPaths(obj: Record<string, unknown>, prefix = ""): string[] {
	return Object.entries(obj).flatMap(([k, v]) => {
		const path = prefix ? `${prefix}.${k}` : k
		return typeof v === "object" && v !== null
			? keyPaths(v as Record<string, unknown>, path)
			: [path]
	})
}

describe("i18n", () => {
	beforeEach(() => {
		localStorage.clear()
	})

	it("exposes exactly en and de", () => {
		expect([...SUPPORTED_LOCALES]).toEqual(["en", "de"])
	})

	it("en and de have identical key sets", () => {
		const enKeys = keyPaths(en as Record<string, unknown>).sort()
		const deKeys = keyPaths(de as Record<string, unknown>).sort()
		expect(deKeys).toEqual(enKeys)
	})

	it("detectLocale prefers a valid persisted locale", () => {
		localStorage.setItem("locale", "de")
		expect(detectLocale()).toBe("de")
	})

	it("detectLocale maps a regional browser locale to its base", () => {
		// jsdom navigator.language is read-only-ish; redefine for the test
		Object.defineProperty(navigator, "language", { value: "de-AT", configurable: true })
		expect(detectLocale()).toBe("de")
	})

	it("detectLocale falls back to en for unsupported languages", () => {
		Object.defineProperty(navigator, "language", { value: "fr-FR", configurable: true })
		expect(detectLocale()).toBe("en")
	})

	it("loadLocaleMessages registers messages and is idempotent", async () => {
		await loadLocaleMessages("de")
		expect(i18n.global.getLocaleMessage("de")).toMatchObject({ priority: { high: "Hoch" } })
		await loadLocaleMessages("de") // no throw, no duplicate work
		expect(i18n.global.getLocaleMessage("de")).toMatchObject({ priority: { high: "Hoch" } })
	})

	it("resolves German strings (incl. interpolation + plural) after setLocale(\"de\")", async () => {
		await setLocale("de")
		expect(i18n.global.t("priority.high")).toBe("Hoch")
		expect(i18n.global.t("list.deleteTitle", { title: "QA" })).toBe("„QA“ löschen?")
		// plural: t(key, named, plural) — singular vs plural branch
		expect(i18n.global.t("list.deleteWarning", { count: 1 }, 1)).toContain("1 Aufgabe entfernt")
		expect(i18n.global.t("list.deleteWarning", { count: 3 }, 3)).toContain("3 Aufgaben entfernt")
		await setLocale("en") // reset so locale state does not leak within this file
	})
})
