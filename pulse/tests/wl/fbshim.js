// Minimal stand-in for the Firebase compat SDK, talking to the test harness's mock Firestore at https://mock.local
(function () {
  const USER = { uid: 'UID1', email: 'harshverdhans@cdac.in' };
  const j = (u, o) => fetch('https://mock.local' + u, o).then((r) => r.json());
  const snap = (d) => ({ exists: !!d.state, data: () => (d.state ? { state: d.state } : undefined), metadata: { hasPendingWrites: false } });
  const docRef = { get: () => j('/doc').then(snap),
    set: (o) => j('/set', { method: 'POST', body: JSON.stringify({ state: o.state }) }),
    onSnapshot(cb) { let last = null; const t = setInterval(async () => { const d = await j('/doc'); if (d.updateTime !== last) { last = d.updateTime; cb(snap(d)); } }, 400); return () => clearInterval(t); } };
  const auth = { onAuthStateChanged(cb) { setTimeout(() => cb(USER), 50); }, signOut() {}, signInWithEmailAndPassword: () => Promise.resolve(), createUserWithEmailAndPassword: () => Promise.resolve() };
  const fs = () => ({ collection: () => ({ doc: () => docRef }) });
  fs.FieldValue = { serverTimestamp: () => null };
  window.firebase = { initializeApp() {}, auth: () => auth, firestore: fs };
})();
