# Guía de configuración y despliegue

Tiempo estimado: 20 minutos. Necesitas cuentas gratuitas en GitHub, Supabase y Vercel.

## 1. Crear la base de datos en Supabase

1. Entra a <https://supabase.com/dashboard> → **New project**. Elige región cercana
   (por ejemplo *South America (São Paulo)*) y guarda la contraseña de la base de datos.
2. Cuando el proyecto esté listo: **SQL Editor → New query**, pega todo el contenido de
   `supabase/schema.sql` y pulsa **Run**. Debe terminar con *Success. No rows returned*.
   (Puedes volver a ejecutarlo más adelante sin perder datos.)
3. Verifica en **Table Editor** que existan las 9 tablas y que cada una muestre **RLS enabled**.
4. **Authentication → Sign In / Providers → Email**: deja activo *Email*. Si quieres probar sin
   confirmar correos, desactiva temporalmente *Confirm email* (vuelve a activarlo en producción).
5. **Project Settings → API** (o *Data API / API Keys*): copia
   - **Project URL** → será `VITE_SUPABASE_URL`
   - **anon / publishable key** → será `VITE_SUPABASE_ANON_KEY`

   Nunca uses la `service_role` / *secret key* en el frontend.

## 2. Probar en tu computador (opcional)

```bash
npm install
cp .env.example .env.local      # pega la URL y la anon key
npm run dev
```

Abre <http://localhost:5173>, crea una cuenta y completa el diagnóstico.

## 3. Subir el código a GitHub

Crea un repositorio vacío (sin README) y sube esta carpeta:

```bash
git remote add origin https://github.com/TU-USUARIO/aura-financial.git
git push -u origin main
```

## 4. Desplegar en Vercel

1. <https://vercel.com/new> → **Import Git Repository** → elige `aura-financial`.
2. Vercel detecta **Vite** solo (también está fijado en `vercel.json`):
   build `npm run build`, salida `dist`.
3. Antes de *Deploy*, abre **Environment Variables** y agrega, para *Production*, *Preview* y *Development*:

   | Nombre | Valor |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://xxxx.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | tu anon/publishable key |

4. **Deploy**. Al terminar tendrás una URL tipo `https://aura-financial.vercel.app`.
5. Si cambias variables después: **Settings → Environment Variables** y luego
   **Deployments → ⋯ → Redeploy** (las variables `VITE_` se incrustan al compilar).

## 5. Conectar el dominio de Vercel con Supabase Auth

En Supabase → **Authentication → URL Configuration**:

- **Site URL**: `https://aura-financial.vercel.app` (tu URL de producción)
- **Redirect URLs**: agrega `https://aura-financial.vercel.app/**` y, para previews,
  `https://*-TU-EQUIPO.vercel.app/**`. Para desarrollo: `http://localhost:5173/**`.

Sin esto, los enlaces de confirmación y de acceso por correo redirigen a `localhost`.

## 6. Instalar la app en el celular

La PWA necesita HTTPS, que Vercel ya da.

**Android (Chrome)**
1. Abre la URL de Vercel en Chrome.
2. Menú ⋮ → **Instalar aplicación** (o **Agregar a la pantalla principal**).
3. Se abre a pantalla completa con el ícono de SHADOW.

**iPhone / iPad (Safari)**
1. Abre la URL en **Safari** (no en Chrome ni dentro de Instagram/WhatsApp).
2. Botón **Compartir** → **Agregar a pantalla de inicio** → **Agregar**.
3. Abre Aura desde el ícono.

**Micrófono:** la primera vez que toques el botón de voz el navegador pedirá permiso. Si lo niegas,
actívalo en *Ajustes del sitio* (Android) o *Ajustes → Safari → Micrófono* (iOS). En iOS instalada
como app, el reconocimiento de voz puede no estar disponible según la versión: en ese caso usa el
micrófono del teclado sobre el campo de texto, que funciona igual.

**Sin señal:** la app abre con tu última copia y guarda los movimientos en una cola; verás
"Sin conexión · N por subir" arriba y se sincronizan solos al recuperar la conexión.

## 7. Actualizaciones

Cada `git push` a `main` genera un despliegue nuevo. El Service Worker se actualiza solo
(`registerType: autoUpdate`); en el celular basta con cerrar y abrir la app.

## Solución de problemas

| Síntoma | Causa probable |
|---|---|
| Pantalla "Falta conectar Supabase" | Variables no definidas en Vercel, o se agregaron sin volver a desplegar |
| "new row violates row-level security policy" | No se ejecutó `schema.sql` completo, o la sesión expiró (vuelve a entrar) |
| El correo de confirmación lleva a `localhost` | Falta el paso 5 (Site URL) |
| No aparece "Instalar aplicación" | Abriste un preview protegido o no estás en HTTPS; prueba la URL de producción |
| Rutas como `/?v=plan` dan 404 | Falta `vercel.json` en la raíz del repo |
