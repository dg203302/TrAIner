import { createClient } from "@supabase/supabase-js";

// Mismo proyecto y clave pública que usan las plantillas: la sesión guardada en localStorage
// es compartida, así que un usuario logueado en la app vieja también lo está en la SPA y viceversa.
const SUPABASE_URL = "https://lhecmoeilmhzgxpcetto.supabase.co";
const SUPABASE_KEY = "sb_publishable_oLC8LcDLa3jR72Hpd_jJsA_eXjMlP3-";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
	auth: { persistSession: true, autoRefreshToken: true, storage: localStorage },
});

export const TABLA_DATOS = "Datos Fitness";
export const TABLA_PLANES = "Planes";

/** Fila de "Datos Fitness". */
export interface DatosFitness {
	ID_user: string;
	Altura: number | string | null;
	Peso: number | string | null;
	Peso_Obj: number | string | null;
	Edad: number | string | null;
}

/** Fila de "Planes". Los planes se guardan como JSON (o texto en filas viejas). */
export interface FilaPlanes {
	ID_user: string;
	Plan_entreno: unknown;
	Plan_alimenta: unknown;
	Dias_entrenados: unknown;
}

/** POST a una edge function de Netlify (mismo origen). Devuelve el JSON o lanza un error con el mensaje del servidor. */
export async function edge<T = unknown>(ruta: string, body: unknown, init?: RequestInit): Promise<T> {
	const res = await fetch(ruta, {
		method: "POST",
		headers: { "Content-Type": "application/json" },
		body: JSON.stringify(body),
		...init,
	});
	const texto = await res.text();
	let data: unknown = null;
	try {
		data = texto ? JSON.parse(texto) : null;
	} catch {
		data = texto;
	}
	if (!res.ok) {
		const msg = (data && typeof data === "object" && ("error" in data || "message" in data))
			? String((data as Record<string, unknown>).error ?? (data as Record<string, unknown>).message)
			: `HTTP ${res.status}`;
		throw new Error(msg);
	}
	return data as T;
}
