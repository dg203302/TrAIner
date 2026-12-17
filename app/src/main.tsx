import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import "./lib/pwa";
import App from "./App";

// La SPA vive en /app/ (ver base en vite.config.ts); las rutas internas van sin ese prefijo.
const basename = import.meta.env.BASE_URL.replace(/\/$/, "");

function montar(extra?: ReactNode) {
	createRoot(document.getElementById("root")!).render(
		<StrictMode>
			<BrowserRouter basename={basename}>
				<App />
				{extra}
			</BrowserRouter>
		</StrictMode>,
	);
}

if (import.meta.env.DEV) {
	// Solo en desarrollo: acceso al store desde la consola y modo demo (?demo) para ver las pantallas sin backend.
	import("./store/session").then(({ useSession }) => Object.assign(window, { __ptSession: useSession }));
	import("./dev/demo")
		.then(async ({ demoPedido, activarDemo, PanelDemo }) => {
			if (!demoPedido()) return montar();
			await activarDemo();
			montar(<PanelDemo />);
		})
		.catch((e) => {
			console.error("No se pudo iniciar el modo demo:", e);
			montar();
		});
} else {
	montar();
}
