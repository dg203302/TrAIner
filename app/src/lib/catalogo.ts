import { tNow } from "../i18n";

// Catálogo de ejercicios (/Datos/entrenamientos.json, ~1,2 MB). Se descarga una sola vez por sesión
// y lo comparten Inicio y Entreno. Incluye lo que antes estaba en Scripts/catalogo_ui.js (window.PTCatalog):
// búsqueda, filtros de lugar y nivel, favoritos, recientes y nombres en inglés.

export interface EjercicioCatalogo {
	nombre: string;
	nombre_en?: string;
	gifUrl?: string;
	grupo?: string;
	descripcion?: string;
	descripcion_detallada?: string;
	entorno?: string[];
	nivel?: string;
	principal?: boolean;
	[k: string]: unknown;
}

export type Catalogo = Record<string, EjercicioCatalogo[]>;

const norm = (s: unknown) =>
	String(s ?? "")
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.replace(/\s+/g, " ")
		.trim()
		.toLowerCase();

let promesa: Promise<Catalogo> | null = null;
let indice: Map<string, EjercicioCatalogo> | null = null;
let entradas: [string, EjercicioCatalogo][] = [];

export function cargarCatalogo(): Promise<Catalogo> {
	if (!promesa) {
		promesa = fetch("/Datos/entrenamientos.json")
			.then((r) => (r.ok ? r.json() : {}))
			.then((db: Catalogo) => {
				const m = new Map<string, EjercicioCatalogo>();
				entradas = [];
				for (const [grupo, lista] of Object.entries(db))
					for (const ex of Array.isArray(lista) ? lista : []) {
						ex.grupo ??= grupo;
						const k = norm(ex.nombre);
						m.set(k, ex);
						if (ex.nombre_en) m.set(norm(ex.nombre_en), ex);
						entradas.push([k, ex]);
					}
				indice = m;
				return db;
			})
			.catch((e) => {
				console.warn("No se pudo cargar entrenamientos.json:", e);
				promesa = null;
				return {};
			});
	}
	return promesa;
}

/** Índice por nombre normalizado (ES y EN). */
export async function indiceCatalogo(): Promise<Map<string, EjercicioCatalogo>> {
	await cargarCatalogo();
	return indice ?? new Map();
}

/** Busca un ejercicio por nombre: exacto o, si no, la coincidencia parcial más larga. Requiere el catálogo cargado. */
export function buscarEjercicio(_idx: Map<string, EjercicioCatalogo> | null, nombre: unknown): EjercicioCatalogo | undefined {
	if (!indice || !nombre) return undefined;
	const n = norm(nombre);
	const exacto = indice.get(n);
	if (exacto) return exacto;
	let mejor: EjercicioCatalogo | undefined, largo = 0;
	for (const [k, ex] of entradas)
		if ((n.includes(k) || k.includes(n)) && k.length > largo) {
			mejor = ex;
			largo = k.length;
		}
	return mejor;
}

export const buscar = (nombre: unknown) => buscarEjercicio(null, nombre);

// ── Etiquetas ──
const GRUPOS_EN: Record<string, string> = {
	Pecho: "Chest", Espalda: "Back", Piernas: "Legs", Hombros: "Shoulders", Brazos: "Arms", Tríceps: "Triceps", Antebrazos: "Forearms",
	"Abdomen / core": "Abs / core", "Cardio / acondicionamiento": "Cardio / conditioning", "Movilidad / estiramientos": "Mobility / stretching",
};
const NIVELES: Record<string, [string, string]> = { principiante: ["Principiante", "Beginner"], intermedio: ["Intermedio", "Intermediate"], avanzado: ["Avanzado", "Advanced"] };
export const NIVELES_ORDEN = ["principiante", "intermedio", "avanzado"];

export const etiquetaGrupo = (g: string) => tNow(g, GRUPOS_EN[g] ?? g);
export const nombreVisible = (ex: EjercicioCatalogo) => (tNow("es", "en") === "en" && ex.nombre_en ? ex.nombre_en : ex.nombre);
export const etiquetaNivel = (n?: string) => (n && NIVELES[n] ? tNow(...NIVELES[n]) : "");
export const esDeCasa = (ex: EjercicioCatalogo) => Array.isArray(ex.entorno) && ex.entorno.includes("casa");

// ── Favoritos y recientes (mismas claves que la app vieja) ──
const K_FAVS = "pt_ej_favs";
const K_RECENT = "pt_ej_recent";
const leerLista = (k: string): string[] => {
	try {
		const v = JSON.parse(localStorage.getItem(k) ?? "[]");
		return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
	} catch {
		return [];
	}
};
export const favoritos = () => leerLista(K_FAVS);
export const recientes = () => leerLista(K_RECENT);
export function alternarFavorito(nombre: string): boolean {
	const l = favoritos();
	const i = l.indexOf(nombre);
	if (i >= 0) l.splice(i, 1);
	else l.unshift(nombre);
	localStorage.setItem(K_FAVS, JSON.stringify(l.slice(0, 100)));
	return i < 0;
}
export const sumarReciente = (nombre: string) => localStorage.setItem(K_RECENT, JSON.stringify([nombre, ...recientes().filter((x) => x !== nombre)].slice(0, 12)));

// ── Filtro ──
export interface FiltroCatalogo {
	grupo: string;
	q: string;
	/** "fav" | "recent" | null */
	especial: "fav" | "recent" | null;
	/** "all" | "casa" | "gimnasio" */
	entorno: string;
	/** "all" | principiante | intermedio | avanzado */
	nivel: string;
}

const textoBusqueda = (ex: EjercicioCatalogo) =>
	norm([ex.nombre, ex.nombre_en, ex.grupo, GRUPOS_EN[ex.grupo ?? ""], ex.nivel, etiquetaNivel(ex.nivel), esDeCasa(ex) ? "casa home" : "gimnasio gym"].join(" "));

export function filtrar(db: Catalogo, f: FiltroCatalogo, sinFiltros = false): EjercicioCatalogo[] {
	if (!indice) return [];
	const terms = norm(f.q).split(" ").filter(Boolean);
	let pool: EjercicioCatalogo[];
	if (f.especial === "fav") pool = favoritos().map((n) => indice!.get(norm(n))).filter((x): x is EjercicioCatalogo => !!x);
	else if (f.especial === "recent") pool = recientes().map((n) => indice!.get(norm(n))).filter((x): x is EjercicioCatalogo => !!x);
	else if (terms.length) pool = entradas.map(([, ex]) => ex);
	else pool = db[f.grupo] ?? [];
	const entorno = sinFiltros ? "all" : f.entorno;
	const nivel = sinFiltros ? "all" : f.nivel;
	return pool
		.filter((ex) => entorno === "all" || (Array.isArray(ex.entorno) ? ex.entorno.includes(entorno) : true))
		.filter((ex) => nivel === "all" || ex.nivel === nivel)
		.filter((ex) => !terms.length || terms.every((t) => textoBusqueda(ex).includes(t)));
}

/** Extrae "Sobrecarga:" / "Respiración:" del texto detallado del catálogo. */
export function lineaCatalogo(detalle: unknown, etiqueta: string): string {
	const m = String(detalle ?? "").match(new RegExp(etiqueta + ":\\s*([^\\n]+)"));
	return m ? m[1].trim() : "";
}
