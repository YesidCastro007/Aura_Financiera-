import { useState } from 'react';
import { ShadowLogo } from '../components/ShadowLogo';
import { Button, Field, Segmented } from '../components/ui';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

/** Acceso con Supabase Auth: correo + contraseña o enlace mágico. */
export function Auth() {
  const [mode, setMode] = useState<'entrar' | 'crear' | 'enlace'>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  if (!isSupabaseConfigured || !supabase) return <SetupNeeded />;

  const client = supabase;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const redirect = window.location.origin;
    const res =
      mode === 'entrar'
        ? await client.auth.signInWithPassword({ email, password })
        : mode === 'crear'
          ? await client.auth.signUp({ email, password, options: { data: { display_name: name }, emailRedirectTo: redirect } })
          : await client.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect } });
    setBusy(false);
    if (res.error) return setMsg({ tone: 'err', text: translate(res.error.message) });
    if (mode === 'crear' && !res.data.session) setMsg({ tone: 'ok', text: 'Cuenta creada. Revisa tu correo para confirmarla y vuelve aquí.' });
    if (mode === 'enlace') setMsg({ tone: 'ok', text: 'Te enviamos un enlace de acceso. Ábrelo desde este mismo dispositivo.' });
  };

  return (
    <main className="auth">
      <div className="auth-brand">
        <ShadowLogo variant="mark" height={72} />
        <h1>
          Aura Financial
          <small>by SHADOW</small>
        </h1>
        <p>Tu asesor financiero personal. Del diagnóstico a la libertad financiera, con números claros.</p>
      </div>
      <form className="auth-card" onSubmit={submit}>
        <Segmented
          label="Modo de acceso"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setMsg(null);
          }}
          options={[
            { value: 'entrar', label: 'Entrar' },
            { value: 'crear', label: 'Crear cuenta' },
            { value: 'enlace', label: 'Enlace' },
          ]}
        />
        {mode === 'crear' && <Field label="¿Cómo te llamas?">{(id) => <input id={id} value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />}</Field>}
        <Field label="Correo">{(id) => <input id={id} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" inputMode="email" />}</Field>
        {mode !== 'enlace' && (
          <Field label="Contraseña" hint={mode === 'crear' ? 'Mínimo 6 caracteres.' : undefined}>
            {(id) => <input id={id} type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'crear' ? 'new-password' : 'current-password'} />}
          </Field>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Un momento…' : mode === 'entrar' ? 'Entrar' : mode === 'crear' ? 'Crear cuenta' : 'Enviar enlace'}
        </Button>
        {msg && <p className={msg.tone === 'err' ? 'form-error' : 'form-ok'}>{msg.text}</p>}
        <p className="hint center">Tus datos se guardan cifrados en tránsito y solo tú puedes verlos.</p>
      </form>
    </main>
  );
}

function translate(m: string): string {
  if (/invalid login/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/already registered/i.test(m)) return 'Ese correo ya tiene cuenta. Usa “Entrar”.';
  if (/email not confirmed/i.test(m)) return 'Confirma tu correo antes de entrar (revisa spam).';
  if (/rate limit/i.test(m)) return 'Demasiados intentos. Espera un minuto.';
  if (/fetch/i.test(m)) return 'Sin conexión con el servidor. Revisa tu internet.';
  return m;
}

function SetupNeeded() {
  return (
    <main className="auth">
      <div className="auth-brand">
        <ShadowLogo variant="mark" height={72} />
        <h1>
          Aura Financial
          <small>Falta conectar Supabase</small>
        </h1>
      </div>
      <div className="auth-card">
        <p>
          Define <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code>:
        </p>
        <ol className="setup-steps">
          <li>
            En local: copia <code>.env.example</code> a <code>.env.local</code> y reinicia <code>npm run dev</code>.
          </li>
          <li>En Vercel: Settings → Environment Variables, y vuelve a desplegar.</li>
        </ol>
        <p className="hint">Detalles en docs/DEPLOY.md.</p>
      </div>
    </main>
  );
}
