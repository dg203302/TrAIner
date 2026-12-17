import { useEffect, useState } from "react";
import { useT } from "../../i18n";
import { cargarCatalogo } from "../../lib/catalogo";
import { entrenoCompletado } from "../../lib/legado";
import { normalizarDiasEntrenados } from "../../lib/planes";
import { edge, supabase, TABLA_PLANES } from "../../lib/supabase";
import { useSession } from "../../store/session";
import { dialogs } from "../../ui/Dialogs";
import { DrumWheel } from "../../ui/DrumPicker";
import { Hoja } from "./Hoja";
import { CODIGOS_DIA, generarPlanLocal, type DiaPlan, type Ejercicio } from "./plan";

// ── Detalle de un ejercicio (GIF, series, técnica) ──
export function DetalleEjercicio({ ex, dia, grupo, onCerrar }: { ex: Ejercicio | null; dia: DiaPlan | null; grupo?: string; onCerrar: () => void }) {
	const t = useT();
	return (
		<Hoja abierta={!!ex} onCerrar={onCerrar} accion={<button type="button" className="ios-drum-btn-pill-save" onClick={onCerrar}>{t("Listo", "Done")}</button>}>
			{ex && dia && (
				<div className="exercise-modal-desktop-grid">
					<div className="exercise-modal-left-col">
						<div className="ios-drum-headings">
							<h2 className="ios-drum-title" translate="no">{ex.nombre}</h2>
							<p className="ios-drum-subtitle">{`${dia.dia} · ${grupo || dia.enfoque || t("Entrenamiento", "Workout")}`}</p>
						</div>
						{ex.gifUrl && (
							<div className="modal-gif-wrapper" style={{ display: "flex" }}>
								<img src={ex.gifUrl} alt={t("Demostración de ejercicio", "Exercise demo")} className="modal-ex-gif" />
							</div>
						)}
						<div className="ex-metrics-3grid">
							<div className="ex-metric-box">
								<span className="ex-metric-number">{ex.series}</span>
								<span className="ex-metric-label">{t("Series", "Sets")}</span>
							</div>
							<div className="ex-metric-box">
								<span className="ex-metric-number">{ex.repeticiones}</span>
								<span className="ex-metric-label">Reps</span>
							</div>
							<div className="ex-metric-box">
								<span className="ex-metric-number">{ex.descanso_segundos}s</span>
								<span className="ex-metric-label">{t("Descanso", "Rest")}</span>
							</div>
						</div>
					</div>
					<div className="exercise-detail-body exercise-modal-right-col">
						<div className="ex-guide-box">
							<span className="ex-guide-heading">
								<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="2.5" fill="none">
									<circle cx="12" cy="12" r="10" />
									<line x1="12" y1="16" x2="12" y2="12" />
									<line x1="12" y1="8" x2="12.01" y2="8" />
								</svg>
								<span>{t("Técnica y Postura", "Technique")}</span>
							</span>
							<p className="ex-guide-text">{ex.tecnica || ex.descripcion}</p>
						</div>
						<div className="ex-guide-box">
							<span className="ex-guide-heading">
								<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="2.5" fill="none">
									<polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
									<polyline points="16 7 22 7 22 13" />
								</svg>
								<span>{t("Sobrecarga Progresiva", "Progression")}</span>
							</span>
							<p className="ex-guide-text">{ex.sobrecarga || "Incrementar 2.5 kg o 1-2 reps al dominar las repeticiones objetivo."}</p>
						</div>
						<div className="ex-guide-box">
							<span className="ex-guide-heading">
								<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="2.5" fill="none">
									<path d="M12 2a10 10 0 1 0 10 10H12V2z" />
								</svg>
								<span>{t("Respiración", "Breathing")}</span>
							</span>
							<p className="ex-guide-text">{ex.respiracion || "Inhalar en fase excéntrica y exhalar con potencia en concéntrica."}</p>
						</div>
					</div>
				</div>
			)}
		</Hoja>
	);
}

// ── Registrar entreno (tiempo y calorías con ruedas) ──
const HORAS = [0, 1, 2, 3, 4];
const MINUTOS = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];
const CALORIAS = [100, 150, 200, 250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750, 800, 900, 1000, 1200, 1500];
const pad = (n: number) => String(n).padStart(2, "0");

