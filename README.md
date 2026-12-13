# Aura Financial · SHADOW

Asesor financiero personal (PWA) que lleva al usuario del diagnóstico a la libertad financiera:
presupuesto 50/30/20 adaptado, Bola de Nieve vs Avalancha, fondo de emergencia, escalera de
inversión, interés compuesto, gastos hormiga, regla de 48 horas y plan operativo a 12 meses.
Registro de movimientos por **voz o texto** con edición manual siempre disponible.

- **Frontend:** React 18 + Vite 6 + TypeScript (estricto). Sin librerías de UI ni de gráficas.
- **Datos:** Supabase (Postgres + Auth + RLS) vía `@supabase/supabase-js`.
- **Móvil:** mobile-first, navegación inferior, PWA instalable (`vite-plugin-pwa`).
- **Despliegue:** Vercel (sitio estático + SPA rewrite). No depende de ninguna API de Claude.

Guía de configuración y despliegue: **[docs/DEPLOY.md](docs/DEPLOY.md)**.

## Desarrollo local

```bash
npm install
cp .env.example .env.local   # completa VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:5173
npm test                     # pruebas del motor financiero y del intérprete de voz
npm run build                # typecheck + build de producción en dist/
```

Antes del primer uso ejecuta `supabase/schema.sql` en el SQL Editor de tu proyecto Supabase.

## Arquitectura

```
UI (views/*)  ──►  hooks/useFinance  ──►  lib/finance.ts, lib/advisor.ts   (cálculo puro)
     │                                     lib/parser.ts                    (voz/texto → movimiento)
     ▼
data/store.tsx  (estado + escrituras optimistas)
     │
     ▼
data/offlineQueue.ts  (cola en localStorage, reintentos con backoff)  ──►  Supabase (RLS)
```

- **Cálculo separado de la UI.** Toda la metodología vive en `src/lib/finance.ts` como funciones
  puras con pruebas (`src/lib/__tests__`). Las vistas solo muestran y editan.
- **Escrituras optimistas y offline.** Cada cambio se aplica en pantalla, se guarda en una cola local
  y se sincroniza con `upsert` por `id`. Los ids se generan en el cliente (`crypto.randomUUID`), así un
  reintento nunca duplica filas. Sin señal, la app abre con la última copia local y sube los cambios
  al volver la conexión (eventos `online` y `visibilitychange`, backoff 2 s → 60 s).
- **Voz.** `hooks/useSpeech.ts` usa la Web Speech API (`es-CO`). Si el navegador no la ofrece o se niega
  el micrófono, se indica usar el dictado del teclado del celular; el campo de texto siempre funciona.
  El intérprete (`lib/parser.ts`) corre 100 % en el navegador: extrae monto ("45 mil", "1,5 millones",
  "veinte mil"), tipo, categoría y método de pago (Nequi, Daviplata, tarjeta…), y marca lo dudoso.
  El modo voz responde con `speechSynthesis` en frases cortas.

## Modelo de datos (Supabase)

| Tabla | Para qué |
|---|---|
| `profiles` | 1 fila por usuario: moneda, % de la regla 50/30/20, estrategia de deuda, aporte extra, meta de fondo, umbral hormiga, inicio del plan |
| `income_sources` | Fuentes de ingreso neto mensual |
| `budget_items` | Gastos fijos y variables planeados, con su bloque 50/30/20 |
| `debts` | Saldo, tasa (EA/EM), pago mínimo, estado |
| `assets` | Activos con tipo, nivel de riesgo (1–3) y si son fondo de emergencia |
| `transactions` | Movimientos (voz/texto/manual), categoría, método, bandera de gasto hormiga |
| `goals` | Objetivos de corto, mediano y largo plazo |
| `roadmap_milestones` | Hitos del plan de 12 meses (se siembran al crear la cuenta) |
| `wishlist_48h` | Compras en pausa por la regla de 48 horas |

Todas las tablas tienen RLS: cada usuario solo lee y escribe sus filas (`auth.uid() = user_id`).
Un trigger en `auth.users` crea el perfil y la hoja de ruta al registrarse. Vista `v_net_worth`
(con `security_invoker`) para el patrimonio neto. El script es idempotente.

## Sistema de diseño

Sobrio y de alto contraste, sin degradados decorativos ni "brillos":

| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#090E1A` | Fondo (tinta azul noche, derivada del `#0B1324` de SHADOW) |
| `--surface` / `-2` / `-3` | `#0F1628` / `#141D33` / `#1A2540` | Tarjetas y capas |
| `--line` / `--line-strong` | `#1E2A44` / `#2B3B5C` | Bordes de 1 px |
| `--text` / `-2` / `-3` | `#EEF2F8` / `#AAB7CC` / `#7385A3` | Jerarquía de texto |
| `--accent` | `#22D3EE` | Cian SHADOW: solo acción primaria y serie de datos principal |
| `--pos` / `--warn` / `--neg` | `#3FD391` / `#F2B84B` / `#F27474` | Estados financieros |

Tipografía: **Poppins** (títulos y cifras grandes) + **DM Sans** (texto), números tabulares.
Áreas táctiles ≥ 44 px, inputs de 16 px (sin zoom en iOS), `inputMode="decimal"` en montos,
paneles tipo hoja inferior en móvil, `safe-area-inset` en barra superior e inferior.

El logo de SHADOW se usa sin alterar desde `public/` (`shadow-mark.png`, `shadow-logo-horizontal.png`,
`shadow-logo-vertical.png`) a través de `<ShadowLogo />`. Los íconos de instalación (`public/icons/`)
son el mismo isotipo sobre el fondo de la app.

## Estructura

```
aura-financial/
├─ index.html                 meta PWA/iOS, fuentes
├─ vercel.json                SPA rewrite + cabeceras (sw.js sin caché, assets inmutables)
├─ vite.config.ts             React + vite-plugin-pwa (emite /manifest.json y /sw.js)
├─ .env.example               VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
├─ supabase/schema.sql        esquema completo + RLS + triggers
├─ docs/DEPLOY.md             guía paso a paso (Supabase, Vercel, celular)
├─ public/                    logos SHADOW e íconos PWA
└─ src/
   ├─ main.tsx, App.tsx       arranque, sesión, shell con nav lateral (escritorio) e inferior (móvil)
   ├─ styles.css              sistema de diseño
   ├─ components/             ShadowLogo, ui (botones, modal, medidores…), charts, ListEditor, editors
   ├─ data/                   store (contexto de datos) y offlineQueue
   ├─ hooks/                  useAuth, useSpeech, useFinance
   ├─ lib/                    types, supabase, finance, advisor, parser, categories, format
   └─ views/                  Auth, Onboarding, Home, Register, Debts, Plan, Settings
```
