// Self-check for the pure parts: npx tsx src/server/member-activity.check.ts
import assert from "node:assert/strict";
import { activityGrid, badgesFor } from "./member-activity";

const none = { articles: 0, answers: 0, topics: 0, solved: 0, events: 0, teams: 0 };
assert.deepEqual(badgesFor(none), []);
assert.equal(badgesFor({ ...none, articles: 1 })[0].name, "First article");
assert.equal(badgesFor({ ...none, articles: 5 })[0].name, "Writer");
assert.equal(badgesFor({ ...none, articles: 20 })[0].name, "Prolific writer");
assert.deepEqual(badgesFor({ ...none, answers: 9, topics: 24, events: 4 }), []);
assert.equal(badgesFor({ ...none, answers: 10, solved: 1, topics: 25, events: 5, teams: 1 }).length, 5);

const today = new Date("2026-11-20T12:00:00Z"); // a Friday
const cells = activityGrid(new Map([["2026-11-20", 3], ["2026-11-19", 1], ["2020-01-01", 9]]), today);
assert.equal(cells.length, 52 * 7 + 6, "52 full weeks plus this week up to Friday");
assert.equal(new Date(cells[0].date).getUTCDay(), 0, "starts on a Sunday");
assert.equal(cells.at(-1)!.date, "2026-11-20");
assert.equal(cells.at(-1)!.level, 4, "the busiest day is the darkest");
assert.equal(cells.at(-2)!.level, 2);
assert.equal(cells.filter((c) => c.n > 0).length, 2, "days outside the grid are ignored");
console.log("member-activity ok");
