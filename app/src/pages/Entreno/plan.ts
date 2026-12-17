// Lectura y armado del plan de entreno tal como lo usa la pantalla de Entreno (portado de plan_entreno.html).
import { buscar, lineaCatalogo, type Catalogo, type EjercicioCatalogo } from "../../lib/catalogo";
import { normalizeStr } from "../../lib/planes";

export interface Ejercicio {
	nombre: string;
	descripcion: string;
	series: number | string;
	repeticiones: number | string;
	descanso_segundos: number | string;
	tecnica: string;
	sobrecarga: string;
	respiracion: string;
	gifUrl: string;
}

export interface DiaPlan {
	dia: string;
	enfoque: string;
	ejercicios: Ejercicio[];
}

type Obj = Record<string, unknown>;

export const DIAS_SEMANA = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const ORDEN: Record<string, number> = { lunes: 0, martes: 1, miercoles: 2, jueves: 3, viernes: 4, sabado: 5, domingo: 6 };

/** 0-6 (Lunes a Domingo); 99 para nombres no reconocidos. */
export function ordenDia(nombre: unknown): number {
	const k = normalizeStr(nombre);
	if (ORDEN[k] !== undefined) return ORDEN[k];
	for (const [d, i] of Object.entries(ORDEN)) if (k.includes(d)) return i;
	return 99;
}

/** Lunes a Domingo; los no reconocidos al final conservando su orden. */
export const ordenarDias = <T extends { dia: string }>(dias: T[]): T[] =>
	dias
		.map((d, i) => ({ d, i }))
		.sort((a, b) => ordenDia(a.d.dia) - ordenDia(b.d.dia) || a.i - b.i)
		.map((x) => x.d);

export const esDiaDescanso = (d: DiaPlan) => d.ejercicios.length === 0 || /descanso|recuperacion/.test(normalizeStr(d.enfoque));

function normalizarEjercicio(ex: unknown): Ejercicio | null {
	if (!ex || typeof ex !== "object") return null;
	const e = ex as Obj;
	const nombre = e.nombre ?? e.ejercicio ?? e.exercise ?? e.name ?? e.titulo ?? e.title;
	const cat = buscar(nombre);
	return {
		nombre: String(nombre || "Ejercicio").trim(),
		descripcion: String(e.descripcion ?? e.description ?? e.detalle ?? e.detalles ?? cat?.descripcion ?? "Mantener postura neutra y rango completo."),
		series: (e.series ?? e.sets ?? e.set ?? 3) as number,
		repeticiones: (e.repeticiones ?? e.reps ?? e.repetitions ?? "8-12") as string,
		descanso_segundos: (e.descanso_segundos ?? e.descanso ?? e.rest ?? "90") as string,
		tecnica: String(e.tecnica || cat?.descripcion_detallada || "Controlar la respiración y la fase excéntrica."),
		sobrecarga: String(e.sobrecarga || "Subir 2.5 kg o 1-2 reps al dominar el rango objetivo."),
		respiracion: String(e.respiracion || "Inhalar en fase excéntrica; exhalar con potencia en concéntrica."),
		gifUrl: String(cat?.gifUrl || e.gifUrl || ""),
	};
}

const lista = (v: unknown) => (Array.isArray(v) ? v.map(normalizarEjercicio).filter((x): x is Ejercicio => !!x) : []);

