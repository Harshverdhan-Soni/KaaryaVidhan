import { useState } from 'react';
import { useAuthed } from './lib/auth';
import { useDb } from './lib/useDb';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import TaskDetail from './pages/TaskDetail';
import TaskForm from './pages/TaskForm';
import Templates from './pages/Templates';
import MyDay from './pages/MyDay';
import Team from './pages/TeamReports';
import ThisWeek from './pages/ThisWeek';
import WeeklyReport from './pages/WrapUp';
import { Avatar, Modal, Field, ThemeToggle } from './components/ui';
import { LogoMark } from './components/Logo';
import NotificationBell from './components/NotificationBell';
import { httpsCallable } from 'firebase/functions';
import { fns, auth } from './lib/firebase';
import { signInWithCustomToken } from 'firebase/auth';

function Header({ me, role, onLogout, onProfile, onOpenTask, onHome }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/85 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <button onClick={onHome} title="Back to tasks" aria-label="Back to tasks"
                className="flex items-center gap-3 rounded-lg -m-1 p-1 hover:bg-sky">
          <LogoMark size={36} />
          <div className="min-w-0 text-left">
            <p className="font-display text-[15px] font-bold leading-tight tracking-tight sm:text-base">
              <span className="text-ink">Kaarya</span><span className="text-blue">Vidhan</span>
            </p>
            <p className="hidden font-mono text-[10px] uppercase tracking-[.12em] text-muted sm:block">
              Employees Task Tracker
            </p>
          </div>
        </button>
        <div className="ml-auto flex items-center gap-1">
          <a href="https://kaaryavidhanworklog.netlify.app/" target="_blank" rel="noopener noreferrer"
             className="btn-ghost !px-2.5 text-xs" title="Open the Work Log app (daily activities & weekly report)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
                 strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
              <path d="M15 3h6v6" /><path d="M10 14 21 3" />
            </svg>
            <span className="hidden sm:inline">Work Log</span>
          </a>
          <ThemeToggle />
          <NotificationBell me={me} onOpenTask={onOpenTask} />
        </div>
        <button className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-sky" onClick={onProfile}>
          <span className="hidden text-right sm:block">
            <span className="block text-xs font-medium leading-tight">{me.name}</span>
            <span className="block font-mono text-[10px] text-muted">
              {me.empId} · {role === 'admin' ? 'Admin' : role === 'manager' ? 'Manager' : me.designation || 'Employee'}
            </span>
          </span>
          <Avatar emp={me} size={32} ring />
        </button>
        <button className="btn-ghost !px-2.5 text-xs" onClick={onLogout}>Sign out</button>
      </div>
    </header>
  );
}

function ProfileModal({ open, onClose, me, role }) {
  const [pin, setPin] = useState('');
  const [msg, setMsg] = useState('');
  const save = async () => {
    try {
      const { data } = await httpsCallable(fns, 'setPin')({ empId: me.empId, pin });
      if (data?.token) await signInWithCustomToken(auth, data.token);   // other devices are signed out; this one stays in
      setMsg('PIN changed. Other devices are signed out.'); setPin('');
    }
    catch { setMsg('Could not change your PIN.'); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Your account">
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Avatar emp={me} size={48} ring />
          <div>
            <p className="font-display font-semibold">{me.name}</p>
            <p className="font-mono text-[11px] text-muted">{me.empId} · {me.designation}</p>
            <p className="font-mono text-[11px] text-muted">{me.department}</p>
          </div>
        </div>
        <p className="text-[11px] text-muted">
          Your colour is fixed to your Employee ID — it is how your contribution shows up on every
          task you touch. Role: <b className="text-ink">{role}</b>.
        </p>
        <div className="border-t border-line pt-4">
          <Field label="Change your PIN" hint="4 to 6 digits">
            <input className="field font-mono tracking-[.4em]" inputMode="numeric" value={pin}
                   onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} />
          </Field>
          {msg && <p className="mt-2 rounded-lg bg-ok/10 px-3 py-2 text-xs text-ok">{msg}</p>}
          <button className="btn-primary mt-3 w-full" disabled={pin.length < 4} onClick={save}>Change PIN</button>
        </div>
      </div>
    </Modal>
  );
}

