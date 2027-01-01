/** Stable application identity, independent of the current list position. */
export type RowId = string | number;
export type Resolution = 'local' | 'remote';

/** Full snapshots. A missing row is represented by undefined. */
export type Conflict<Row> = {
  id: RowId;
  kind: 'field' | 'local-delete' | 'remote-delete' | 'concurrent-add';
  field?: Extract<keyof Row, string>;
  base: Row | undefined;
  local: Row | undefined;
  remote: Row | undefined;
};

export interface RebaseOptions<Row extends object> {
  /** Last server snapshot before local edits. */
  base: readonly Row[];
  /** Current form values, including unsaved edits. */
  local: readonly Row[];
  /** New server snapshot. */
  remote: readonly Row[];
  getRowId: (row: Row) => RowId;
  /** Return undefined to keep the conflict open with a local preview. */
  resolve?: (conflict: Conflict<Row>) => Resolution | undefined;
}

export interface RebaseResult<Row> {
  rows: Row[];
  /** Only the unresolved conflicts. */
  conflicts: Conflict<Row>[];
  /** IDs of rows that differ from remote, including deletions. Order changes are ignored. */
  dirtyIds: RowId[];
  canSave: boolean;
}

const missing = Symbol('missing');

function isObject(value: unknown): value is object {
  return value !== null && typeof value === 'object';
}

function read(record: object, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(record, key)
    ? (record as Record<string, unknown>)[key]
    : missing;
}

// Reject values that could be silently dropped or incorrectly treated as empty records.
// Check descriptors before reading properties so validation never evaluates a getter.
function validateData(root: unknown, source: string): void {
  const active = new WeakSet<object>();
  const heights = new WeakMap<object, number>();

  function visit(value: unknown, depth: number): number {
    if (value == null || typeof value === 'string' || typeof value === 'boolean') return -1;
    if (typeof value === 'number' && Number.isFinite(value)) return -1;
    if (!isObject(value)) throw new TypeError(`${source} contains a non-JSON value`);
    // A shared subtree can reappear at a deeper path than its first occurrence.
    const known = heights.get(value);
    if (depth + (known ?? 0) > 256) throw new RangeError(`${source} exceeds 256 levels of nesting`);
    if (known !== undefined) return known;
    if (active.has(value)) throw new TypeError(`${source} contains a cycle`);

    const array = Array.isArray(value);
    const prototype = Object.getPrototypeOf(value);
    if (array ? prototype !== Array.prototype : prototype !== null && prototype !== Object.prototype) {
      throw new TypeError(`${source} must contain only plain objects and arrays`);
    }

    active.add(value);
    let count = 0;
    let height = 0;
    for (const key of Reflect.ownKeys(value)) {
      if (array && key === 'length') continue;
      const property = Object.getOwnPropertyDescriptor(value, key);
      if (typeof key !== 'string' || !property?.enumerable || !('value' in property)) {
        throw new TypeError(`${source} requires enumerable string data properties`);
      }
      // Reflect.ownKeys lists array indices first, in increasing order.
      if (array && key !== String(count)) {
        throw new TypeError(`${source} contains a sparse array or an extra array property`);
      }
      height = Math.max(height, 1 + visit(property.value, depth + 1));
      count++;
    }
    if (array && value.length !== count) throw new TypeError(`${source} contains a sparse array`);
    active.delete(value);
    heights.set(value, height);
    return height;
  }

  visit(root, -1);
}

function indexRows<Row extends object>(
  rows: readonly Row[],
  getRowId: (row: Row) => RowId,
  source: string,
): Map<RowId, Row> {
  if (!Array.isArray(rows)) throw new TypeError(`${source} must be an array`);
  validateData(rows, source);
  const byId = new Map<RowId, Row>();
  for (let index = 0; index < rows.length; index++) {
    const row: Row = rows[index];
    if (!isObject(row) || Array.isArray(row)) {
      throw new TypeError(`${source}[${index}] must be a plain object`);
    }
    const id = getRowId(row);
    if (typeof id === 'string' ? id.trim() === '' : !Number.isFinite(id)) {
      throw new TypeError(`Invalid row ID in ${source}[${index}]. Expected a nonempty string or finite number`);
    }
    if (byId.has(id)) throw new TypeError(`Duplicate row ID in ${source}[${index}]`);
    byId.set(id, row);
  }
  return byId;
}

