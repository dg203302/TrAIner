// Lectura del plan de alimentación y generador local de respaldo (portado de plan_alimentacion.html).

export interface Comida {
	nombre: string;
	descripcion: string;
	calorias_aprox: number | null;
}

export interface DiaDieta {
	dia: string;
	calorias_objetivo: number;
	macros: { carbohidratos: number; proteinas: number; grasas: number };
	comidas: Comida[];
	recomendaciones: string[];
	tips: string[];
}

type Obj = Record<string, unknown>;
const DIAS_CLAVE = ["lunes", "martes", "miercoles", "miércoles", "jueves", "viernes", "sabado", "sábado", "domingo"];
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);

const comidas = (v: unknown): Comida[] =>
	!Array.isArray(v)
		? []
		: v.map((c, i) => {
				if (typeof c === "string") return { nombre: `Comida ${i + 1}`, descripcion: c, calorias_aprox: null };
				const o = (c ?? {}) as Obj;
				const kcal = o.calorias_aprox ?? o.calorias;
				return {
					nombre: String(o.nombre || o.titulo || o.name || `Comida ${i + 1}`),
					descripcion: String(o.descripcion || o.comida || o.plato || o.alimentos || ""),
					calorias_aprox: kcal == null || kcal === "" ? null : Number(kcal),
				};
			});

const macros = (m: unknown) => {
	if (!m || typeof m !== "object") return { carbohidratos: 40, proteinas: 30, grasas: 30 };
	const o = m as Obj;
	return {
		carbohidratos: Math.round(Number(o.carbohidratos || o.carbs || 40)),
		proteinas: Math.round(Number(o.proteinas || o.protein || 30)),
		grasas: Math.round(Number(o.grasas || o.fats || 30)),
	};
};

/** Días con comidas del plan guardado ([] si no hay plan). */
export function diasDeDieta(plan: unknown): DiaDieta[] {
	if (!plan || typeof plan !== "object") return [];
	let root = plan as Obj;
	if (root.plan_alimentacion) root = root.plan_alimentacion as Obj;
	if (root.plan) root = root.plan as Obj;

	const a = root?.configuracion_semanal ?? root?.dias ?? root?.semana;
	if (Array.isArray(a))
		return a
			.map((d: Obj, i) => ({
				dia: String(d?.dia ?? d?.nombre ?? `Día ${i + 1}`),
				calorias_objetivo: Math.round(Number(d?.calorias_objetivo ?? d?.calorias ?? root?.calorias_objetivo_diarias ?? 2400)),
				macros: macros(d?.macros_porcentaje ?? d?.macros ?? root?.macros_porcentaje),
				comidas: comidas(d?.comidas ?? d?.meals),
				recomendaciones: Array.isArray(d?.recomendaciones) ? arr(d.recomendaciones) : arr(root?.recomendaciones),
				tips: Array.isArray(d?.tips) ? arr(d.tips) : arr(root?.tips),
			}))
			.filter((d) => d.comidas.length > 0);

	const claves = Object.keys(root || {}).filter((k) => DIAS_CLAVE.includes(k.toLowerCase()));
	if (claves.length)
		return claves
			.map((k) => {
				const d = (root[k] || {}) as Obj;
				return {
					dia: k.charAt(0).toUpperCase() + k.slice(1),
					calorias_objetivo: Math.round(Number(d.calorias_objetivo ?? root?.calorias_objetivo ?? 2400)),
					macros: macros(d.macros_porcentaje ?? d.macros ?? root?.macros_porcentaje),
					comidas: comidas(d.comidas ?? (Array.isArray(d) ? d : [])),
					recomendaciones: arr(d.recomendaciones),
					tips: arr(d.tips),
				};
			})
			.filter((d) => d.comidas.length > 0);

	if (Array.isArray(root?.comidas))
		return [
			{
				dia: "Plan Diario",
				calorias_objetivo: Math.round(Number(root.calorias_objetivo || 2400)),
				macros: macros(root.macros_porcentaje),
				comidas: comidas(root.comidas),
				recomendaciones: arr(root.recomendaciones),
				tips: arr(root.tips),
			},
		];
	return [];
}

// ── Generador local (si /gen_plan_alimenta no responde a tiempo) ──
export interface OpcionesDieta {
	objetivo: string;
	intensidad: string;
	altura: number;
	peso: number;
	pesoObj: number;
	edad: number;
}

