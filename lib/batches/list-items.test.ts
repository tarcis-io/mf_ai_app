import { describe, expect, it } from "vitest";

import { toBatchListItems } from "./list-items";
import { makeBatch } from "@/test/factories";

describe("toBatchListItems", () => {
  it("projects each batch to the row fields and formats the date on the server", () => {
    // Only the fields a row needs survive (no user_id / error_message), and
    // `createdLabel` is the server-formatted date (en-GB, UTC).
    expect(toBatchListItems([makeBatch()])).toEqual([
      {
        id: "3f2504e0-4f89-41d3-9a0c-0305e82c3301",
        name: "Spring run",
        status: "created",
        created: "2026-01-15T09:30:00Z",
        createdLabel: "15 Jan 2026",
      },
    ]);
  });

  it("sorts newest-first by parsed timestamp, not lexically", () => {
    // Chosen so lexical and chronological order disagree: `b`'s string sorts
    // after `a`'s, but `+02:00` makes it 08:30 UTC — earlier than `a`'s 09:30 Z.
    const a = makeBatch({ id: "a", created: "2026-01-15T09:30:00Z" });
    const b = makeBatch({ id: "b", created: "2026-01-15T10:30:00+02:00" });

    // A lexical sort would put `b` first; the parsed sort puts the newer `a` first.
    expect(toBatchListItems([b, a]).map((item) => item.id)).toEqual(["a", "b"]);
  });

  it("sorts a copy, leaving the input array order untouched", () => {
    const input = [
      makeBatch({ id: "jan", created: "2026-01-01T00:00:00Z" }),
      makeBatch({ id: "feb", created: "2026-02-01T00:00:00Z" }),
    ];

    const result = toBatchListItems(input);

    // Output is newest-first (feb, jan)...
    expect(result.map((item) => item.id)).toEqual(["feb", "jan"]);
    // ...but the caller's array is unchanged.
    expect(input.map((batch) => batch.id)).toEqual(["jan", "feb"]);
  });

  it("echoes an unparseable timestamp rather than rendering 'Invalid Date'", () => {
    const [item] = toBatchListItems([makeBatch({ created: "not-a-date" })]);
    expect(item?.createdLabel).toBe("not-a-date");
  });
});