/** Memoize shared subtrees only for the lifetime of this rebase. */
function createEqualityCheck() {
  const seen = new WeakMap<object, WeakSet<object>>();
  function equal(left: unknown, right: unknown): boolean {
    if (left === right) return true;
    if (!isObject(left) || !isObject(right) || Array.isArray(left) !== Array.isArray(right)) return false;
    if (seen.get(left)?.has(right)) return true;
    const keys = Object.keys(left);
    if (keys.length !== Object.keys(right).length) return false;
    for (const key of keys) {
      if (!equal(read(left, key), read(right, key))) return false;
    }
    if (!seen.has(left)) seen.set(left, new WeakSet());
    seen.get(left)!.add(right);
    return true;
  }
  return equal;
}

/**
 * Three-way merge by stable row ID, then by top-level field.
 * The remote order wins. Retained local-only rows follow in local order.
 * Nested objects and arrays are atomic fields compared by value.
 * Treat snapshots as immutable: unchanged rows and nested values may be shared.
 */
export function rebaseRows<Row extends object>(options: RebaseOptions<Row>): RebaseResult<Row> {
  const { getRowId, resolve } = options;
  if (typeof getRowId !== 'function') throw new TypeError('getRowId must be a function');
  if (resolve !== undefined && typeof resolve !== 'function') throw new TypeError('resolve must be a function');
  const original = indexRows(options.base, getRowId, 'base');
  const edits = indexRows(options.local, getRowId, 'local');
  const fresh = indexRows(options.remote, getRowId, 'remote');
  const equal = createEqualityCheck();
  const conflicts: Conflict<Row>[] = [];
  const rows: Row[] = [];
  const dirtyIds: RowId[] = [];

  function choose(conflict: Conflict<Row>): Resolution {
    const decision = resolve?.(conflict);
    if (decision === 'local' || decision === 'remote') return decision;
    if (decision !== undefined) throw new TypeError('resolve must return "local", "remote" or undefined');
    conflicts.push(conflict);
    return 'local';
  }

  function merge(id: RowId, base?: Row, local?: Row, remote?: Row): Row | undefined {
    if (equal(local, remote) || equal(local, base)) return remote;
    if (equal(remote, base)) return local;
    if (!base || !local || !remote) {
      const kind = !base ? 'concurrent-add' : !local ? 'local-delete' : 'remote-delete';
      return choose({ id, kind, base, local, remote }) === 'remote' ? remote : local;
    }

    const merged: Row = Object.create(Object.getPrototypeOf(remote));
    for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
      const before = read(base, key);
      const mine = read(local, key);
      const theirs = read(remote, key);
      let value = mine;
      if (equal(mine, theirs) || equal(mine, before)) {
        value = theirs;
      } else if (!equal(theirs, before)) {
        const field = key as Extract<keyof Row, string>;
        if (choose({ id, kind: 'field', field, base, local, remote }) === 'remote') value = theirs;
      }
      // Define own data properties, even for keys such as "__proto__".
      if (value !== missing) {
        Object.defineProperty(merged, key, { value, enumerable: true, writable: true, configurable: true });
      }
    }
    if (getRowId(merged) !== id) throw new TypeError('getRowId must be stable across merged fields');
    return merged;
  }

  for (const id of new Set([...fresh.keys(), ...edits.keys()])) {
    const remote = fresh.get(id);
    const row = merge(id, original.get(id), edits.get(id), remote);
    if (row !== undefined) rows.push(row);
    if (!equal(row, remote)) dirtyIds.push(id);
  }
  return { rows, conflicts, dirtyIds, canSave: conflicts.length === 0 };
}
