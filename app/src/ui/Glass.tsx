import { useT } from "../i18n";
import { LS, lsGet, lsSet } from "../lib/ls";

// Modo Glass. El efecto lo sigue aplicando /Scripts/ui_glass.js (se carga en index.html, antes de pintar):
// detecta las tarjetas que React va montando con un MutationObserver, así que no hace falta reescribirlo.
// Acá solo están los selectores de Perfil (antes [data-glass-switch]).

declare global {
	interface Window {
		PTGlass?: { isOn: () => boolean; set: (on: boolean) => void };
	}
}

export const glassActivo = () => window.PTGlass?.isOn() ?? lsGet(LS.estilo) === "glass";

/** Clásico | Glass. Cambiar de estilo recarga la página, igual que antes. */
export function GlassSwitch() {
	const t = useT();
	const on = glassActivo();
	const elegir = (glass: boolean) => {
		if (glass === on) return;
		if (window.PTGlass) window.PTGlass.set(glass);
		else {
			lsSet(LS.estilo, glass ? "glass" : null);
			location.reload();
		}
	};
	return (
		<div className="pt-style-switch" role="group" aria-label={t("Estilo de la interfaz", "Interface style")}>
			<button type="button" className={`pt-style-btn${on ? "" : " is-active"}`} data-style="clasico" aria-pressed={!on} onClick={() => elegir(false)}>
				{t("Clásico", "Classic")}
			</button>
			<button type="button" className={`pt-style-btn${on ? " is-active" : ""}`} data-style="glass" aria-pressed={on} onClick={() => elegir(true)}>
				Glass
			</button>
		</div>
	);
}
