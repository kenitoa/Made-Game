import { copyBase, emptyBase, isBase, migrateExpedition, migrateWorkshop, type Base } from "./base";
import { isPlot, type Plot } from "./estate";

export type Zone = "H" | "S" | "R" | "O";

export interface Progress {
  zone: Zone;
  x: number;
  y: number;
  flags: string[];
  seconds: number;
  schema?: number;
  base?: Base;
  plot?: Plot;
}

interface Slot {
  revision: number;
  current: unknown;
  previous: unknown;
}

interface PendingSave {
  progress: Progress;
  completion: Promise<void>;
}

const databaseName = "astranoid";
const storeName = "progress";
const slotKey = "game";
// The snapshot version is independent of the IndexedDB store and tab revision.
const schema = 5;

let revision = 0;
let operationQueue = Promise.resolve();
let pendingSave: PendingSave | undefined;
let baseCommit: Promise<void> | undefined;
export let recovered = false;

export function isProgress(value: unknown): value is Progress {
  if (typeof value !== "object" || value === null) return false;

  const { zone, x, y, flags, seconds, schema: version, base, plot } = value as Partial<Progress>;
  if (plot !== undefined && version !== schema) return false;
  if (zone !== "H" && zone !== "S" && zone !== "R" && zone !== "O") return false;
  if (typeof x !== "number" || !(x >= 0 && x <= 1600)) return false;
  if (typeof y !== "number" || !(y >= 0 && y <= 900)) return false;
  if (typeof seconds !== "number" || !Number.isFinite(seconds) || seconds < 0) return false;
  if (!Array.isArray(flags)) return false;

  for (const flag of flags) {
    if (typeof flag !== "string") return false;
  }
  if (version === undefined) return base === undefined;
  if (version === 2 || version === 3) {
    const migrated = version === 2 ? migrateWorkshop(base) : migrateExpedition(base);
    return !!migrated && (!migrated.accepted || flags.includes("H02"));
  }
  return (version === schema || version === 4) && isBase(base) && (!base.accepted || flags.includes("H02"))
    && (plot === undefined || isPlot(plot, base));
}

function parseSlot(value: unknown): Slot | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "object" || value === null || !("revision" in value)) {
    throw new Error("저장 데이터의 판본을 확인할 수 없습니다.");
  }
  const storedRevision = value.revision;
  if (typeof storedRevision !== "number" || !Number.isSafeInteger(storedRevision) || storedRevision < 1) {
    throw new Error("저장 데이터의 판본을 확인할 수 없습니다.");
  }
  const slot = value as Slot;
  for (const record of [slot.current, slot.previous]) {
    if (record && typeof record === "object" && "schema" in record &&
        typeof record.schema === "number" && record.schema > schema) {
      throw new Error("더 최신 버전의 저장 기록입니다. 게임을 업데이트한 뒤 다시 열어 주세요.");
    }
  }
  return slot;
}

function latestValid(slot: Slot | undefined): Progress | null {
  if (!slot) return null;
  if (isProgress(slot.current)) return slot.current;
  if (isProgress(slot.previous)) return slot.previous;
  throw new Error("유효한 저장 기록을 찾을 수 없습니다.");
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    let blocked = false;

    request.onblocked = () => {
      blocked = true;
      reject(new Error("다른 탭을 닫은 뒤 저장소를 다시 열어 주세요."));
    };
    request.onupgradeneeded = () => {
      if (blocked) {
        request.transaction?.abort();
        return;
      }
      request.result.createObjectStore(storeName);
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      if (blocked) {
        request.result.close();
        return;
      }
      resolve(request.result);
    };
  });
}