/** Días del plan (ya ordenados) o [] si no hay plan legible. Requiere el catálogo cargado para los GIFs. */
export function diasDelPlan(plan: unknown): DiaPlan[] {
	if (!plan || typeof plan !== "object") return [];
	let root = (Array.isArray(plan) ? { ejercicios: plan } : plan) as Obj;
	root = (root.plan_entrenamiento_hipertrofia ?? root.plan_entrenamiento ?? root.plan ?? root) as Obj;

	const arr = root?.configuracion_semanal ?? root?.configuracionSemanal ?? root?.dias ?? root?.semana ?? root?.plan_semanal;
	if (Array.isArray(arr))
		return ordenarDias(
			arr.map((d: Obj, i) => ({
				dia: String(d?.dia ?? d?.nombre ?? d?.day ?? `Día ${i + 1}`),
				enfoque: String(d?.enfoque ?? d?.focus ?? d?.objetivo ?? d?.titulo ?? "Fuerza y Rendimiento"),
				ejercicios: lista(Array.isArray(d?.ejercicios) ? d.ejercicios : (d?.entrenamiento ?? d?.exercises)),
			})),
		);

	const claves = Object.keys(root || {}).filter((k) => ordenDia(k) !== 99 && ORDEN[normalizeStr(k)] !== undefined);
	if (claves.length)
		return ordenarDias(
			claves.map((k) => {
				const v = root[k] as Obj | unknown[];
				return {
					dia: k.charAt(0).toUpperCase() + k.slice(1),
					enfoque: String((!Array.isArray(v) && (v?.enfoque as string)) || "Entrenamiento Semanal"),
					ejercicios: lista(Array.isArray(v) ? v : v?.ejercicios),
				};
			}),
		);

	const ej = root?.ejercicios ?? root?.exercises;
	if (Array.isArray(ej) && ej.length) return [{ dia: "Entrenamiento", enfoque: "Cuerpo Completo", ejercicios: lista(ej) }];
	return [];
}

/** Días → objeto que se guarda (mismo formato que el editor manual de la app vieja). */
export function planDesdeDias(dias: DiaPlan[]): Obj {
	return {
		plan_entrenamiento: {
			configuracion_semanal: ordenarDias(dias).map((d) => ({
				dia: d.dia,
				enfoque: d.enfoque || "Entrenamiento",
				ejercicios: d.ejercicios.map((e) => ({
					nombre: e.nombre,
					series: e.series || 4,
					repeticiones: e.repeticiones || "8-12",
					descanso_segundos: e.descanso_segundos || "90",
					descripcion: e.descripcion || "",
					tecnica: e.tecnica || "",
					sobrecarga: e.sobrecarga || "Incrementar 2.5 kg al dominar repeticiones objetivo.",
					respiracion: e.respiracion || "Inhalar en fase excéntrica y exhalar en concéntrica.",
					gifUrl: e.gifUrl || "",
				})),
			})),
		},
	};
}

/** Ejercicio nuevo a partir del catálogo (editor manual). */
export function ejercicioDesdeCatalogo(ex: EjercicioCatalogo): Ejercicio {
	return {
		nombre: ex.nombre,
		series: 4,
		repeticiones: "8-12",
		descanso_segundos: "90",
		descripcion: ex.descripcion || "",
		tecnica: ex.descripcion_detallada || "",
		sobrecarga: lineaCatalogo(ex.descripcion_detallada, "Sobrecarga") || "Incrementar 2.5 kg al completar el rango objetivo.",
		respiracion: lineaCatalogo(ex.descripcion_detallada, "Respiración") || "Inhalar en excéntrica; exhalar con fuerza en concéntrica.",
		gifUrl: ex.gifUrl || "",
	};
}

// ── Generador local de respaldo (si /gen_plan_entreno no responde a tiempo) ──
export const CODIGOS_DIA: Record<string, string> = { L: "Lunes", M: "Martes", X: "Miércoles", J: "Jueves", V: "Viernes", S: "Sábado", D: "Domingo" };

