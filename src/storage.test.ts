import { describe, expect, it } from "vitest";
import { buildSampleDataset } from "./fixtures";
import { READ_ERROR, SAVE_ERROR, STORAGE_KEY, emptyDataset, loadDataset, saveDataset, type KeyValueStore } from "./storage";

function memory(initial: string | null = null): KeyValueStore & { raw: string | null } {
  return {
    raw: initial,
    getItem(key: string) {
      if (key !== STORAGE_KEY) return null;
      return this.raw;
    },
    setItem(key: string, value: string) {
      if (key !== STORAGE_KEY) throw new Error(`unexpected key ${key}`);
      this.raw = value;
    },
  };
}

describe("browser storage", () => {
  it("starts empty when nothing is saved and round-trips the full dataset in one write", () => {
    const store = memory();
    expect(loadDataset(store)).toEqual({ status: "ready", data: emptyDataset() });
    const sample = buildSampleDataset("2026-12-06");
    expect(saveDataset(store, sample)).toEqual({ ok: true });
    expect(loadDataset(store)).toEqual({ status: "ready", data: sample });
    expect(JSON.parse(store.raw ?? "{}")).toMatchObject({ version: 1 });
  });

  it("reports unreadable data and does not overwrite it", () => {
    const store = memory("{");
    expect(loadDataset(store)).toEqual({ status: "unreadable", message: READ_ERROR });
    expect(store.raw).toBe("{");
    store.raw = JSON.stringify({ version: 2, deals: [], contacts: [], notes: [] });
    expect(loadDataset(store).status).toBe("unreadable");
    expect(store.raw).toContain('"version":2');
  });

  it("keeps the previous value when a write fails", () => {
    const store = memory(JSON.stringify(emptyDataset()));
    const failing: KeyValueStore = {
      getItem: (key) => store.getItem(key),
      setItem() {
        throw new Error("quota");
      },
    };
    const result = saveDataset(failing, buildSampleDataset("2026-12-06"));
    expect(result).toEqual({ ok: false, message: SAVE_ERROR });
    expect(loadDataset(store)).toEqual({ status: "ready", data: emptyDataset() });
  });

  it("reports an unreadable store when reading throws", () => {
    const result = loadDataset({
      getItem() {
        throw new Error("blocked");
      },
    });
    expect(result).toEqual({ status: "unreadable", message: READ_ERROR });
  });
});
