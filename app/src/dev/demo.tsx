import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useLang } from "../i18n";
import { cargarCatalogo } from "../lib/catalogo";
import { LS } from "../lib/ls";
import { guardar, leer, renombrar, serializar } from "../lib/planesMulti";
import { supabase } from "../lib/supabase";
import { generarDietaLocal } from "../pages/Alimentacion/dieta";
import { generarPlanLocal } from "../pages/Entreno/plan";
import { useSession } from "../store/session";
import "./demo.css";

// Modo demo (solo en desarrollo): muestra cada pantalla con datos de ejemplo, sin login ni backend.
// Se activa con ?demo en la URL y se apaga con ?demo=salir. Mientras está activo:
//  - las consultas a Supabase devuelven vacío y las funciones de Netlify responden con datos de ejemplo,
//    así que nada sale del navegador;
//  - el id de usuario es uno ficticio (ID_DEMO), para que Perfil y el alta de usuario puedan "guardar".

const FLAG = "pt_demo";
const ID_DEMO = "demo-usuario";
const EDGE = /^\/(gen_plan_entreno|gen_plan_alimenta|generar_plan_entreno|generar_plan_alimentacion|registrar_usuario_nuevo|cargar_cambios_perfil|eliminar_cuenta_perfil|actualizar_cambios_plan|actualizar_cambios_plan_alimentacion|guardar_registro_entreno|IA_chatbot)$/;

export function demoPedido(): boolean {
	const q = new URLSearchParams(location.search).get("demo");
	if (q === "salir") {
		sessionStorage.removeItem(FLAG);
		if (localStorage.getItem(LS.id) === ID_DEMO) {
			localStorage.removeItem(LS.id);
			localStorage.removeItem(LS.email);
		}
		return false;
	}
	if (q !== null) sessionStorage.setItem(FLAG, "1");
	return sessionStorage.getItem(FLAG) === "1";
}

const PERFIL = { edad: 28, altura: 176, peso: 78, pesoObj: 72 };

async function datosDeEjemplo() {
	const db = await cargarCatalogo();
	const base = { ejerciciosPorDia: 5, altura: PERFIL.altura, peso: PERFIL.peso, pesoObj: PERFIL.pesoObj, edad: PERFIL.edad };
	let lib = leer(null);
	lib = guardar(lib, generarPlanLocal(db, { ...base, dias: ["L", "M", "J", "V"], lugar: "gimnasio", objetivo: "musculo", intensidad: "media" }), { nuevo: true }) ?? lib;
	const r1 = renombrar(lib, lib.activoId!, "Fuerza en gimnasio");
	if (typeof r1 === "object") lib = r1;
	lib = guardar(lib, generarPlanLocal(db, { ...base, dias: ["L", "X", "V"], lugar: "casa", objetivo: "grasa", intensidad: "baja" }), { nuevo: true }) ?? lib;
	const r2 = renombrar(lib, lib.activoId!, "En casa");
	if (typeof r2 === "object") lib = r2;
	lib = { ...lib, activoId: lib.planes[0].id };

	const dieta = generarDietaLocal({ objetivo: "grasa", intensidad: "media", ...PERFIL });

	// Registros de entreno de las últimas 7 semanas, con algunos días salteados.
	const nombres = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
	const dias: Record<string, unknown>[] = [];
	const hoy = new Date();
	for (let i = 48; i >= 0; i--) {
		const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - i);
		if ([0, 3, 6].includes(d.getDay()) || i % 11 === 5) continue;
		const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
		const min = 40 + ((i * 7) % 35);
		dias.push({
			id_registro: `demo-${iso}`,
			title: nombres[d.getDay()],
			start: iso,
			extendedProps: { status: "completado", calories_burnt: min * 7, tiempo_total_min: min, hora_confirmacion: `${17 + (i % 3)}:${i % 2 ? "15" : "40"}` },
		});
	}
	return { planEntreno: serializar(lib), planDieta: dieta, dias };
}

export type Escenario = "completo" | "vacio" | "sin-sesion" | "sin-datos";

async function aplicar(esc: Escenario) {
	const s = useSession.getState();
	const comun = { user: null, nombre: "Atleta Demo", error: null };
	if (esc === "sin-sesion") return useSession.setState({ ...comun, estado: "sin-sesion" });
	if (esc === "sin-datos") return useSession.setState({ ...comun, estado: "sin-datos", perfil: null });
	s.setPerfil(PERFIL);
	if (esc === "vacio") {
		s.setPlanEntreno(null);
		s.setPlanDieta(null);
		s.setDias([]);
	} else {
		const d = await datosDeEjemplo();
		s.setPlanEntreno(d.planEntreno);
		s.setPlanDieta(d.planDieta);
		s.setDias(d.dias);
	}
	useSession.setState({ ...comun, estado: "listo" });
}

/** Respuestas de ejemplo de las funciones de Netlify. */
async function respuestaEdge(ruta: string, body: Record<string, unknown>): Promise<Response> {
	await new Promise((r) => setTimeout(r, ruta === "/IA_chatbot" ? 900 : 250));
	let data: unknown = { ok: true, demo: true }; // los generadores no reciben plan y usan el local
	if (ruta === "/IA_chatbot") {
		const en = body.idioma === "en";
		data = {
			respuesta: en
				? `**Demo mode:** this is a sample reply to "${body.consulta}".\n- The real AI answers once the Netlify functions are running\n- Your history is still saved in this browser`
				: `**Modo demo:** esta es una respuesta de ejemplo a "${body.consulta}".\n- La IA real responde cuando corren las funciones de Netlify\n- El historial igual se guarda en este navegador`,
		};
	}
	return new Response(JSON.stringify(data), { status: 200, headers: { "Content-Type": "application/json" } });
}

