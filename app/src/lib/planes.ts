// Lectura tolerante de los planes guardados en "Planes" (antes repetida en dashboard.html, plan_entreno.html,
// plan_alimentacion.html y calendario_renov.html). Los planes los genera la IA con formas algo distintas,
// así que se aceptan varias estructuras.

export const normalizeStr = (s: unknown) =>
	String(s ?? "")
		.normalize("NFD")
		.replace(/[̀-ͯ]/g, "")
		.trim()
		.toLowerCase();

/** Índice = Date.getDay() */
export const DIAS_NORM = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"] as const;
export const DIAS_ES = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const DIAS_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MESES_ES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
export const MESES_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const extractLikelyJsonText = (text: unknown) => {
	const s = String(text ?? "").replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "").trim();
	const firstObj = s.indexOf("{");
	const firstArr = s.indexOf("[");
	if (firstObj === -1 && firstArr === -1) return s;
	const start = firstArr === -1 ? firstObj : firstObj === -1 ? firstArr : Math.min(firstObj, firstArr);
	const end = Math.max(s.lastIndexOf("}"), s.lastIndexOf("]"));
	return end <= start ? s : s.slice(start, end + 1);
};

const safeJsonParse = (text: unknown): unknown => {
	if (!text) return null;
	if (typeof text === "object") return text;
	try {
		return JSON.parse(String(text));
	} catch {
		return null;
	}
};

type Obj = Record<string, unknown>;
const esObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

export function normalizarNombreDia(diaStr: unknown): string {
	const n = normalizeStr(diaStr);
	if (!n) return "";
	if (n.includes("lunes") || ["l", "mon", "monday"].includes(n)) return "lunes";
	if (n.includes("martes") || ["m", "tue", "tuesday"].includes(n)) return "martes";
	if (n.includes("miercol") || ["x", "wed", "wednesday"].includes(n)) return "miercoles";
	if (n.includes("jueves") || ["j", "thu", "thursday"].includes(n)) return "jueves";
	if (n.includes("viernes") || ["v", "fri", "friday"].includes(n)) return "viernes";
	if (n.includes("sabad") || ["s", "sat", "saturday"].includes(n)) return "sabado";
	if (n.includes("domingo") || ["d", "sun", "sunday"].includes(n)) return "domingo";
	return n;
}

const DIAS_ORDEN = ["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"];

export interface EjercicioPlan {
	nombre?: string;
	series?: number | string;
	repeticiones?: number | string;
	descanso_segundos?: number | string;
	[k: string]: unknown;
}

export interface DiaEntreno {
	dia: string;
	diaNorm: string;
	enfoque: string;
	ejercicios: EjercicioPlan[];
	originalIndex: number;
}

const parsear = (raw: unknown): Obj | unknown[] | null => {
	if (!raw || raw === "Ninguno" || raw === "Proximamente") return null;
	const p = typeof raw === "object" ? raw : (safeJsonParse(extractLikelyJsonText(raw)) ?? safeJsonParse(raw));
	return p && typeof p === "object" ? (p as Obj | unknown[]) : null;
};

/** Días del plan de entreno (el activo, que está en la raíz). */
export function extractDaysFromPlan(rawPlan: unknown): DiaEntreno[] {
	const parsed = parsear(rawPlan);
	if (!parsed) return [];
	let root: Obj | unknown[] = parsed;
	for (const k of ["plan_entrenamiento_hipertrofia", "plan_entrenamiento", "plan"]) if (esObj(root) && root[k]) root = root[k] as Obj;
	const r = root as Obj;

	const maybeArray = r?.configuracion_semanal ?? r?.configuracionSemanal ?? r?.dias ?? r?.semana ?? r?.plan_semanal;
	if (Array.isArray(maybeArray)) {
		return maybeArray.map((d: Obj, idx) => {
			const rawName = String(d?.dia ?? d?.nombre ?? d?.day ?? `Día ${idx + 1}`);
			const ej = Array.isArray(d?.ejercicios) ? d.ejercicios : (d?.entrenamiento ?? d?.exercises ?? []);
			return {
				dia: rawName,
				diaNorm: normalizarNombreDia(rawName),
				enfoque: String(d?.enfoque ?? d?.focus ?? d?.titulo ?? "Entrenamiento"),
				ejercicios: Array.isArray(ej) ? ej : [],
				originalIndex: idx,
			};
		});
	}

	const keys = Object.keys(r || {}).filter((k) => DIAS_ORDEN.includes(normalizarNombreDia(k)));
	if (keys.length > 0) {
		return keys.map((k, idx) => {
			const d = (r[k] || {}) as Obj;
			const ej = Array.isArray(d?.ejercicios) ? d.ejercicios : Array.isArray(d) ? d : (d?.entrenamiento ?? []);
			return {
				dia: k.charAt(0).toUpperCase() + k.slice(1),
				diaNorm: normalizarNombreDia(k),
				enfoque: String(d?.enfoque ?? d?.focus ?? "Entrenamiento"),
				ejercicios: Array.isArray(ej) ? (ej as EjercicioPlan[]) : [],
				originalIndex: idx,
			};
		});
	}

	const flat = r?.ejercicios ?? (Array.isArray(root) ? root : []);
	if (Array.isArray(flat) && flat.length > 0) {
		return [{ dia: "Rutina Semanal", diaNorm: "todos", enfoque: "Entrenamiento General", ejercicios: flat as EjercicioPlan[], originalIndex: 0 }];
	}
	return [];
}

