import { useState } from 'react';
import { Button, Field, Modal, MoneyInput } from '../components/ui';
import { useData } from '../data/store';
import { supabase } from '../lib/supabase';

/** Ajustes del perfil: nombre, moneda, umbral de gasto hormiga y cierre de sesión. */
export function Settings({ open, onClose, email }: { open: boolean; onClose: () => void; email?: string }) {
  const { profile, updateProfile, pending } = useData();
  const [name, setName] = useState(profile.display_name ?? '');
  const [currency, setCurrency] = useState(profile.currency);
  const [threshold, setThreshold] = useState(profile.hormiga_threshold);

  const save = () => {
    updateProfile({ display_name: name.trim() || null, currency, hormiga_threshold: threshold });
    onClose();
  };

  return (
    <Modal
      open={open}
      title="Tu cuenta"
      onClose={onClose}
      footer={
        <>
          <Button
            variant="ghost"
            onClick={async () => {
              if (pending > 0 && !window.confirm(`Hay ${pending} cambio(s) sin sincronizar. Si sales se perderán. ¿Salir igual?`)) return;
              await supabase?.auth.signOut();
            }}
          >
            Cerrar sesión
          </Button>
          <span className="spacer" />
          <Button onClick={save}>Guardar</Button>
        </>
      }
    >
      <div className="form">
        {email && <p className="muted small">{email}</p>}
        <Field label="Nombre">{(id) => <input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Moneda">
          {(id) => (
            <select id={id} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              <option value="COP">Peso colombiano (COP)</option>
              <option value="USD">Dólar (USD)</option>
              <option value="MXN">Peso mexicano (MXN)</option>
              <option value="EUR">Euro (EUR)</option>
            </select>
          )}
        </Field>
        <Field label="Umbral de gasto hormiga" hint="Gastos iguales o menores a este valor en categorías como café, domicilios o antojos se marcan como hormiga.">
          {(id) => <MoneyInput id={id} value={threshold} onChange={setThreshold} currency={currency} />}
        </Field>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            updateProfile({ onboarding_done: false });
            onClose();
          }}
        >
          Repetir el diagnóstico guiado
        </Button>
      </div>
    </Modal>
  );
}