export function RegistrarEntreno({ dia, onCerrar }: { dia: DiaPlan | null; onCerrar: () => void }) {
	const t = useT();
	const { user, setDias } = useSession();
	const [modo, setModo] = useState<"time" | "calories">("time");
	const [horas, setHoras] = useState(1);
	const [minutos, setMinutos] = useState(0);
	const [kcal, setKcal] = useState(350);
	const [guardando, setGuardando] = useState(false);
	useEffect(() => {
		if (dia) setModo("time");
	}, [dia]);

	const ahora = new Date();
	const duracion = horas > 0 ? `${horas}h ${pad(minutos)}m` : `${minutos}m`;

	const confirmar = async () => {
		if (!dia || guardando) return;
		setGuardando(true);
		const fecha = `${ahora.getFullYear()}-${pad(ahora.getMonth() + 1)}-${pad(ahora.getDate())}`;
		const hora = `${pad(ahora.getHours())}:${pad(ahora.getMinutes())}`;
		const iso = ahora.toISOString();
		const min = Math.max(5, horas * 60 + minutos);
		const cal = Number(kcal) || 350;
		const id = globalThis.crypto?.randomUUID?.() ?? `${fecha}-${Date.now()}`;
		const userId = user?.id;

		// Registros previos: los de la base si hay, si no los locales.
		let previos = useSession.getState().dias;
		try {
			if (userId) {
				const { data } = await supabase.from(TABLA_PLANES).select("Dias_entrenados").eq("ID_user", userId).limit(1).maybeSingle();
				const deDb = normalizarDiasEntrenados(data?.Dias_entrenados);
				if (deDb.length) previos = deDb;
			}
		} catch (e) {
			console.warn("Aviso leyendo Dias_entrenados:", e);
		}

		const ejercicios = dia.ejercicios.map((e) => ({ nombre: e.nombre, series: e.series, repeticiones: e.repeticiones }));
		// Alias canónicos (tiempo_total_min, calories_burnt, hora_confirmacion, extendedProps) para Calendario e Inicio.
		const nuevo = {
			id,
			id_registro: id,
			dia: dia.dia,
			title: dia.dia,
			start: fecha,
			enfoque: dia.enfoque || "Entrenamiento",
			descripcion: dia.enfoque || "Entrenamiento",
			fecha,
			hora,
			hora_confirmacion: hora,
			timestamp: iso,
			confirmado_en: iso,
			status: "completado",
			duracion_minutos: min,
			tiempo_total_min: min,
			calorias: cal,
			calorias_quemadas: cal,
			ejercicios,
			extendedProps: { status: "completado", calories_burnt: cal, tiempo_total_min: min, hora_confirmacion: hora, confirmado_en: iso, descripcion: dia.enfoque || "Entrenamiento", ejercicios },
		};
		const lista = [...previos];
		const i = lista.findIndex((d) => d.fecha === fecha && d.dia === dia.dia);
		if (i >= 0) lista[i] = nuevo;
		else lista.push(nuevo);
		setDias(lista);

		try {
			if (userId) await supabase.from(TABLA_PLANES).update({ Dias_entrenados: lista }).eq("ID_user", userId);
			await edge("/guardar_registro_entreno", { id_usuario: userId, registro_entreno: lista });
		} catch (e) {
			console.warn("Error en sincronización de registro:", e);
		}
		setGuardando(false);
		onCerrar();
		dialogs.toast(t(`¡Entreno registrado! (${min} min · ${cal} kcal)`, `Workout logged! (${min} min · ${cal} kcal)`));
		entrenoCompletado();
	};

	return (
		<Hoja
			abierta={!!dia}
			onCerrar={onCerrar}
			bloqueada={guardando}
			titulo={t("Registrar Entreno", "Log Workout")}
			subtitulo={dia ? `${dia.dia} · ${dia.enfoque || t("Sesión diaria", "Daily session")}` : ""}
			accion={
				<button type="button" className="ios-drum-btn-pill-save" onClick={confirmar} disabled={guardando} style={guardando ? { opacity: 0.75 } : undefined}>
					{guardando ? t("Guardando...", "Saving...") : t("Confirmar", "Confirm")}
				</button>
			}
		>
			<div className="drum-segmented-control">
				<button type="button" className={`drum-segment-btn${modo === "time" ? " is-active" : ""}`} onClick={() => setModo("time")}>
					<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2">
						<circle cx="12" cy="12" r="10" />
						<polyline points="12 6 12 12 16 14" />
					</svg>
					<span>{t("Tiempo de Entreno", "Workout Time")}</span>
				</button>
				<button type="button" className={`drum-segment-btn${modo === "calories" ? " is-active" : ""}`} onClick={() => setModo("calories")}>
					<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2">
						<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z" />
					</svg>
					<span>{t("Calorías Quemadas", "Calories Burned")}</span>
				</button>
			</div>

			{dia && modo === "time" && (
				<div>
					<div className="drum-wheels-labels">
						<span style={{ flex: 1, textAlign: "center" }}>{t("Horas", "Hours")}</span>
						<span style={{ flex: 1, textAlign: "center" }}>{t("Minutos", "Minutes")}</span>
					</div>
					<div className="ios-drum-wheel-box">
						<div className="ios-drum-selection-frame" />
						<div className="ios-drum-gradient-top" />
						<div className="ios-drum-gradient-bottom" />
						<div className="ios-drum-columns">
							<DrumWheel items={HORAS} value={horas} format={(v) => `${v}h`} onChange={setHoras} />
							<DrumWheel items={MINUTOS} value={minutos} format={(v) => `${pad(v)}m`} onChange={setMinutos} />
						</div>
					</div>
				</div>
			)}
			{dia && modo === "calories" && (
				<div>
					<div className="drum-wheels-labels">
						<span style={{ flex: 1, textAlign: "center" }}>{t("Calorías (kcal)", "Calories (kcal)")}</span>
					</div>
					<div className="ios-drum-wheel-box cols-1">
						<div className="ios-drum-selection-frame" />
						<div className="ios-drum-gradient-top" />
						<div className="ios-drum-gradient-bottom" />
						<div className="ios-drum-columns">
							<DrumWheel items={CALORIAS} value={kcal} format={String} onChange={setKcal} />
						</div>
					</div>
				</div>
			)}

			<div className="log-workout-summary-card">
				<div className="log-summary-metrics-row">
					<div className="log-metric-pill">
						<span className="log-metric-val">{duracion}</span>
						<span className="log-metric-lbl">{t("Duración", "Duration")}</span>
					</div>
					<div style={{ width: "1px", height: "28px", background: "rgba(255,255,255,0.08)" }} />
					<div className="log-metric-pill">
						<span className="log-metric-val">{kcal} kcal</span>
						<span className="log-metric-lbl">{t("Calorías", "Calories")}</span>
					</div>
				</div>
				<div className="log-summary-meta-row">
					<span>{`${t("Fecha", "Date")}: ${pad(ahora.getDate())}/${pad(ahora.getMonth() + 1)}/${ahora.getFullYear()}`}</span>
					<span>{`${dia?.ejercicios.length ?? 0} ${t("ejercicios", "exercises")}`}</span>
				</div>
			</div>
		</Hoja>
	);
}

