import test from "node:test";
import assert from "node:assert/strict";
import {
  localSnapshotSupersedesRemote,
  snapshotContentKey,
} from "../src/lib/appDataSnapshot";

test("snapshotContentKey treats a missing key and an explicit null as equal", () => {
  assert.equal(
    snapshotContentKey({ odds_local_scanned: null, odds_online_scanned: "[]" }),
    snapshotContentKey({ odds_online_scanned: "[]", odds_local_scanned: null })
  );
  assert.equal(
    snapshotContentKey({ a: null }),
    snapshotContentKey({})
  );
  assert.notEqual(
    snapshotContentKey({ odds_local_scanned: "[]" }),
    snapshotContentKey({ odds_local_scanned: null })
  );
});

test("localSnapshotSupersedesRemote keeps a newer local clear over stale cloud rows", () => {
  const local = { odds_local_scanned: null, odds_online_scanned: "[]" };
  const remote = { odds_local_scanned: JSON.stringify([{ homeTeam: "A" }]), odds_online_scanned: "[]" };
  assert.equal(localSnapshotSupersedesRemote(local, remote, 2000, 1000), true);
});

test("localSnapshotSupersedesRemote lets a newer cloud copy win", () => {
  const local = { odds_local_scanned: null };
  const remote = { odds_local_scanned: JSON.stringify([{ homeTeam: "A" }]) };
  assert.equal(localSnapshotSupersedesRemote(local, remote, 1000, 2000), false);
  assert.equal(localSnapshotSupersedesRemote(local, remote, 1000, 1000), false);
});

test("localSnapshotSupersedesRemote does nothing when the snapshots already match", () => {
  const snapshot = { odds_local_scanned: JSON.stringify([{ homeTeam: "A" }]) };
  assert.equal(localSnapshotSupersedesRemote(snapshot, { ...snapshot }, 2000, 1000), false);
});

test("localSnapshotSupersedesRemote ignores a device that never edited the slot", () => {
  const local = { odds_local_scanned: null };
  const remote = { odds_local_scanned: JSON.stringify([{ homeTeam: "A" }]) };
  assert.equal(localSnapshotSupersedesRemote(local, remote, 0, 1000), false);
  assert.equal(localSnapshotSupersedesRemote(local, remote, Number.NaN, 1000), false);
});