const MENUS: [string, string, string, string][] = [
	["Tortilla de 3 huevos con espinacas y tostadas integrales con palta.", "Pechuga de pollo a la plancha con arroz basmati y ensalada verde mixta.", "Yogur griego natural con frutos rojos, nueces y semillas de chía.", "Filete de salmón o merluza al horno con batatas asadas y brócoli al vapor."],
	["Porridge de avena con proteína en polvo, plátano en rodajas y canela.", "Carne magra picada con quinoa, vegetales salteados y aceite de oliva virgen extra.", "Tostadas integrales con queso fresco batido y puñado de almendras.", "Pechuga de pavo con puré de calabaza, espárragos y ensalada de tomate."],
	["Omelette de claras con jamón cocido natural, tomate y pan de centeno.", "Atún al natural con pasta integral, salsa de tomate casera y hojas de albahaca.", "Batido de frutas con leche descremada o vegetal y crema de maní natural.", "Bowl de pollo desmenuzado con arroz integral, palta y vegetales mixtos al wok."],
	["Tostadas de masa madre con huevos revueltos, semillas de lino y café solo.", "Lentejas estofadas con verduras variadas y trozos magros de solomillo.", "Queso cottage con rodajas de manzana verde y nueces picadas.", "Lomo de merluza a la plancha con puré de papas casero y ensalada verde."],
	["Pancakes saludables de avena y banana con un toque de miel pura.", "Pechuga de pollo al limón con couscous y verduras asadas al romero.", "Yogur natural con mix de frutos secos y una porción de kiwi o naranja.", "Tacos saludables en hojas de lechuga o tortillas de maíz con carne magra y guacamole."],
	["Huevos poché sobre tostada integral con rúcula y aceite de oliva virgen.", "Risotto integral con champiñones frescos, espinacas y pechuga grillada.", "Batido de proteína con frutos del bosque y semillas de calabaza.", "Hamburguesa magra casera al plato con ensalada multicolor y batatas horneadas."],
	["Bowl energético de avena remojada, frutos secos, arándanos y canela.", "Pescado blanco o atún con papas al vapor y ensalada completa con huevo duro.", "Tostada de centeno con ricota magra y frutos rojos frescos.", "Salteado de pollo con verduras al wok (pimientos, cebolla, zucchini) y fideos de arroz."],
];

const TIPS: [string, string][] = [
	["Beber al menos 2.5 a 3 litros de agua durante el día para favorecer el metabolismo y la digestión.", "Priorizar alimentos enteros y de alta densidad nutricional."],
	["Mantener regularidad en los horarios de las comidas para estabilizar los niveles de glucosa.", "Incluir proteínas de calidad en cada ingesta principal."],
	["Evitar el consumo de ultraprocesados y azúcares añadidos en las comidas entre semana.", "Usar especias naturales y limón para dar sabor sin añadir sodio."],
	["Consumir los carbohidratos complejos principalmente alrededor de los entrenamientos.", "Masticar despacio para facilitar la asimilación y saciedad."],
	["No descuidar las grasas saludables (palta, frutos secos, oliva) esenciales para la salud hormonal.", "Acompañar las comidas con variedad de vegetales."],
	["Mantener la hidratación constante antes, durante y después de los entrenamientos.", "El descanso nocturno de 7-8 horas es indispensable para optimizar la asimilación."],
	["Planificar y preparar las comidas del inicio de semana con antelación (meal prep).", "Mantener la constancia y disfrutar del proceso de nutrición saludable."],
];

const RECOMENDACIONES = [
	"Proteínas: Pollo, pavo, huevos, merluza, salmón, atún al natural, yogur griego.",
	"Carbohidratos: Avena, arroz basmati, batatas, papas, quinoa, legumbres, frutas frescas.",
	"Grasas saludables: Palta/aguacate, aceite de oliva virgen extra, frutos secos crudos, semillas.",
	"Micronutrientes: Espinacas, brócoli, calabacín, tomates, pimientos, zanahorias y verduras de hoja.",
];

export function generarDietaLocal(o: OpcionesDieta): Obj {
	const h = o.altura || 175, w = o.peso || 70, meta = o.pesoObj || w, a = o.edad || 25;
	// Mifflin-St Jeor para el gasto basal y TDEE.
	const bmr = 10 * w + 6.25 * h - 5 * a + 5;
	const tdee = Math.round(bmr * (o.intensidad === "alta" ? 1.725 : o.intensidad === "baja" ? 1.375 : 1.55));
	let kcal = tdee;
	let m = { carbohidratos: 40, proteinas: 30, grasas: 30 };
	if (o.objetivo === "grasa") {
		kcal = Math.max(1500, Math.round(tdee - 450));
		m = { carbohidratos: 35, proteinas: 40, grasas: 25 };
	} else if (o.objetivo === "musculo") {
		kcal = Math.round(tdee + 350);
		m = { carbohidratos: 45, proteinas: 30, grasas: 25 };
	} else if (o.objetivo === "rendimiento") {
		kcal = Math.round(tdee + 150);
		m = { carbohidratos: 50, proteinas: 25, grasas: 25 };
	}
	const n = o.intensidad === "alta" ? 5 : o.intensidad === "baja" ? 3 : 4;
	const c = (nombre: string, descripcion: string, pct: number) => ({ nombre, descripcion, calorias_aprox: Math.round(kcal * pct) });

	const configuracion_semanal = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"].map((dia, i) => {
		const [des, alm, mer, cen] = MENUS[i];
		const comidasDia =
			n === 3
				? [c("Desayuno", des, 0.3), c("Almuerzo", alm, 0.4), c("Cena", cen, 0.3)]
				: n === 5
					? [c("Desayuno", des, 0.22), c("Media Mañana", "Puñado de frutos secos crudos con una fruta de temporada.", 0.1), c("Almuerzo", alm, 0.33), c("Merienda", mer, 0.13), c("Cena", cen, 0.22)]
					: [c("Desayuno", des, 0.25), c("Almuerzo", alm, 0.35), c("Merienda", mer, 0.15), c("Cena", cen, 0.25)];
		return { dia, calorias_objetivo: kcal, macros_porcentaje: m, comidas: comidasDia, recomendaciones_alimentos: RECOMENDACIONES, tips: TIPS[i] };
	});

	return {
		plan_alimentacion: {
			usuario: { edad: a, estatura_cm: h, peso_actual_kg: w, peso_objetivo_kg: meta, objetivo: o.objetivo, intensidad: o.intensidad },
			configuracion_semanal,
			nota_general: "Plan nutricional estructurado con distribución balanceada de macronutrientes para máximo rendimiento.",
		},
	};
}
