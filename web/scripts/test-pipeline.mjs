// Check of the pipeline helpers: `node scripts/test-pipeline.mjs` (no server needed).
import assert from "node:assert/strict";
import { endOf, pathTo } from "../src/lib/pipeline/steps.ts";

const step = (id, parent) => ({ id, type: "drop_duplicates", params: {}, inputs: parent ? [parent] : [] });
// file -> a -> b -> c, and a second branch a -> d
const steps = [step("a"), step("b", "a"), step("d", "a"), step("c", "b")];

assert.deepEqual(pathTo(steps, "c").map((s) => s.id), ["a", "b", "c"]);
assert.deepEqual(pathTo(steps, "d").map((s) => s.id), ["a", "d"]);
assert.deepEqual(pathTo(steps, "source"), []);
assert.equal(pathTo(steps, "gone"), null);
assert.equal(pathTo([step("x", "y"), step("y", "x")], "x"), null); // a loop never ends, so it is refused
assert.equal(endOf(steps), "c");
assert.equal(endOf([]), "source");
assert.equal(endOf([...steps, step("alone", "none")]), "c"); // a step added on its own, not linked yet, is not the end
assert.equal(endOf([step("alone", "none")]), "source");
// A file node merged into the main branch is not the end, even when it comes last in the list.
const merge = { id: "m", type: "merge", params: { dataset: "d", step: "f" }, inputs: [] };
assert.equal(endOf([merge, { id: "f", type: "file", params: {}, inputs: [] }]), "m");
console.log("pipeline helpers: ok");
