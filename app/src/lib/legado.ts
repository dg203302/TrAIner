// Carga bajo demanda de scripts de la app vieja que se reutilizan tal cual (exportar a PDF, pedido de reseña).
// Leen el idioma de window.UIIdioma, que define index.html.
const cargados = new Map<string, Promise<void>>();

export function cargarScript(src: string): Promise<void> {
	let p = cargados.get(src);
	if (!p) {
		p = new Promise<void>((ok, mal) => {
			const s = document.createElement("script");
			s.src = src;
			s.onload = () => ok();
			s.onerror = () => {
				cargados.delete(src);
				mal(new Error(`No se pudo cargar ${src}`));
			};
			document.head.appendChild(s);
		});
		cargados.set(src, p);
	}
	return p;
}

declare global {
	interface Window {
		PTExportPlan?: { exportar: (o: { nombre: string; dias: unknown[]; buscar: (n: string) => unknown }) => Promise<boolean> };
		PTResena?: { entrenoCompletado: () => void };
		PTNovedades?: { open: (btn: HTMLElement) => void; refresh: () => void };
	}
}

/** Avisa al pedido de reseña que se completó un entreno (lo muestra cada tantos entrenos). */
export function entrenoCompletado() {
	cargarScript("/Scripts/ui_resena.js?v=1")
		.then(() => window.PTResena?.entrenoCompletado())
		.catch(() => {});
}
