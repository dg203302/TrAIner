import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin } from "vite";

// La SPA se publica en /app/ del mismo sitio de Netlify que la app actual, así comparte origen con:
//  - los archivos estáticos de la raíz del repo (/Icons, /Datos, /Scripts/vendor...)
//  - las edge functions (/gen_plan_entreno, /IA_chatbot, ...)
//  - la sesión de Supabase guardada en localStorage.
const RAIZ_REPO = path.resolve(__dirname, "..");

// Rutas de las edge functions (netlify.toml). En desarrollo se reenvían a `netlify dev` (puerto 8888).
const EDGE = [
	"/gen_plan_entreno", "/gen_plan_alimenta", "/generar_plan_entreno", "/generar_plan_alimentacion",
	"/registrar_usuario_nuevo", "/cargar_cambios_perfil", "/eliminar_cuenta_perfil", "/actualizar_cambios_plan",
	"/actualizar_cambios_plan_alimentacion", "/guardar_registro_entreno", "/IA_chatbot",
];

const TIPOS: Record<string, string> = {
	".png": "image/png", ".jpg": "image/jpeg", ".gif": "image/gif", ".svg": "image/svg+xml", ".ico": "image/x-icon",
	".json": "application/json", ".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8", ".webp": "image/webp",
};

/** En desarrollo, sirve los archivos de la raíz del repo que la SPA pide fuera de /app/. */
function estaticosDelRepo(): Plugin {
	return {
		name: "trainer-estaticos-repo",
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				let url = decodeURIComponent((req.url ?? "/").split("?")[0]);
				// Vite antepone /app/ a las rutas absolutas de index.html: /app/Icons/... es /Icons/... del repo.
				const m = url.match(/^\/app(\/(?:Icons|Scripts|Styles|Datos)\/.*|\/manifest\.json)$/);
				if (m) url = m[1];
				if (url.startsWith("/app/") || url === "/app" || url.startsWith("/@") || url.startsWith("/node_modules/")) return next();
				const archivo = path.join(RAIZ_REPO, url);
				if (!archivo.startsWith(RAIZ_REPO) || archivo.startsWith(path.join(RAIZ_REPO, "app"))) return next();
				fs.stat(archivo, (err, st) => {
					if (err || !st.isFile()) return next();
					res.setHeader("Content-Type", TIPOS[path.extname(archivo).toLowerCase()] ?? "application/octet-stream");
					fs.createReadStream(archivo).pipe(res);
				});
			});
		},
	};
}

export default defineConfig({
	base: "/app/",
	plugins: [react(), estaticosDelRepo()],
	server: {
		port: 5190,
		proxy: Object.fromEntries(EDGE.map((r) => [r, { target: "http://localhost:8888", changeOrigin: true }])),
	},
	build: {
		outDir: "dist",
		emptyOutDir: true,
	},
});