export interface Comida {
	nombre: string;
	descripcion: string;
	calorias_aprox: number | null;
}

export interface DiaDieta {
	dia: string;
	diaNorm: string;
	calorias_objetivo: number;
	macros: { carbohidratos: number; proteinas: number; grasas: number };
	comidas: Comida[];
}

/** Días del plan de alimentación, o null si no hay plan. */
export function extractDietFromPlan(rawDiet: unknown): DiaDieta[] | null {
	const parsed = parsear(rawDiet);
	if (!parsed) return null;
	let root: Obj = parsed as Obj;
	if (root.plan_alimentacion) root = root.plan_alimentacion as Obj;
	if (root.plan) root = root.plan as Obj;

	const meals = (comidas: unknown): Comida[] =>
		!Array.isArray(comidas)
			? []
			: comidas.map((c: unknown, i) =>
					typeof c === "string"
						? { nombre: `Comida ${i + 1}`, descripcion: c, calorias_aprox: null }
						: {
								nombre: String((c as Obj)?.nombre || (c as Obj)?.titulo || `Comida ${i + 1}`),
								descripcion: String((c as Obj)?.descripcion || (c as Obj)?.comida || ""),
								calorias_aprox: ((c as Obj)?.calorias_aprox ?? (c as Obj)?.calorias ?? null) as number | null,
							},
				);
	const macros = (m: unknown) => {
		if (!esObj(m)) return { carbohidratos: 40, proteinas: 30, grasas: 30 };
		return {
			carbohidratos: Math.round(Number(m.carbohidratos || m.carbs || 40)),
			proteinas: Math.round(Number(m.proteinas || m.protein || 30)),
			grasas: Math.round(Number(m.grasas || m.fats || 30)),
		};
	};
	const dia = (d: Obj, rawName: string, comidas: unknown): DiaDieta => ({
		dia: rawName,
		diaNorm: normalizarNombreDia(rawName),
		calorias_objetivo: Math.round(Number(d?.calorias_objetivo ?? d?.calorias ?? root?.calorias_objetivo ?? 2400)),
		macros: macros(d?.macros_porcentaje ?? d?.macros ?? root?.macros_porcentaje),
		comidas: meals(comidas),
	});

	const maybeArray = root?.configuracion_semanal ?? root?.configuracionSemanal ?? root?.dias ?? root?.semana;
	if (Array.isArray(maybeArray)) return maybeArray.map((d: Obj, i) => dia(d, String(d?.dia ?? d?.nombre ?? d?.day ?? `Día ${i + 1}`), d?.comidas ?? d?.meals));

	const keys = Object.keys(root || {}).filter((k) => DIAS_ORDEN.includes(normalizarNombreDia(k)));
	if (keys.length > 0)
		return keys.map((k) => {
			const d = (root[k] || {}) as Obj;
			return dia(d, k.charAt(0).toUpperCase() + k.slice(1), d?.comidas ?? (Array.isArray(d) ? d : []));
		});
	return null;
}

/** Registro de entrenos (Planes.Dias_entrenados / localStorage "Dias_cale"), aceptando los formatos viejos. */
export function normalizarDiasEntrenados(raw: unknown): Obj[] {
	if (!raw) return [];
	if (Array.isArray(raw)) return raw as Obj[];
	const desdeObj = (o: Obj): Obj[] => {
		const inner = o.Dias_cale ?? o.Dias_entrenados ?? o.registro_entreno ?? o.dias;
		if (Array.isArray(inner)) return inner as Obj[];
		if (typeof inner === "string") {
			const p = safeJsonParse(inner);
			if (Array.isArray(p)) return p as Obj[];
		}
		const vals = Object.values(o);
		if (vals.some((v) => esObj(v) && (v.start || v.fecha || v.id_registro))) return vals.filter(esObj);
		return [];
	};
	if (typeof raw === "string") {
		const text = raw.trim();
		if (!text || text === "null" || text === "undefined") return [];
		let p = safeJsonParse(text);
		if (typeof p === "string") p = safeJsonParse(p) ?? p;
		if (Array.isArray(p)) return p as Obj[];
		return esObj(p) ? desdeObj(p) : [];
	}
	return esObj(raw) ? desdeObj(raw) : [];
}

/** YYYY-MM-DD en hora local. */
export function isoLocal(d: Date): string {
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export const esDescanso = (s: unknown) => {
	const n = normalizeStr(s);
	return ["descanso", "recuperacion", "rest", "libre", "off"].some((k) => n.includes(k));
};
