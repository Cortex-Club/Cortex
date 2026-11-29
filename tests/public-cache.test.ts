import { describe, expect, it } from "vitest";
import { _pack, _unpack } from "@/lib/public-cache";

describe("public cache packing", () => {
  it("round-trips Dates, nested and in arrays, and leaves look-alike strings alone", () => {
    const d = new Date("2026-11-29T10:00:00.000Z");
    const v = { at: d, list: [{ startsAt: d, title: "2026-11-29T10:00:00.000Z" }], none: null, n: 3, obj: { $date: "x", other: 1 } };
    const out = _unpack<typeof v>(_pack(v));
    expect(out.at).toBeInstanceOf(Date);
    expect(out.at.getTime()).toBe(d.getTime());
    expect(out.list[0].startsAt).toBeInstanceOf(Date);
    expect(out.list[0].title).toBe("2026-11-29T10:00:00.000Z");
    expect(out.obj).toEqual({ $date: "x", other: 1 });
    expect(out.none).toBeNull();
  });
});
