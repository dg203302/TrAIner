import type { User } from "@supabase/supabase-js";
import { create } from "zustand";
import { supabase, TABLA_DATOS, TABLA_PLANES, type DatosFitness } from "../lib/supabase";
import { normalizarDiasEntrenados } from "../lib/planes";
import { AVATAR_DEFAULT, LS, lsGet, lsSet, parseJsonish } from "../lib/ls";

// Estado de sesión y datos del usuario, compartido por todas las pantallas.
// Reemplaza la carga que cada plantilla hacía por su cuenta (verifi_usu_n.js + fetchUserData de cada página).
// Se cargan una sola vez al entrar y cada pantalla los lee de acá. Al cambiar algo se actualiza la base,
// este store y las claves de localStorage que todavía usa la app vieja.

export interface Perfil {
	edad: number;
	altura: number;
	peso: number;
	pesoObj: number;
}

export type Estado = "idle" | "cargando" | "listo" | "sin-sesion" | "sin-datos" | "error";

interface SessionState {
	estado: Estado;
	error: string | null;
	user: User | null;
	nombre: string;
	avatar: string;
	perfil: Perfil | null;
	/** Plan de entreno tal como está en Planes.Plan_entreno (plan activo en la raíz + otros_planes). */
	planEntreno: Record<string, unknown> | null;
	planDieta: Record<string, unknown> | null;
	/** Planes.Dias_entrenados: registro del calendario. */
	dias: Record<string, unknown>[];
	tieneFilaPlanes: boolean;

	cargar: (forzar?: boolean) => Promise<void>;
	setPerfil: (p: Perfil) => void;
	setPlanEntreno: (plan: Record<string, unknown> | null) => void;
	setPlanDieta: (plan: Record<string, unknown> | null) => void;
	setDias: (dias: Record<string, unknown>[]) => void;
	cerrarSesion: () => Promise<void>;
}

const num = (v: unknown, d = 0) => {
	const n = typeof v === "number" ? v : parseFloat(String(v ?? ""));
	return Number.isFinite(n) ? n : d;
};


let enCurso: Promise<void> | null = null;

export const useSession = create<SessionState>((set, get) => ({
	estado: "idle",
	error: null,
	user: null,
	nombre: lsGet(LS.nombre) || "Atleta",
	avatar: lsGet(LS.avatar) || AVATAR_DEFAULT,
	perfil: null,
	planEntreno: parseJsonish(lsGet(LS.planEntreno)),
	planDieta: parseJsonish(lsGet(LS.planDieta)),
	dias: normalizarDiasEntrenados(lsGet(LS.dias)),
	tieneFilaPlanes: false,

	cargar: (forzar = false) => {
		if (enCurso) return enCurso;
		if (!forzar && ["listo", "sin-datos", "sin-sesion"].includes(get().estado)) return Promise.resolve();
		enCurso = (async () => {
			set({ estado: "cargando", error: null });
			try {
				const { data: s } = await supabase.auth.getSession();
				let user = s.session?.user ?? null;
				if (!user) user = (await supabase.auth.getUser()).data.user ?? null;
				if (!user) {
					set({ estado: "sin-sesion", user: null });
					return;
				}
				const nombre = (user.user_metadata?.full_name as string) || (user.user_metadata?.name as string) || "Atleta";
				const avatar = (user.user_metadata?.avatar_url as string) || (user.user_metadata?.picture as string) || AVATAR_DEFAULT;
				lsSet(LS.id, user.id);
				lsSet(LS.email, user.email ?? "");
				lsSet(LS.nombre, nombre);
				lsSet(LS.avatar, avatar);
				set({ user, nombre, avatar });

				const [{ data: fit, error: fitErr }, { data: planes }] = await Promise.all([
					supabase.from(TABLA_DATOS).select("*").eq("ID_user", user.id).limit(1),
					supabase.from(TABLA_PLANES).select("Plan_entreno, Plan_alimenta, Dias_entrenados").eq("ID_user", user.id).limit(1),
				]);
				if (fitErr) console.warn("Datos Fitness:", fitErr.message);

				const fila = planes?.[0];
				const planEntreno = parseJsonish<Record<string, unknown>>(fila?.Plan_entreno);
				const planDieta = parseJsonish<Record<string, unknown>>(fila?.Plan_alimenta);
				const dias = normalizarDiasEntrenados(fila?.Dias_entrenados);
				lsSet(LS.planEntreno, planEntreno ?? "Ninguno");
				lsSet(LS.planDieta, planDieta ?? "Proximamente");
				lsSet(LS.dias, dias);
				set({ planEntreno, planDieta, dias, tieneFilaPlanes: !!fila });

				const d = (fit?.[0] ?? null) as DatosFitness | null;
				if (!d) {
					set({ estado: "sin-datos", perfil: null });
					return;
				}
				const perfil: Perfil = { edad: num(d.Edad, 25), altura: num(d.Altura, 175), peso: num(d.Peso, 70), pesoObj: num(d.Peso_Obj, 70) };
				get().setPerfil(perfil);
				set({ estado: "listo" });
			} catch (e) {
				console.error("Error cargando la sesión:", e);
				set({ estado: "error", error: e instanceof Error ? e.message : String(e) });
			} finally {
				enCurso = null;
			}
		})();
		return enCurso;
	},

	setPerfil: (perfil) => {
		lsSet(LS.edad, String(perfil.edad));
		lsSet(LS.altura, String(perfil.altura));
		lsSet(LS.peso, String(perfil.peso));
		lsSet(LS.pesoActual, String(perfil.peso));
		lsSet(LS.pesoObj, String(perfil.pesoObj));
		set({ perfil, estado: get().estado === "sin-datos" ? "listo" : get().estado });
	},
	setPlanEntreno: (plan) => {
		lsSet(LS.planEntreno, plan ?? "Ninguno");
		set({ planEntreno: plan });
	},
	setPlanDieta: (plan) => {
		lsSet(LS.planDieta, plan ?? "Proximamente");
		set({ planDieta: plan });
	},
	setDias: (dias) => {
		lsSet(LS.dias, dias);
		set({ dias });
	},
	cerrarSesion: async () => {
		try {
			await supabase.auth.signOut();
		} finally {
			try {
				localStorage.clear();
				sessionStorage.clear();
			} catch {
				/* nada */
			}
			set({ estado: "sin-sesion", user: null, perfil: null, planEntreno: null, planDieta: null, dias: [] });
		}
	},
}));
