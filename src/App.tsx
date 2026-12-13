import { useCallback, useEffect, useState } from 'react';
import { ShadowLogo } from './components/ShadowLogo';
import { Icon, Toast } from './components/ui';
import { DataProvider, useData } from './data/store';
import { useAuth } from './hooks/useAuth';
import { Auth } from './views/Auth';
import { Debts } from './views/Debts';
import { Home } from './views/Home';
import { Plan } from './views/Plan';
import { Register } from './views/Register';
import { Settings } from './views/Settings';

export type View = 'inicio' | 'registrar' | 'deudas' | 'plan';

const NAV: { view: View; label: string; short: string; icon: string }[] = [
  { view: 'inicio', label: 'Diagnóstico', short: 'Inicio', icon: 'home' },
  { view: 'registrar', label: 'Registrar gasto', short: 'Registrar', icon: 'mic' },
  { view: 'deudas', label: 'Deudas y presupuesto', short: 'Deudas', icon: 'layers' },
  { view: 'plan', label: 'Inversión y plan 12M', short: 'Plan', icon: 'trend' },
];

function readView(): View {
  const v = new URLSearchParams(window.location.search).get('v');
  return NAV.some((n) => n.view === v) ? (v as View) : 'inicio';
}

export default function App() {
  const { session, ready } = useAuth();
  if (!ready) return <Splash />;
  if (!session) return <Auth />;
  return (
    <DataProvider key={session.user.id} userId={session.user.id}>
      <Shell email={session.user.email} />
    </DataProvider>
  );
}

function Splash() {
  return (
    <div className="splash" aria-busy="true">
      <ShadowLogo variant="mark" height={64} />
    </div>
  );
}

function Shell({ email }: { email?: string }) {
  const { loading, loadError, sync, pending, online, notice, clearNotice, reload } = useData();
  const [view, setView] = useState<View>(readView);
  const [settings, setSettings] = useState(false);

  const go = useCallback((v: View) => {
    setView(v);
    const url = v === 'inicio' ? window.location.pathname : `?v=${v}`;
    window.history.pushState({ v }, '', url);
    window.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onPop = () => setView(readView());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const syncLabel = !online ? `Sin conexión${pending ? ` · ${pending} por subir` : ''}` : sync === 'syncing' ? 'Guardando…' : sync === 'error' ? `Reintentando · ${pending}` : pending ? `${pending} por subir` : 'Sincronizado';
  const syncTone = !online || sync === 'error' ? 'warn' : sync === 'syncing' || pending ? 'busy' : 'ok';

  return (
    <div className="shell">
      <aside className="sidenav" aria-label="Navegación principal">
        <div className="brand">
          <ShadowLogo variant="mark" height={36} />
          <div>
            <p className="brand-name">Aura Financial</p>
            <p className="brand-by">by SHADOW</p>
          </div>
        </div>
        <nav>
          {NAV.map((n) => (
            <button key={n.view} type="button" className={view === n.view ? 'active' : ''} aria-current={view === n.view ? 'page' : undefined} onClick={() => go(n.view)}>
              <Icon name={n.icon} />
              {n.label}
            </button>
          ))}
        </nav>
        <button type="button" className="sidenav-account" onClick={() => setSettings(true)}>
          <Icon name="user" /> <span>{email}</span>
        </button>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="brand brand-compact">
            <ShadowLogo variant="mark" height={30} />
            <p className="brand-name">Aura</p>
          </div>
          <span className={`sync sync-${syncTone}`} title={syncLabel}>
            <Icon name="cloud" size={16} />
            <span>{syncLabel}</span>
          </span>
          <button type="button" className="icon-btn topbar-account" onClick={() => setSettings(true)} aria-label="Tu cuenta">
            <Icon name="user" />
          </button>
        </header>

        {loadError && (
          <div className="banner" role="alert">
            <span>{loadError}</span>
            <button type="button" className="link" onClick={() => void reload()}>
              Reintentar
            </button>
          </div>
        )}

        <main className="content" id="contenido">
          {loading ? (
            <div className="skeleton" aria-busy="true" aria-label="Cargando tus datos">
              <span />
              <span />
              <span />
            </div>
          ) : view === 'inicio' ? (
            <Home go={go} />
          ) : view === 'registrar' ? (
            <Register />
          ) : view === 'deudas' ? (
            <Debts />
          ) : (
            <Plan />
          )}
        </main>
      </div>

      <nav className="bottomnav" aria-label="Navegación">
        {NAV.map((n) => (
          <button key={n.view} type="button" className={`${view === n.view ? 'active' : ''} ${n.view === 'registrar' ? 'primary' : ''}`} aria-current={view === n.view ? 'page' : undefined} onClick={() => go(n.view)}>
            <span className="bn-icon">
              <Icon name={n.icon} size={22} />
            </span>
            <span className="bn-label">{n.short}</span>
          </button>
        ))}
      </nav>

      {settings && <Settings open onClose={() => setSettings(false)} email={email} />}
      <Toast message={notice} onClose={clearNotice} tone="warn" />
    </div>
  );
}
