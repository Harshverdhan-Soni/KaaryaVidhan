/**
 * Fill the LOCAL emulator database with a small test organisation, so the app
 * can be tried in test mode (`npm run dev:test`). It refuses to run against
 * anything but the emulator on this computer.
 *
 *   npm run emulators      (terminal 1, leave running)
 *   npm run seed:emulator  (terminal 2, once per emulator start)
 *   npm run dev:test       (terminal 2)
 *
 * Every test account signs in with PIN 1111. These are test values for the
 * emulator only; they do not exist in the live database.
 *
 *   ADM01  Test Admin         admin
 *   CH01   Test Centre Head   manager, "view all" on
 *   FLA01  Test FLA           manager, reports to CH01
 *   EMP01  Test Employee One  reports to FLA01
 *   EMP02  Test Employee Two  reports to FLA01
 *   EMP03  Test Employee Three reports to CH01
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const HOST = '127.0.0.1:9000';
const NS = 'demo-kaarya';
const PIN = '1111';

const hash = (empId, pin) => createHash('sha256').update(`kaarya:${empId}:${pin}`).digest('hex');
const now = Date.now();
const DAY = 86400000;

const people = [
  { empId: 'ADM01', name: 'Test Admin', designation: 'Administrator', role: 'admin', reportingTo: '', managerId: null },
  { empId: 'CH01', name: 'Test Centre Head', designation: 'Centre Head', role: 'manager', reportingTo: '', managerId: null, viewAll: true },
  { empId: 'FLA01', name: 'Test FLA', designation: 'Group Head', role: 'manager', reportingTo: 'Test Centre Head', managerId: 'CH01' },
  { empId: 'EMP01', name: 'Test Employee One', designation: 'Project Engineer', role: 'employee', reportingTo: 'Test FLA', managerId: 'FLA01' },
  { empId: 'EMP02', name: 'Test Employee Two', designation: 'Project Engineer', role: 'employee', reportingTo: 'Test FLA', managerId: 'FLA01' },
  { empId: 'EMP03', name: 'Test Employee Three', designation: 'Project Engineer', role: 'employee', reportingTo: 'Test Centre Head', managerId: 'CH01' }
];

const employees = {}, pins = {};
for (const p of people) {
  employees[p.empId] = { ...p, department: 'CINE', active: true, createdAt: now };
  pins[p.empId] = hash(p.empId, PIN);
}

const tasks = {
  T1: {
    id: 'T1', title: 'Test task: Speech pipeline', description: 'Seeded for test mode',
    department: 'CINE', origin: 'assigned', createdBy: 'FLA01', createdAt: now,
    startDate: now - 7 * DAY, deadline: now + 21 * DAY, status: 'active',
    members: {
      EMP01: { state: 'accepted', at: now },
      EMP02: { state: 'pending', at: now }
    },
    activities: {
      A1: { title: 'Collect data', order: 0, progress: 40, blocked: false },
      A2: { title: 'Train model', order: 1, progress: 0, blocked: false }
    }
  }
};

// The functions emulator reads and writes the "demo-kaarya" namespace, which
// does not pick up database.rules.json on its own. Load the rules into it, so
// test mode enforces exactly the rules that would be deployed.
const rules = readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8');
const rr = await fetch(`http://${HOST}/.settings/rules.json?ns=${NS}`, {
  method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: rules
}).catch((e) => { throw new Error(`Emulator not reachable on ${HOST}. Start it with "npm run emulators". (${e.message})`); });
if (!rr.ok) throw new Error(`Loading rules failed: ${rr.status} ${await rr.text()}`);

const res = await fetch(`http://${HOST}/.json?ns=${NS}`, {
  method: 'PUT',
  headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
  body: JSON.stringify({ employees, pins, tasks })
});

if (!res.ok) throw new Error(`Seeding failed: ${res.status} ${await res.text()}`);
console.log(`Loaded the rules and seeded ${people.length} test accounts (PIN ${PIN}) and 1 task into the local emulator.`);