// ── Generar / regenerar plan con IA ──
const leerPref = <T,>(k: string, d: T): T => {
	try {
		const v = localStorage.getItem(k);
		return v == null ? d : (k === "plan_dias" ? JSON.parse(v) : v) as T;
	} catch {
		return d;
	}
};

export function GeneradorIA({
	abierta,
	regenerar,
	onCerrar,
	onGenerado,
}: {
	abierta: boolean;
	/** true: reemplaza el plan activo (título "Regenerar"). */
	regenerar: boolean;
	onCerrar: () => void;
	/** Recibe el plan generado; lo guarda la pantalla. Si lanza, se muestra el error. */
	onGenerado: (plan: Record<string, unknown>, dias: number) => Promise<void>;
}) {
	const t = useT();
	const perfil = useSession((s) => s.perfil);
	const [lugar, setLugar] = useState(() => leerPref("plan_lugar", "gimnasio"));
	const [objetivo, setObjetivo] = useState(() => leerPref("plan_objetivo", "musculo"));
	const [intensidad, setIntensidad] = useState(() => leerPref("plan_intensidad", "media"));
	const [dias, setDiasSel] = useState<string[]>(() => {
		const d = leerPref<string[]>("plan_dias", ["L", "M", "X", "J", "V"]);
		return Array.isArray(d) && d.length ? d : ["L", "M", "X", "J", "V"];
	});
	const [generando, setGenerando] = useState(false);

	const alternarDia = (d: string) =>
		setDiasSel((s) => (s.includes(d) ? (s.length > 1 ? s.filter((x) => x !== d) : s) : [...s, d]));

	const generar = async () => {
		if (generando) return;
		setGenerando(true);
		const ejerciciosPorDia = ({ baja: 4, media: 6, alta: 8 } as Record<string, number>)[intensidad] ?? 6;
		const altura = perfil?.altura || 175, peso = perfil?.peso || 70, pesoObj = perfil?.pesoObj || 75, edad = perfil?.edad || 25;
		try {
			let plan: Record<string, unknown> | null = null;
			// 1. Servicio IA con timeout defensivo (3,5 s), igual que la app vieja.
			try {
				const ctrl = new AbortController();
				const id = setTimeout(() => ctrl.abort(), 3500);
				const r = await edge<{ plan_entreno?: Record<string, unknown> }>(
					"/gen_plan_entreno",
					{
						idioma: t("es", "en"),
						lugar,
						objetivo,
						intensidad,
						ejercicios_por_dia: ejerciciosPorDia,
						dias,
						dias_semana: dias.map((c) => CODIGOS_DIA[c] || c),
						Altura: String(altura),
						Peso_actual: String(peso),
						Peso_objetivo: String(pesoObj),
						Edad: String(edad),
					},
					{ signal: ctrl.signal },
				);
				clearTimeout(id);
				if (r?.plan_entreno) plan = r.plan_entreno;
			} catch (e) {
				console.warn("Servicio IA no disponible, se genera la rutina localmente:", e);
			}
			// 2. Si no respondió a tiempo, el generador local.
			plan ??= generarPlanLocal(await cargarCatalogo(), { dias, lugar, objetivo, intensidad, ejerciciosPorDia, altura, peso, pesoObj, edad });
			await onGenerado(plan, dias.length);
			localStorage.setItem("plan_lugar", lugar);
			localStorage.setItem("plan_objetivo", objetivo);
			localStorage.setItem("plan_intensidad", intensidad);
			localStorage.setItem("plan_dias", JSON.stringify(dias));
			setGenerando(false);
			onCerrar();
		} catch (err) {
			console.error("Error generando plan:", err);
			setGenerando(false);
			await dialogs.alert({
				iconType: "danger",
				title: t("Error al generar", "Generation failed"),
				desc: (err as Error).message || t("No se pudo generar el plan. Por favor, inténtalo de nuevo.", "The plan could not be generated. Please try again."),
			});
		}
	};

	const pill = (val: string, actual: string, set: (v: string) => void, texto: string) => (
		<button key={val} type="button" className={`ai-pill-btn${actual === val ? " is-selected" : ""}`} onClick={() => set(val)}>
			<span>{texto}</span>
		</button>
	);
	const iniciales = t("es", "en") === "en" ? { L: "M", M: "T", X: "W", J: "T", V: "F", S: "S", D: "S" } : null;

	return (
		<Hoja
			abierta={abierta}
			onCerrar={onCerrar}
			bloqueada={generando}
			style={{ maxHeight: "92vh" }}
			titulo={regenerar ? t("Regenerar con IA", "Regenerate with AI") : t("Generar con IA", "Generate with AI")}
			subtitulo={regenerar ? t("Reconfigura y genera una nueva rutina con inteligencia artificial", "Reconfigure and generate a new routine with AI") : t("Rutina personalizada con inteligencia artificial", "Personalized routine with AI")}
			accion={
				!generando && (
					<button type="button" className="ios-drum-btn-pill-save" onClick={generar}>
						<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" style={{ marginRight: "4px", verticalAlign: "middle" }}>
							<path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" />
						</svg>
						<span>{t("Generar", "Generate")}</span>
					</button>
				)
			}
		>
			{!generando ? (
				<div className="ai-generator-body" style={{ display: "flex" }}>
					<div className="ai-opt-section">
						<span className="ai-opt-label">{t("Lugar de Entrenamiento", "Training Location")}</span>
						<div className="ai-opt-pills-row">
							{pill("gimnasio", lugar, setLugar, t("🏋️‍♂️ En Gimnasio", "🏋️‍♂️ At the Gym"))}
							{pill("casa", lugar, setLugar, t("🏠 En Casa", "🏠 At Home"))}
						</div>
					</div>
					<div className="ai-opt-section">
						<span className="ai-opt-label">{t("Objetivo Principal", "Main Goal")}</span>
						<div className="ai-opt-pills-row">
							{pill("musculo", objetivo, setObjetivo, t("💪 Masa Muscular", "💪 Muscle Gain"))}
							{pill("grasa", objetivo, setObjetivo, t("🔥 Pérdida de Grasa", "🔥 Fat Loss"))}
							{pill("fuerza", objetivo, setObjetivo, t("⚡ Fuerza Pura", "⚡ Pure Strength"))}
						</div>
					</div>
					<div className="ai-opt-section">
						<span className="ai-opt-label">{t("Volumen de Ejercicios por Día", "Exercises per Day")}</span>
						<div className="ai-opt-pills-row">
							{pill("baja", intensidad, setIntensidad, t("Baja (4 ejerc.)", "Low (4 ex.)"))}
							{pill("media", intensidad, setIntensidad, t("Media (6 ejerc.)", "Medium (6 ex.)"))}
							{pill("alta", intensidad, setIntensidad, t("Alta (8 ejerc.)", "High (8 ex.)"))}
						</div>
					</div>
					<div className="ai-opt-section">
						<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
							<span className="ai-opt-label" style={{ marginBottom: 0 }}>{t("Días de Entrenamiento", "Training Days")}</span>
							<span style={{ fontSize: "11px", color: "#2ed573", fontWeight: 700 }}>{t(`${dias.length} días seleccionados`, `${dias.length} days selected`)}</span>
						</div>
						<div className="ai-days-selector-row">
							{Object.keys(CODIGOS_DIA).map((c) => (
								<button key={c} type="button" className={`ai-day-toggle${dias.includes(c) ? " is-active" : ""}`} title={CODIGOS_DIA[c]} onClick={() => alternarDia(c)}>
									{iniciales ? iniciales[c as keyof typeof iniciales] : c}
								</button>
							))}
						</div>
					</div>
					<div className="ai-profile-summary-card">
						<div className="ai-profile-header">
							<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2">
								<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
								<circle cx="12" cy="7" r="4" />
							</svg>
							<span>{t("Parámetros Físicos para la IA", "Physical Parameters for the AI")}</span>
						</div>
						<div className="ai-profile-meta-grid">
							<div className="ai-profile-col">
								<span className="ai-prof-val">{perfil?.altura ? `${perfil.altura} cm` : "--"}</span>
								<span className="ai-prof-lbl">{t("Altura", "Height")}</span>
							</div>
							<div className="ai-profile-col">
								<span className="ai-prof-val">{perfil?.peso ? `${perfil.peso} kg` : "--"}</span>
								<span className="ai-prof-lbl">{t("Peso Actual", "Current Weight")}</span>
							</div>
							<div className="ai-profile-col">
								<span className="ai-prof-val">{perfil?.edad ? t(`${perfil.edad} años`, `${perfil.edad} yrs`) : "--"}</span>
								<span className="ai-prof-lbl">{t("Edad", "Age")}</span>
							</div>
						</div>
					</div>
				</div>
			) : (
				<div className="ai-loading-container" style={{ display: "flex" }}>
					<div className="ai-pulse-spinner">
						<svg viewBox="0 0 24 24" width="36" height="36" fill="currentColor">
							<path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" />
						</svg>
					</div>
					<h3 className="ai-loading-title">{t("Creando tu rutina con IA", "Creating your routine with AI")}</h3>
					<p className="ai-loading-desc">
						{t(
							"La inteligencia artificial está seleccionando los mejores ejercicios, series y repeticiones adaptados a tus objetivos...",
							"The AI is choosing the best exercises, sets and reps for your goals...",
						)}
					</p>
				</div>
			)}
		</Hoja>
	);
}
