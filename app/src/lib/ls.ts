// Acceso a localStorage tolerante a errores (modo privado, cuota llena).
// Las claves son las mismas que usan las plantillas, así la SPA y la app vieja conviven durante la migración.

export const LS = {
	idioma: "ui_idioma",
	id: "id_usuario",
	email: "email_usuario",
	nombre: "username_usuario",
	avatar: "avatar_usuario",
	altura: "altura_usuario",
	edad: "edad_usuario",
	peso: "peso_usuario",
	pesoActual: "peso_actual_usuario",
	pesoObj: "peso_objetivo_usuario",
	nacimiento: "fecha_nacimiento_usuario",
	planEntreno: "plan_entreno_usuario",
	planDieta: "plan_dieta_usuario",
	dias: "Dias_cale",
	chat: "pt_chatbot_history",
	estilo: "pt_estilo",
	glassFondo: "pt_glass_fondo",
	novedadesVistas: "pt_novedades_vistas",
} as const;

export function lsGet(k: string): string | null {
	try {
		return localStorage.getItem(k);
	} catch {
		return null;
	}
}

export function lsSet(k: string, v: unknown): void {
	try {
		if (v === null || v === undefined) localStorage.removeItem(k);
		else localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
	} catch {
		/* sin almacenamiento */
	}
}

export function lsJson<T>(k: string, fallback: T): T {
	const raw = lsGet(k);
	if (!raw) return fallback;
	try {
		return JSON.parse(raw) as T;
	} catch {
		return fallback;
	}
}

/** Convierte lo que venga de la base (objeto, texto JSON o marcador como "Ninguno") en objeto, o null. */
export function parseJsonish<T = unknown>(v: unknown): T | null {
	if (v && typeof v === "object") return v as T;
	if (typeof v !== "string") return null;
	const s = v.trim();
	if (!s.startsWith("{") && !s.startsWith("[")) return null;
	try {
		return JSON.parse(s) as T;
	} catch {
		return null;
	}
}

export const AVATAR_DEFAULT = "https://www.gravatar.com/avatar/00000000000000000000000000000000?d=mp&f=y";