export default function App() {
  const { me, role, loading, logout } = useAuthed();
  const employees = useDb('employees', !!me);
  const [view, setView]     = useState('tasks');
  const [logTarget, setLogTarget] = useState(null);   // This Week's "Log" opens My Day on that activity
  const [layout, setLayout] = useState('cards');   // cards | list — shared across Tasks & Templates
  const [open, setOpen]     = useState(null);   // open task id
  const [form, setForm]     = useState(false);
  const [prefill, setPrefill] = useState(null);
  const [prof, setProf]     = useState(false);
  const live = useDb(open ? `tasks/${open}` : null, !!open);

  if (loading) return <div className="grid min-h-dvh place-items-center text-sm text-muted">Loading…</div>;
  if (!me) return <Login />;

  const isAdmin = role === 'admin';
  // Team logs: managers see their reports; admins and anyone with "view all"
  // (the Centre Head) see everyone. The database rule is the real boundary.
  const seesTeam = isAdmin || role === 'manager' || me.viewAll === true;
  const tabs = [
    ['tasks', 'Tasks'],
    ['myday', 'My Day'],
    ['week', 'This Week'],
    ['wrapup', 'Weekly report'],
    ...(seesTeam ? [['team', 'Team']] : []),
    ...(isAdmin ? [['people', 'Employees']] : []),
    ...(isAdmin || role === 'manager' ? [['templates', 'Templates']] : [])
  ];

  return (
    <div className="min-h-dvh">
      <Header me={me} role={role} onLogout={logout} onProfile={() => setProf(true)}
              onOpenTask={(id) => { setView("tasks"); setOpen(id); }}
              onHome={() => { setOpen(null); setView('tasks'); }} />

      <main className="mx-auto max-w-6xl px-4 py-5">
        {open && live && (
          <TaskDetail task={{ ...live, id: open }} employees={employees}
                      isAdmin={isAdmin} onClose={() => setOpen(null)} />
        )}
        {/* The list stays mounted (just hidden) while a task is open, so its
            filters, search and page survive the round trip back. */}
        <div className={open && live ? 'hidden' : ''}>
            <div className="mb-4 flex items-center gap-2">
              <div className="inline-flex flex-wrap gap-1 rounded-xl bg-blue/[.07] p-1">
                {tabs.map(([v, l]) => (
                  <button key={v} className={`tab ${view === v ? 'tab-on' : ''}`} onClick={() => { setLogTarget(null); setView(v); }}>{l}</button>
                ))}
              </div>
              {view === 'tasks' && (
                <button className="btn-primary ml-auto text-xs" onClick={() => { setPrefill(null); setForm(true); }}>
                  {role === 'employee' ? '+ Add a task' : '+ Create and assign'}
                </button>
              )}
            </div>

            {view === 'myday'
              ? <MyDay me={me} logTarget={logTarget} />
              : view === 'week'
              ? <ThisWeek me={me} onLog={(t) => { setLogTarget(t); setView('myday'); }} />
              : view === 'wrapup'
              ? <WeeklyReport me={me} />
              : view === 'team' && seesTeam
              ? <Team me={me} role={role} employees={employees} />
              : view === 'people' && isAdmin
              ? <Employees employees={employees} />
              : view === 'templates' && (isAdmin || role === 'manager')
                ? <Templates onUse={(t) => { setPrefill(t); setForm(true); }} layout={layout} onLayout={setLayout} />
                : <Dashboard role={role} me={me} employees={employees} onOpen={(t) => setOpen(t.id)} layout={layout} onLayout={setLayout} />}
        </div>
      </main>

      <TaskForm open={form} onClose={() => { setForm(false); setPrefill(null); }} employees={employees} me={me}
                role={role} prefill={prefill} onCreated={(id) => { setView('tasks'); setOpen(id); }} />
      <ProfileModal open={prof} onClose={() => setProf(false)} me={me} role={role} />

      <footer className="mx-auto max-w-6xl px-4 pb-8 pt-4">
        <p className="font-mono text-[10px] uppercase tracking-[.14em] text-muted">
          KaaryaVidhan · C-DAC · Ministry of Electronics &amp; Information Technology
        </p>
      </footer>
    </div>
  );
}