/** Consulta a Supabase que no hace nada: cualquier cadena (.select().eq()...) termina en { data: [], error: null }. */
function consultaVacia(): unknown {
	const fin = Promise.resolve({ data: [], error: null });
	const p: unknown = new Proxy(() => {}, {
		get: (_t, k) => (k === "then" ? fin.then.bind(fin) : k === "catch" ? fin.catch.bind(fin) : k === "finally" ? fin.finally.bind(fin) : () => p),
		apply: () => p,
	});
	return p;
}

export async function activarDemo() {
	// Primero se cortan Supabase y las funciones; recién después se guarda el id ficticio.
	const fetchReal = window.fetch.bind(window);
	window.fetch = async (input, init) => {
		const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
		if (url.origin === location.origin && EDGE.test(url.pathname)) {
			let body: Record<string, unknown> = {};
			try {
				body = JSON.parse(String(init?.body ?? "{}"));
			} catch {
				/* sin cuerpo */
			}
			return respuestaEdge(url.pathname, body);
		}
		return fetchReal(input, init);
	};

	const sb = supabase as unknown as { from: unknown; auth: Record<string, unknown> };
	sb.from = () => consultaVacia();
	sb.auth.getSession = async () => ({ data: { session: null }, error: null });
	sb.auth.getUser = async () => ({ data: { user: null }, error: null });
	sb.auth.signOut = async () => ({ error: null });
	// "Continuar con Google" simula un login exitoso.
	sb.auth.signInWithOAuth = () => {
		aplicar("completo");
		return new Promise(() => {});
	};

	useSession.setState({
		cargar: async () => {},
		cerrarSesion: async () => {
			useSession.setState({ estado: "sin-sesion", user: null });
		},
	});
	localStorage.setItem(LS.id, ID_DEMO);
	localStorage.setItem(LS.email, "demo@trainer.ai");
	await aplicar("completo");
	console.info("[TrAIner] Modo demo activo: nada se guarda en Supabase. Salir: ?demo=salir");
}

const PANTALLAS: { ruta: string; nombre: string; esc?: Escenario }[] = [
	{ ruta: "/login", nombre: "Login", esc: "sin-sesion" },
	{ ruta: "/bienvenida", nombre: "Alta de usuario", esc: "sin-datos" },
	{ ruta: "/", nombre: "Inicio" },
	{ ruta: "/entreno", nombre: "Plan de entreno" },
	{ ruta: "/alimentacion", nombre: "Alimentación" },
	{ ruta: "/calendario", nombre: "Calendario" },
	{ ruta: "/chat", nombre: "Chat" },
	{ ruta: "/perfil", nombre: "Perfil" },
];

/** Panel flotante para saltar entre pantallas y cambiar los datos de ejemplo. */
export function PanelDemo() {
	const navigate = useNavigate();
	const { pathname } = useLocation();
	const { lang, setLang } = useLang();
	const [abierto, setAbierto] = useState(false);
	const [ocupado, setOcupado] = useState(false);

	const ir = async (ruta: string, esc?: Escenario) => {
		setOcupado(true);
		const estado = useSession.getState().estado;
		if (esc) await aplicar(esc);
		else if (estado !== "listo") await aplicar("completo");
		setOcupado(false);
		navigate(ruta);
	};
	const datos = async (esc: Escenario) => {
		setOcupado(true);
		await aplicar(esc);
		setOcupado(false);
		if (["/login", "/bienvenida"].includes(pathname)) navigate("/");
	};

	return (
		<div className={`pt-demo${abierto ? " is-open" : ""}`}>
			{abierto && (
				<div className="pt-demo-panel">
					<div className="pt-demo-title">Modo demo · sin backend</div>
					<div className="pt-demo-grid">
						{PANTALLAS.map((p) => (
							<button key={p.ruta} type="button" disabled={ocupado} className={pathname === p.ruta ? "is-active" : ""} onClick={() => ir(p.ruta, p.esc)}>
								{p.nombre}
							</button>
						))}
					</div>
					<div className="pt-demo-sub">Datos</div>
					<div className="pt-demo-row">
						<button type="button" disabled={ocupado} onClick={() => datos("completo")}>Con planes y registros</button>
						<button type="button" disabled={ocupado} onClick={() => datos("vacio")}>Usuario nuevo (vacío)</button>
					</div>
					<div className="pt-demo-sub">Idioma</div>
					<div className="pt-demo-row">
						{(["es", "en"] as const).map((l) => (
							<button key={l} type="button" className={lang === l ? "is-active" : ""} onClick={() => setLang(l)}>
								{l.toUpperCase()}
							</button>
						))}
						<a href="?demo=salir">Salir del demo</a>
					</div>
				</div>
			)}
			<button type="button" className="pt-demo-fab" onClick={() => setAbierto(!abierto)} aria-expanded={abierto}>
				{abierto ? "×" : "DEMO"}
			</button>
		</div>
	);
}
