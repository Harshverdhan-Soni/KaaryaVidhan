import { useEffect, useState } from 'react';
import { ref, onValue, query, orderByKey, startAt, endAt } from 'firebase/database';
import { db } from './firebase';

/** Live subscription to a path. Pass enabled=false to skip the listener. */
export function useDb(path, enabled = true) {
  const [val, setVal] = useState(null);
  useEffect(() => {
    if (!enabled || !path) { setVal(null); return; }
    return onValue(ref(db, path), (s) => setVal(s.val()));
  }, [path, enabled]);
  return val;
}

/** Same, but keyed objects come back as an array with id folded in. */
export function useList(path, enabled = true) {
  const v = useDb(path, enabled);
  return Object.entries(v || {}).map(([id, o]) => ({ id, ...o }));
}

/** Live subscription to the children of `path` whose keys fall in [from, to]
 *  (inclusive). Used for date-keyed nodes such as /dailyLogs/{empId}. */
export function useDbRange(path, from, to, enabled = true) {
  const [val, setVal] = useState(null);
  useEffect(() => {
    if (!enabled || !path || !from || !to) { setVal(null); return; }
    const q = query(ref(db, path), orderByKey(), startAt(from), endAt(to));
    return onValue(q, (s) => setVal(s.val()), () => setVal(null));
  }, [path, from, to, enabled]);
  return val;
}