const SPLITS: Record<number, { enfoque: string; grupos: string[] }[]> = {
	1: [{ enfoque: "Full Body / Cuerpo Completo", grupos: ["Pecho", "Espalda", "Piernas", "Hombros", "Brazos", "Abdomen / core"] }],
	2: [
		{ enfoque: "Torso Superior", grupos: ["Pecho", "Espalda", "Hombros", "Brazos", "Tríceps"] },
		{ enfoque: "Pierna y Core", grupos: ["Piernas", "Abdomen / core", "Piernas", "Cardio / acondicionamiento"] },
	],
	3: [
		{ enfoque: "Empuje (Pecho, Hombro y Tríceps)", grupos: ["Pecho", "Hombros", "Tríceps", "Pecho"] },
		{ enfoque: "Tirón (Espalda y Bíceps)", grupos: ["Espalda", "Brazos", "Espalda", "Antebrazos"] },
		{ enfoque: "Pierna y Abdomen", grupos: ["Piernas", "Piernas", "Abdomen / core"] },
	],
	4: [
		{ enfoque: "Torso Fuerza (Pecho y Espalda)", grupos: ["Pecho", "Espalda", "Pecho", "Espalda"] },
		{ enfoque: "Pierna y Abdomen", grupos: ["Piernas", "Piernas", "Abdomen / core"] },
		{ enfoque: "Torso Hipertrofia (Hombros y Brazos)", grupos: ["Hombros", "Brazos", "Tríceps", "Hombros"] },
		{ enfoque: "Pierna y Glúteos", grupos: ["Piernas", "Piernas", "Abdomen / core"] },
	],
	5: [
		{ enfoque: "Pecho y Tríceps", grupos: ["Pecho", "Tríceps", "Pecho", "Hombros"] },
		{ enfoque: "Espalda y Bíceps", grupos: ["Espalda", "Brazos", "Espalda", "Antebrazos"] },
		{ enfoque: "Piernas (Enfoque Cuádriceps)", grupos: ["Piernas", "Piernas", "Abdomen / core"] },
		{ enfoque: "Hombros y Core", grupos: ["Hombros", "Abdomen / core", "Hombros"] },
		{ enfoque: "Pierna Posterior y Brazos", grupos: ["Piernas", "Brazos", "Tríceps"] },
	],
	6: [
		{ enfoque: "Empuje A (Pecho y Tríceps)", grupos: ["Pecho", "Hombros", "Tríceps"] },
		{ enfoque: "Tirón A (Espalda y Bíceps)", grupos: ["Espalda", "Brazos", "Antebrazos"] },
		{ enfoque: "Pierna A (Cuádriceps)", grupos: ["Piernas", "Piernas", "Abdomen / core"] },
		{ enfoque: "Empuje B (Hombro y Pecho)", grupos: ["Hombros", "Pecho", "Tríceps"] },
		{ enfoque: "Tirón B (Espalda dorsal)", grupos: ["Espalda", "Brazos", "Abdomen / core"] },
		{ enfoque: "Pierna B (Cadena posterior)", grupos: ["Piernas", "Piernas", "Cardio / acondicionamiento"] },
	],
	7: [
		{ enfoque: "Empuje A", grupos: ["Pecho", "Hombros", "Tríceps"] },
		{ enfoque: "Tirón A", grupos: ["Espalda", "Brazos", "Antebrazos"] },
		{ enfoque: "Pierna A", grupos: ["Piernas", "Piernas", "Abdomen / core"] },
		{ enfoque: "Empuje B", grupos: ["Hombros", "Pecho", "Tríceps"] },
		{ enfoque: "Tirón B", grupos: ["Espalda", "Brazos", "Abdomen / core"] },
		{ enfoque: "Pierna B", grupos: ["Piernas", "Piernas", "Abdomen / core"] },
		{ enfoque: "Acondicionamiento y Core", grupos: ["Cardio / acondicionamiento", "Abdomen / core", "Piernas"] },
	],
};

export interface OpcionesIA {
	dias: string[];
	lugar: string;
	objetivo: string;
	intensidad: string;
	ejerciciosPorDia: number;
	altura: number;
	peso: number;
	pesoObj: number;
	edad: number;
}

