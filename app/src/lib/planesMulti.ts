// Varios planes de entreno por usuario dentro de la misma columna Planes.Plan_entreno (portado de Scripts/planes_multi.js).
// El plan ACTIVO se guarda con su forma de siempre en la raíz del JSON; los demás van en "otros_planes" y el nombre/posición
// del activo en "plan_meta". Así Inicio, Calendario, el chat y las funciones edge siguen leyendo el plan activo sin cambios.
import { tNow } from "../i18n";

export const MAX_PLANES = 10;
export const MAX_NOMBRE = 28;
const CLAVES_EXTRA = ["plan_meta", "otros_planes"];

type Obj = Record<string, unknown>;

export interface PlanGuardado {
	id: string;
	nombre: string;
	plan: Obj;
}

export interface Biblioteca {
	activoId: string | null;
	planes: PlanGuardado[];
}

const parsear = (raw: unknown): Obj | unknown[] | null => {
	if (raw && typeof raw === "object") return raw as Obj;
	const s = String(raw ?? "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();
	if (!s || s === "Ninguno" || s === "Proximamente") return null;
	const intentar = (t: string) => {
		try {
			return JSON.parse(t);
		} catch {
			return null;
		}
	};
	const ini = Math.min(...["{", "["].map((c) => s.indexOf(c)).filter((i) => i !== -1));
	const fin = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
	const obj = (Number.isFinite(ini) && fin > ini ? intentar(s.slice(ini, fin + 1)) : null) ?? intentar(s);
	return obj && typeof obj === "object" ? obj : null;
};

const nuevoId = () => "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const limpiarNombre = (n: unknown) => String(n ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NOMBRE);

// "Mi plan" para el primero; "Plan 2", "Plan 3"... para los siguientes, sin repetir nombres.
const nombreLibre = (lib: Biblioteca) => {
	const usados = new Set(lib.planes.map((p) => p.nombre.toLowerCase()));
	if (lib.planes.length === 0) return tNow("Mi plan", "My plan");
	for (let n = lib.planes.length + 1; ; n++) {
		const nombre = `Plan ${n}`;
		if (!usados.has(nombre.toLowerCase())) return nombre;
	}
};

const sinExtras = (o: Obj) => {
	const plan: Obj = {};
	for (const [k, v] of Object.entries(o)) if (!CLAVES_EXTRA.includes(k)) plan[k] = v;
	return plan;
};

/** raw (string u objeto guardado) → biblioteca */
export function leer(raw: unknown): Biblioteca {
	const lib: Biblioteca = { activoId: null, planes: [] };
	const obj = parsear(raw);
	if (!obj) return lib;

	const base = (Array.isArray(obj) ? { ejercicios: obj } : obj) as Obj;
	const meta = (base.plan_meta && typeof base.plan_meta === "object" ? base.plan_meta : {}) as Obj;
	const pendientes: (PlanGuardado & { _nombre: string })[] = [];
	for (const o of Array.isArray(base.otros_planes) ? (base.otros_planes as Obj[]) : []) {
		if (!o?.plan || typeof o.plan !== "object") continue;
		pendientes.push({ id: String(o.id || nuevoId()), nombre: "", plan: o.plan as Obj, _nombre: limpiarNombre(o.nombre) });
	}
	const plan = sinExtras(base);
	if (Object.keys(plan).length > 0) {
		const activo = { id: String(meta.id || nuevoId()), nombre: "", plan, _nombre: limpiarNombre(meta.nombre) };
		const pos = Number.isInteger(meta.pos) ? Math.min(Math.max(meta.pos as number, 0), pendientes.length) : 0;
		pendientes.splice(pos, 0, activo);
		lib.activoId = activo.id;
	} else if (pendientes.length > 0) {
		lib.activoId = pendientes[0].id;
	}
	// Nombres: se respetan los guardados; a los que falten se les asigna uno libre.
	for (const { _nombre, ...p } of pendientes) lib.planes.push({ ...p, nombre: _nombre || nombreLibre(lib) });
	return lib;
}

export const activo = (lib: Biblioteca) => lib.planes.find((p) => p.id === lib.activoId) ?? null;

/** Biblioteca → objeto a guardar (null si no queda ningún plan; se guarda como "Ninguno"). */
export function serializar(lib: Biblioteca): Obj | null {
	const act = activo(lib) ?? lib.planes[0];
	if (!act) return null;
	return {
		...act.plan,
		plan_meta: { id: act.id, nombre: act.nombre, pos: lib.planes.indexOf(act) },
		otros_planes: lib.planes.filter((p) => p !== act).map(({ id, nombre, plan }) => ({ id, nombre, plan })),
	};
}

const clonar = (lib: Biblioteca): Biblioteca => ({ activoId: lib.activoId, planes: lib.planes.map((p) => ({ ...p })) });

/** Guarda el contenido de un plan: reemplaza el activo o, con nuevo (o si no hay ninguno), lo añade y lo activa.
 *  Devuelve la biblioteca nueva, o null si el contenido es ilegible. */
export function guardar(lib: Biblioteca, planObj: unknown, { nuevo = false } = {}): Biblioteca | null {
	const p = parsear(planObj);
	const plan = p && !Array.isArray(p) ? sinExtras(p) : p ? { ejercicios: p } : {};
	if (Object.keys(plan).length === 0) return null;
	const out = clonar(lib);
	const act = activo(out);
	if (act && !nuevo) {
		act.plan = plan;
		return out;
	}
	const creado = { id: nuevoId(), nombre: nombreLibre(out), plan };
	out.planes.push(creado);
	out.activoId = creado.id;
	return out;
}

export function activar(lib: Biblioteca, id: string): Biblioteca | null {
	return lib.planes.some((p) => p.id === id) ? { ...clonar(lib), activoId: id } : null;
}

/** Devuelve la biblioteca nueva o el motivo del rechazo ("vacio" | "repetido"). */
export function renombrar(lib: Biblioteca, id: string, nombre: string): Biblioteca | "vacio" | "repetido" {
	const limpio = limpiarNombre(nombre);
	if (!limpio) return "vacio";
	if (lib.planes.some((p) => p.id !== id && p.nombre.toLowerCase() === limpio.toLowerCase())) return "repetido";
	const out = clonar(lib);
	const p = out.planes.find((x) => x.id === id);
	if (p) p.nombre = limpio;
	return out;
}

/** Elimina un plan; si era el activo, pasa a serlo el vecino (el anterior, o el siguiente si era el primero). */
export function eliminar(lib: Biblioteca, id: string): Biblioteca {
	const out = clonar(lib);
	const i = out.planes.findIndex((p) => p.id === id);
	if (i === -1) return out;
	out.planes.splice(i, 1);
	if (out.activoId === id) out.activoId = out.planes[Math.max(0, i - 1)]?.id ?? null;
	return out;
}

export const puedeCrear = (lib: Biblioteca) => lib.planes.length < MAX_PLANES;
