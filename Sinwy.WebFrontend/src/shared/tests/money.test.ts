import { expect, it } from "bun:test";
import {
	formatAmountInput,
	formatMinorUnits,
	parseMinorUnits,
	priceLocaleFor,
} from "../lib/money";

it("scales two-decimal currencies by 100", () => {
	expect(formatMinorUnits(4800, "USD", "en-US")).toBe("$48.00");
	expect(formatMinorUnits(123456, "USD", "en-US")).toBe("$1,234.56");
});

it("does not scale zero-decimal currencies", () => {
	expect(formatMinorUnits(4800, "JPY", "en-US")).toBe("¥4,800");
});

it("formats zero", () => {
	expect(formatMinorUnits(0, "EUR", "en-US")).toBe("€0.00");
});

it("falls back to a dash for a currency Intl can't format", () => {
	expect(formatMinorUnits(4800, "", "en-US")).toBe("—");
	expect(formatMinorUnits(4800, "dollars", "en-US")).toBe("—");
});

it("scales three-decimal currencies by 1000", () => {
	expect(formatMinorUnits(12345, "KWD", "en-US")).toBe("KWD\u00a012.345");
});

it("uses no-break spaces only, whatever space ICU picks", () => {
	const price = formatMinorUnits(123450, "EUR", "fr-FR");
	expect(price).not.toContain("\u202f");
	expect(price).toBe("1\u00a0234,50\u00a0€");
});

it("derives the price locale from the business's country", () => {
	expect(priceLocaleFor("LT")).toBe("lt-Latn-LT-u-nu-latn");
	expect(priceLocaleFor("US")).toBe("en-Latn-US-u-nu-latn");
	expect(priceLocaleFor("XK")).toBe("sq-Latn-XK-u-nu-latn");
	expect(formatMinorUnits(1250, "EUR", priceLocaleFor("LT"))).toBe(
		"12,50\u00a0€",
	);
	expect(formatMinorUnits(1250, "EUR", priceLocaleFor("US"))).toBe("€12.50");
});

it("falls back to en without a country Intl can place", () => {
	expect(priceLocaleFor(null)).toBe("en");
	expect(priceLocaleFor("")).toBe("en");
	expect(priceLocaleFor("LTU")).toBe("en");
	expect(priceLocaleFor("1")).toBe("en");
});

it("keeps Latin digits for a country whose default digits aren't", () => {
	const price = formatMinorUnits(123450, "EUR", priceLocaleFor("EG"));
	expect(price).toMatch(/1,234\.50/);
	expect(price).not.toMatch(/[\u0660-\u0669]/);
});

it("parses typed amounts into minor units", () => {
	expect(parseMinorUnits("25", "EUR")).toEqual({ ok: true, minor: 2500 });
	expect(parseMinorUnits("25.5", "EUR")).toEqual({ ok: true, minor: 2550 });
	expect(parseMinorUnits("25.50", "EUR")).toEqual({ ok: true, minor: 2550 });
	expect(parseMinorUnits(" 25,50 ", "EUR")).toEqual({ ok: true, minor: 2550 });
	expect(parseMinorUnits("0.07", "EUR")).toEqual({ ok: true, minor: 7 });
	expect(parseMinorUnits("19.99", "USD")).toEqual({ ok: true, minor: 1999 });
});

it("rejects more decimals than the currency has", () => {
	expect(parseMinorUnits("25.505", "EUR").ok).toBe(false);
	expect(parseMinorUnits("2500.5", "JPY").ok).toBe(false);
});

it("does not scale zero-decimal currencies when parsing", () => {
	expect(parseMinorUnits("2500", "JPY")).toEqual({ ok: true, minor: 2500 });
});

it("rejects input that isn't a plain amount", () => {
	for (const input of ["", "abc", "-5", "1e3", "€25", "25.5.0"])
		expect(parseMinorUnits(input, "EUR").ok).toBe(false);
});

it("formats minor units back into an editable amount", () => {
	expect(formatAmountInput(2550, "EUR")).toBe("25.50");
	expect(formatAmountInput(7, "EUR")).toBe("0.07");
	expect(formatAmountInput(2500, "JPY")).toBe("2500");
	expect(parseMinorUnits(formatAmountInput(12345, "KWD"), "KWD")).toEqual({
		ok: true,
		minor: 12345,
	});
});