async function accessSlot<T>(
  mode: "readonly" | "readwrite",
  access: (slot: Slot | undefined, store: IDBObjectStore) => T,
): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(storeName, mode);
      const store = transaction.objectStore(storeName);
      const request = store.get(slotKey);
      let result: T;
      let failure: unknown;

      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error("저장소 작업이 중단되었습니다."));
      request.onsuccess = () => {
        try {
          result = access(parseSlot(request.result), store);
        } catch (error) {
          failure = error;
          transaction.abort();
        }
      };
    });
  } finally {
    database.close();
  }
}

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = operationQueue.then(operation);
  operationQueue = result.then(() => undefined, () => undefined);
  return result;
}

export function load(): Promise<Progress | null> {
  pendingSave = undefined;
  return enqueue(async () => {
    const slot = await accessSlot("readonly", (stored) => stored);
    const progress = latestValid(slot);
    revision = slot?.revision ?? 0;
    recovered = !!slot && progress !== slot.current;
    // Leave the original record untouched until the first successful save.
    if (progress && progress.schema === undefined) return { ...progress, schema, base: emptyBase() };
    if (progress?.schema === 2) return { ...progress, schema, base: migrateWorkshop(progress.base) };
    if (progress?.schema === 3) return { ...progress, schema, base: migrateExpedition(progress.base) };
    if (progress?.schema === 4 && progress.base) return { ...progress, schema, base: { ...progress.base, grants: progress.base.grants ?? 0 } };
    return progress;
  });
}

function snapshot(data: Progress, base = data.base ?? emptyBase()): Progress {
  // Plot edits replace the array and changed part. Autosaves can share it
  // until IndexedDB snapshots it, just like the immutable placement data.
  const { zone, x, y, flags, seconds, plot } = data;
  const progress = { zone, x, y, flags, seconds, schema: data.schema ?? schema, base, plot };
  if (progress.schema !== schema || !isProgress(progress)) throw new Error("저장할 진행 기록이 유효하지 않습니다.");
  return { ...progress, flags: flags.slice(), base: copyBase(base) };
}

async function write(progress: Progress): Promise<void> {
  revision = await accessSlot("readwrite", (slot, store) => {
    const storedRevision = slot?.revision ?? 0;
    if (storedRevision !== revision) {
      throw new Error("다른 탭에서 진행 기록이 변경되었습니다. 다시 불러와 주세요.");
    }
    const nextRevision = storedRevision + 1;
    if (!Number.isSafeInteger(nextRevision)) throw new Error("저장 판본 한도에 도달했습니다.");
    const nextSlot: Slot = { revision: nextRevision, current: progress, previous: latestValid(slot) };
    store.put(nextSlot, slotKey);
    return nextRevision;
  });
}

// Building transactions form a barrier between groups of position saves.
// Neither the player nor an autosave sees a new base before IDB commits it.
async function commit(progress: Progress, publish: () => void): Promise<void> {
  if (baseCommit) throw new Error("이전 기지 작업을 저장하고 있습니다.");
  pendingSave = undefined;
  baseCommit = enqueue(async () => {
    await write(progress);
    publish();
  });
  try {
    await baseCommit;
  } finally {
    baseCommit = undefined;
  }
}

export async function saveBase(data: Progress, next: Base): Promise<void> {
  const progress = snapshot(data, next);
  await commit(progress, () => { data.base = progress.base; });
}

export async function savePlot(data: Progress, next: Plot): Promise<void> {
  if (data.plot && next.theme !== data.plot.theme) throw new Error('이미 소유한 부지가 있습니다.');
  await commit(snapshot({ ...data, plot:next }), () => { data.plot = next; });
}

export async function save(data: Progress): Promise<void> {
  if (baseCommit) await baseCommit;
  const progress = snapshot(data);
  if (pendingSave) {
    pendingSave.progress = progress;
    return pendingSave.completion;
  }

  const pending: PendingSave = {
    progress,
    completion: enqueue(async () => {
      if (pendingSave === pending) pendingSave = undefined;
      await write(pending.progress);
    }),
  };
  pendingSave = pending;
  return pending.completion;
}
