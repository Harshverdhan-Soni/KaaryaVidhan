import { initializeApp } from 'firebase/app';
import { getDatabase, connectDatabaseEmulator } from 'firebase/database';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFunctions, connectFunctionsEmulator } from 'firebase/functions';

const cfg = {
  apiKey:            import.meta.env.VITE_FB_API_KEY,
  authDomain:        import.meta.env.VITE_FB_AUTH_DOMAIN,
  databaseURL:       import.meta.env.VITE_FB_DATABASE_URL,
  projectId:         import.meta.env.VITE_FB_PROJECT_ID,
  storageBucket:     import.meta.env.VITE_FB_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FB_MESSAGING_SENDER_ID,
  appId:             import.meta.env.VITE_FB_APP_ID
};

export const app  = initializeApp(cfg);
export const db   = getDatabase(app);
export const auth = getAuth(app);
export const fns  = getFunctions(app, import.meta.env.VITE_FN_REGION || 'asia-south1');

/* Local test mode (`npm run dev:test`, settings in .env.emulator): every read,
   write, sign-in and function call goes to the emulators on this computer, never
   to the live project. A production build never sets this flag. */
export const TEST_MODE = import.meta.env.VITE_USE_EMULATORS === 'true';
if (TEST_MODE) {
  connectDatabaseEmulator(db, '127.0.0.1', 9000);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  document.title = '[TEST] ' + document.title;
}