export function generarPlanLocal(db: Catalogo, o: OpcionesIA): Obj {
	const elegidos = o.dias.map((d) => CODIGOS_DIA[d] || d);
	const split = SPLITS[Math.min(Math.max(elegidos.length, 1), 7)] ?? SPLITS[3];
	const enCasa = !["gimnasio", "gym"].includes(o.lugar.trim().toLowerCase());
	const reps = o.objetivo === "grasa" ? "12-15" : o.intensidad === "alta" ? "6-10" : "8-12";
	const series = o.intensidad === "baja" ? 3 : 4;
	const descanso = o.objetivo === "fuerza" ? 120 : 90;

	// En casa solo entran ejercicios aptos para casa; nunca se cuela uno de gimnasio.
	const apto = (ex: EjercicioCatalogo) =>
		!enCasa || (Array.isArray(ex.entorno) ? ex.entorno.includes("casa") : !/polea|máquina|maquina|prensa|barra|predicador|dominadas|banco|hack|jalón|jalon/i.test(ex.nombre));
	// La movilidad no entra en el plan generado: se añade a mano desde el catálogo.
	const todos = Object.entries(db)
		.filter(([g]) => g !== "Movilidad / estiramientos")
		.flatMap(([, l]) => l)
		.filter(apto);
	const uso = new Map<string, number>();

	let s = 0;
	const configuracion_semanal = [];
	for (const dia of DIAS_SEMANA) {
		if (!elegidos.includes(dia)) continue;
		const ds = split[s++ % split.length];
		const ejercicios = [];
		const usados = new Set<string>();
		const vistos = new Set<string>();
		for (let g = 0, intentos = 0; ejercicios.length < o.ejerciciosPorDia && intentos < 80; intentos++, g++) {
			const grupo = ds.grupos[g % ds.grupos.length];
			let cand = (db[grupo] ?? []).filter(apto).filter((ex) => !usados.has(ex.nombre));
			// El primer ejercicio de cada grupo sale de los básicos; en gimnasio se prefieren los que no son de casa.
			if (!vistos.has(grupo)) {
				vistos.add(grupo);
				let basicos = cand.filter((ex) => ex.principal);
				if (!enCasa) {
					const gym = basicos.filter((ex) => !(ex.entorno ?? []).includes("casa"));
					if (gym.length) basicos = gym;
				}
				if (basicos.length) cand = basicos;
			}
			if (!cand.length) cand = todos.filter((ex) => !usados.has(ex.nombre));
			if (!cand.length) break;
			const min = Math.min(...cand.map((ex) => uso.get(ex.nombre) ?? 0));
			const menos = cand.filter((ex) => (uso.get(ex.nombre) ?? 0) === min);
			const ex = menos[Math.floor(Math.random() * menos.length)];
			usados.add(ex.nombre);
			uso.set(ex.nombre, (uso.get(ex.nombre) ?? 0) + 1);
			ejercicios.push({
				nombre: ex.nombre,
				series,
				repeticiones: reps,
				descanso_segundos: descanso,
				descripcion: ex.descripcion || "Ejecutar con rango de movimiento completo y control excéntrico.",
				tecnica: ex.descripcion_detallada || ex.descripcion || "Controlar la respiración y mantener postura firme.",
				sobrecarga: lineaCatalogo(ex.descripcion_detallada, "Sobrecarga") || "Aumentar 1-2 repeticiones o 2.5 kg al dominar todas las series.",
				respiracion: lineaCatalogo(ex.descripcion_detallada, "Respiración") || "Inhalar en fase excéntrica y exhalar en concéntrica.",
				gifUrl: ex.gifUrl || "",
			});
		}
		configuracion_semanal.push({ dia, enfoque: ds.enfoque, ejercicios });
	}
	return {
		plan_entrenamiento_hipertrofia: {
			usuario: {
				edad: o.edad || 25,
				estatura_cm: o.altura || 175,
				peso_actual_kg: o.peso || 70,
				peso_objetivo_kg: o.pesoObj || 75,
				entorno: o.lugar,
				objetivo: o.objetivo,
				intensidad: o.intensidad,
				ejercicios_por_dia: o.ejerciciosPorDia,
			},
			configuracion_semanal,
			progresion_sugerida: {
				metodo: "Sobrecarga progresiva inteligente",
				descripcion: "Incrementa de 1 a 2 repeticiones por serie o añade 2.5 kg en ejercicios compuestos una vez alcances el rango superior con técnica perfecta.",
			},
		},
	};
}
