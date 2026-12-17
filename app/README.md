# TrAIner · SPA (React)

Port de las plantillas HTML (archivadas en `/legacy_plantillas`) a una sola app React (Vite + TypeScript + React Router + Zustand).
Se publica en `/app/` del mismo sitio de Netlify, así comparte la sesión de Supabase, los estáticos (`/Icons`, `/Datos`)
y las edge functions con la app actual.

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:5190/app/
```

Los archivos de la raíz del repo se sirven solos en desarrollo. Para que funcionen las edge functions
(generar planes, chat, guardar registros) también hay que correr `npm run dev` en la raíz (Netlify Dev, puerto 8888):
Vite les reenvía esas rutas.

## Modo demo (probar la UI sin backend)

Con `npm --prefix app run dev` corriendo, abrí `http://localhost:5190/app/?demo`.

- Entra directo con datos de ejemplo: dos planes de entreno, un plan de dieta y siete semanas de registros.
- Un botón **DEMO** a la izquierda abre un panel para saltar a cualquier pantalla (también Login y Alta de usuario),
  cambiar a un usuario nuevo sin datos y cambiar el idioma.
- Nada sale del navegador: las consultas a Supabase devuelven vacío y las funciones de Netlify responden con
  datos de ejemplo (los generadores con IA usan el generador local; el chat da una respuesta fija).
- Se sale con `?demo=salir`. Solo existe en desarrollo: el build de producción no lo incluye.

## Estructura

| Carpeta | Qué hay |
|---|---|
| `src/lib` | Cliente de Supabase, `edge()` para las edge functions, `localStorage` y cálculos compartidos |
| `src/store/session.ts` | Sesión y datos del usuario (perfil, planes, días entrenados), cargados una vez para todas las pantallas |
| `src/i18n.ts` | Idioma: `const t = useT(); t("Español", "English")` |
| `src/shell` | Sidebar de escritorio, barra inferior en círculo y `AppHeader` |
| `src/ui` | Modales y toasts (`dialogs.confirm/alert/prompt/toast`), selector de rueda, selector de idioma |
| `src/pages/<Pantalla>` | Una carpeta por pantalla, con su CSS encapsulado bajo `.pg-<pantalla>` |
| `tools/extract.mjs` | Herramienta de migración: saca el CSS encapsulado y un borrador JSX de una plantilla |

## Migrar una pantalla

```bash
node tools/extract.mjs ../legacy_plantillas/config.html perfil \
  --css-out src/pages/Perfil/perfil.css --tsx-out src/pages/Perfil/Perfil.tsx --name Perfil
```

Después se conecta a mano el estado (el borrador trae el marcado y los textos ya traducibles) y se registra la ruta en `src/App.tsx`.

## Estado de la migración

| Pantalla | Ruta | Estado |
|---|---|---|
| Login con Google | `/login` | Portada |
| Datos del usuario nuevo | `/bienvenida` | Portada |
| Shell (header, barra, sidebar) | — | Portado |
| Modo Glass | — | Reutiliza `/Scripts/ui_glass.js` |
| Inicio | `/` | Portada |
| Perfil | `/perfil` | Portada |
| Plan de entreno | `/entreno` | Portada (exportar a PDF y reseña reutilizan `exportar_plan.js` y `ui_resena.js`) |
| Alimentación | `/alimentacion` | Portada |
| Calendario | `/calendario` | Portada |
| Chat | `/chat` | Portada (mismo historial `pt_chatbot_history`) |

Comunes a todas las pantallas:

- **Campanita de novedades:** en el header de cada pantalla; reutiliza `ui_novedades.js` y `/Datos/novedades.json`.
- **Publicidad:** `src/ui/Anuncio.tsx` carga el banner de Adsterra dentro de un iframe (su script usa `document.write`) y porta la ubicación de `anuncio_fijo.js` (en el header o encima de la barra inferior en móvil).
- **Pedido de reseña:** reutiliza `ui_resena.js` al registrar un entreno.
