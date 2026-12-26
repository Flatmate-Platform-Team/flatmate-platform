const { test } = require("node:test");
const assert = require("node:assert/strict");
const { orderedMatchPair } = require("../dist/discovery/match-pair.js");
const { splitMessagePage } = require("../dist/messages/message-page.js");

test("both members produce the same match key", () => {
  assert.deepEqual(orderedMatchPair("b", "a"), ["a", "b"]);
  assert.deepEqual(orderedMatchPair("a", "b"), ["a", "b"]);
});

test("history pages are chronological and retain the oldest cursor", () => {
  const rows = Array.from({ length: 51 }, (_, i) => ({ id: String(51 - i) }));
  const page = splitMessagePage(rows);
  assert.equal(page.messages.length, 50);
  assert.equal(page.messages[0].id, "2");
  assert.equal(page.messages[49].id, "51");
  assert.equal(page.nextCursor, "2");
  assert.equal(rows[0].id, "51");
});

test("the last or empty page has no cursor", () => {
  assert.deepEqual(splitMessagePage([]), { messages: [], nextCursor: null });
  assert.equal(splitMessagePage([{ id: "a" }]).nextCursor, null);
});
