import { useEffect, useMemo, useState } from "react";
import { useT } from "../../i18n";
import { buscar, cargarCatalogo, etiquetaGrupo } from "../../lib/catalogo";
import { cargarScript } from "../../lib/legado";
import { DIAS_NORM, normalizeStr } from "../../lib/planes";
import * as Planes from "../../lib/planesMulti";
import { edge, supabase, TABLA_PLANES } from "../../lib/supabase";
import { useSession } from "../../store/session";
import { AppHeader } from "../../shell/Shell";
import { dialogs } from "../../ui/Dialogs";
import { EditorManual } from "./EditorManual";
import { DetalleEjercicio, GeneradorIA, RegistrarEntreno } from "./Modales";
import { diasDelPlan, esDiaDescanso, planDesdeDias, type DiaPlan, type Ejercicio } from "./plan";
import "./entreno.css";
import { Anuncio } from "../../ui/Anuncio";

// Portado de plan_entreno.html: varios planes, días, detalle de ejercicio, editor manual, registro y generador con IA.

const ICONO_PESA = (
	<svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" fill="none" strokeWidth="2">
		<path d="m6.5 6.5 11 11" />
		<path d="m21 21-1-1" />
		<path d="m3 3 1 1" />
	</svg>
);

function TarjetaEjercicio({ ex, onAbrir }: { ex: Ejercicio; onAbrir: () => void }) {
	const t = useT();
	const cat = buscar(ex.nombre);
	const [rota, setRota] = useState(false);
	const gif = ex.gifUrl || cat?.gifUrl || "";
	const prog = typeof cat?.sobrecarga === "string" && cat.sobrecarga.includes("2,5 kg") ? "2.5 kg" : `${ex.repeticiones || "8-12"} reps`;
	return (
		<div className="exercise-card-square" role="button" tabIndex={0} onClick={onAbrir} onKeyDown={(e) => e.key === "Enter" && onAbrir()}>
			<div className="exercise-square-gif-wrap">
				{gif && !rota ? (
					<img src={gif} alt={ex.nombre} className="exercise-square-gif" loading="lazy" onError={() => setRota(true)} />
				) : (
					<div className="exercise-square-gif-fallback" style={{ display: "flex" }}>
						{ICONO_PESA}
					</div>
				)}
				<span className="exercise-square-badge-sets">
					{ex.series || 3} {t("sets", "sets")}
				</span>
			</div>
			<div className="exercise-square-info">
				<div className="exercise-square-row-title" title={ex.nombre} translate="no">
					{ex.nombre}
				</div>
				<div className="exercise-square-row-meta">
					<span className="exercise-square-prog-badge">
						<svg viewBox="0 0 24 24" width="10" height="10" stroke="currentColor" strokeWidth="3" fill="none">
							<polyline points="16 12 12 8 8 12" />
							<line x1="12" y1="16" x2="12" y2="8" />
						</svg>
						<span>{prog}</span>
					</span>
					<span className="exercise-square-rest">
						<svg viewBox="0 0 24 24" width="10" height="10" stroke="currentColor" fill="none" strokeWidth="2.5">
							<circle cx="12" cy="12" r="10" />
							<polyline points="12 6 12 12 16 14" />
						</svg>
						<span>{String(cat?.descanso ?? "90s")}</span>
					</span>
				</div>
			</div>
		</div>
	);
}

export default function Entreno() {
	const t = useT();
	const { user, planEntreno, setPlanEntreno } = useSession();
	const [catalogoListo, setCatalogoListo] = useState(false);
	useEffect(() => {
		cargarCatalogo().then(() => setCatalogoListo(true));
	}, []);

	// Biblioteca de planes (estable mientras no cambie el plan guardado: los ids nuevos se generan al leer).
	const lib = useMemo(() => Planes.leer(planEntreno), [planEntreno]);
	const planActivo = Planes.activo(lib);
	// eslint-disable-next-line react-hooks/exhaustive-deps
	const dias = useMemo(() => diasDelPlan(planActivo?.plan), [planActivo, catalogoListo]);

	// Día elegido: hoy por defecto, hasta que el usuario toque otro.
	const [elegido, setElegido] = useState<number | null>(null);
	const hoy = dias.findIndex((d) => normalizeStr(d.dia).includes(DIAS_NORM[new Date().getDay()]));
	const sel = Math.min(elegido ?? (hoy >= 0 ? hoy : 0), Math.max(0, dias.length - 1));
	const dia: DiaPlan | undefined = dias[sel];

	// Modales
	const [detalle, setDetalle] = useState<Ejercicio | null>(null);
	const [registrar, setRegistrar] = useState<DiaPlan | null>(null);
	const [editor, setEditor] = useState<{ dia: number } | null>(null);
	const [ia, setIa] = useState(false);
	const [creandoNuevo, setCreandoNuevo] = useState(false);

	/** Guarda la biblioteca completa (estado + localStorage + Supabase + backend) y devuelve el texto guardado. */
	const persistir = async (nueva: Planes.Biblioteca, generadoConIa?: boolean) => {
		const obj = Planes.serializar(nueva);
		const texto = obj ? JSON.stringify(obj) : "Ninguno";
		setPlanEntreno(obj);
		const userId = user?.id;
		if (!userId) return texto;
		try {
			const fila: Record<string, unknown> = { ID_user: userId, Plan_entreno: texto };
			if (typeof generadoConIa === "boolean") fila.Generado_con_ia = generadoConIa;
			await supabase.from(TABLA_PLANES).upsert(fila, { onConflict: "ID_user" });
		} catch (e) {
			console.warn("Error guardando planes en Supabase:", e);
		}
		try {
			await edge("/actualizar_cambios_plan", { plan_entreno: texto, id_usuario: userId });
		} catch (e) {
			console.warn("Error guardando cambios en /actualizar_cambios_plan:", e);
		}
		return texto;
	};

	const cambiarPlan = (id: string) => {
		const nueva = Planes.activar(lib, id);
		if (!nueva) return;
		setElegido(null);
		persistir(nueva);
	};

	const renombrar = async () => {
		if (!planActivo) return;
		const nombre = await dialogs.prompt({
			title: t("Renombrar plan", "Rename plan"),
			desc: t("Ponle un nombre para distinguirlo de tus otros planes.", "Give it a name to tell it apart from your other plans."),
			prompt: { value: planActivo.nombre, maxLength: Planes.MAX_NOMBRE },
		});
		if (nombre === null) return;
		const r = Planes.renombrar(lib, planActivo.id, nombre);
		if (typeof r === "string") return dialogs.toast(r === "repetido" ? t("Ya tienes un plan con ese nombre", "You already have a plan with that name") : t("Escribe un nombre para el plan", "Type a name for the plan"), "danger");
		persistir(r);
	};

	const nuevoPlan = async () => {
		if (!Planes.puedeCrear(lib))
			return dialogs.alert({
				iconType: "warning",
				title: t("Límite de planes", "Plan limit"),
				desc: t(`Puedes tener hasta ${Planes.MAX_PLANES} planes. Elimina uno para crear otro.`, `You can have up to ${Planes.MAX_PLANES} plans. Delete one to create another.`),
			});
		const modo = await dialogs.select({
			title: t("Nuevo plan", "New plan"),
			desc: t("Se guarda aparte: tus otros planes no se modifican. ¿Cómo quieres crearlo?", "It's saved separately: your other plans stay as they are. How do you want to create it?"),
			options: [
				{ value: "ia", label: t("Generar con IA", "Generate with AI") },
				{ value: "manual", label: t("Crear manualmente", "Create manually") },
			],
			confirmText: t("Continuar", "Continue"),
		});
		if (!modo) return;
		setCreandoNuevo(true);
		if (modo === "manual") setEditor({ dia: 0 });
		else setIa(true);
	};

	const eliminar = async () => {
		const ok = await dialogs.confirm({
			title: t("¿Eliminar plan de entreno?", "Delete workout plan?"),
			desc:
				planActivo && lib.planes.length > 1
					? t(`Se borrará «${planActivo.nombre}». Tus otros planes no se modifican.`, `“${planActivo.nombre}” will be deleted. Your other plans stay as they are.`)
					: t("Esta acción borrará tu rutina actual. Podrás crear una nueva cuando quieras.", "This deletes your current routine. You can create a new one anytime."),
			iconType: "danger",
			confirmText: t("Sí, eliminar plan", "Yes, delete plan"),
			isDanger: true,
		});
		if (!ok) return;
		await persistir(planActivo ? Planes.eliminar(lib, planActivo.id) : { activoId: null, planes: [] });
		dialogs.toast(t("Plan de entrenamiento eliminado", "Workout plan deleted"));
		setElegido(null);
	};

	const exportar = async () => {
		if (!planActivo || !dias.length) return;
		dialogs.toast(t("Preparando PDF...", "Preparing PDF..."), "info");
		try {
			await cargarScript("/Scripts/exportar_plan.js?v=1");
			await window.PTExportPlan?.exportar({ nombre: planActivo.nombre, dias, buscar: (n) => buscar(n) ?? null });
		} catch (err) {
			console.warn("Error exportando el plan:", err);
			dialogs.toast(t("No se pudo exportar el plan", "The plan could not be exported"), "danger");
		}
	};

	const guardarManual = async (nuevosDias: DiaPlan[]) => {
		const nueva = Planes.guardar(lib, planDesdeDias(nuevosDias), { nuevo: creandoNuevo });
		if (!nueva) throw new Error(t("El plan no tiene un formato válido.", "The plan has an invalid format."));
		setCreandoNuevo(false);
		setElegido(null);
		await persistir(nueva, false);
	};

	const guardarGenerado = async (plan: Record<string, unknown>, n: number) => {
		const nueva = Planes.guardar(lib, plan, { nuevo: creandoNuevo });
		if (!nueva) throw new Error(t("El plan generado no tiene un formato válido.", "The generated plan has an invalid format."));
		setCreandoNuevo(false);
		setElegido(null);
		const texto = await persistir(nueva, true);
		// El backend crea la fila del usuario si aún no existe.
		edge("/generar_plan_entreno", { id_usuario: user?.id, plan_entreno: texto }).catch((e) => console.warn("Aviso guardando en backend:", e));
		dialogs.toast(t(`¡Rutina creada con IA! (${n} días)`, `AI routine created! (${n} days)`));
	};

	const cerrarEditor = () => {
		setEditor(null);
		setCreandoNuevo(false);
	};
	const cerrarIa = () => {
		setIa(false);
		setCreandoNuevo(false);
	};

	const totalEj = dias.reduce((a, d) => a + d.ejercicios.length, 0);
	const descanso = dia ? esDiaDescanso(dia) : false;

	const selectorPlanes = lib.planes.length > 0 && (
		<div className="plan-switcher" role="tablist" aria-label={t("Mis planes", "My plans")}>
			{lib.planes.map((p) => {
				const act = p.id === lib.activoId;
				return (
					<button
						key={p.id}
						type="button"
						className={`plan-switch-chip${act ? " is-active" : ""}`}
						role="tab"
						aria-selected={act}
						title={act ? t("Renombrar plan", "Rename plan") : undefined}
						onClick={() => (act ? renombrar() : cambiarPlan(p.id))}
					>
						<span translate="no">{p.nombre}</span>
						{act && (
							<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
								<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
							</svg>
						)}
					</button>
				);
			})}
			<button type="button" className="plan-switch-chip plan-switch-new" onClick={nuevoPlan}>
				{t("+ Nuevo plan", "+ New plan")}
			</button>
		</div>
	);

	return (
		<div className="pg-entreno">
			<div className="app-container">
				<AppHeader titulo={t("Plan de Entreno", "Workout Plan")} />

				<main className="page-content">
					<div className="workout-desktop-workspace">
						<aside className="workout-desktop-aside">
							<div>
								{selectorPlanes}
								{dias.length === 0 ? (
									<div className="plan-empty-card">
										<div className="plan-empty-icon">
											<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
												<path d="m6.5 6.5 11 11" />
												<path d="m21 21-1-1" />
												<path d="m3 3 1 1" />
												<path d="m18 22 4-4" />
												<path d="m2 6 4-4" />
												<path d="m3 10 7-7" />
												<path d="m14 21 7-7" />
											</svg>
										</div>
										<h2 className="plan-empty-title">{t("Sin Plan Activo", "No Active Workout Plan")}</h2>
										<p className="plan-empty-subtitle">
											{t(
												"Diseña tu rutina de entrenamiento personalizada con series, repeticiones y GIFs demostrativos adaptados a tus objetivos.",
												"Create a custom training plan with exercises, sets, reps and animated GIFs.",
											)}
										</p>
										<div className="plan-empty-actions" style={{ display: "flex", gap: "10px", width: "100%", marginTop: "14px" }}>
											<button type="button" className="btn-create-plan" style={{ flex: 1.2, background: "#ffffff", color: "#0c0d10", boxShadow: "0 4px 14px rgba(255,255,255,0.18)" }} onClick={() => setIa(true)}>
												<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" style={{ marginRight: "4px", verticalAlign: "middle" }}>
													<path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" />
												</svg>
												<span>{t("Generar con IA", "Generate with AI")}</span>
											</button>
											<button type="button" className="btn-create-plan" style={{ flex: 1, background: "rgba(255,255,255,0.08)", color: "#fff", border: "1px solid rgba(255,255,255,0.12)" }} onClick={() => setEditor({ dia: 0 })}>
												<span>Manual</span>
											</button>
										</div>
									</div>
								) : (
									<div className="plan-hero-card">
										<div className="plan-hero-top">
											<span className="plan-badge-tag highlight">{t("Rutina Activa", "Active Routine")}</span>
											<div className="plan-hero-actions">
												<button type="button" className="btn-icon-hero btn-ai-action" title={t("Regenerar con IA", "Regenerate with AI")} aria-label={t("Regenerar con IA", "Regenerate with AI")} onClick={() => setIa(true)}>
													<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
														<path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" />
													</svg>
												</button>
												<button type="button" className="btn-icon-hero" title={t("Exportar a PDF", "Export to PDF")} aria-label={t("Exportar a PDF", "Export to PDF")} onClick={exportar}>
													<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
														<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
														<polyline points="7 10 12 15 17 10" />
														<line x1="12" y1="15" x2="12" y2="3" />
													</svg>
												</button>
												<button type="button" className="btn-icon-hero" title={t("Editar Rutina Manualmente", "Edit routine")} aria-label={t("Editar", "Edit")} onClick={() => setEditor({ dia: sel })}>
													<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
														<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
													</svg>
												</button>
												<button type="button" className="btn-icon-hero btn-danger-action" title={t("Eliminar Plan", "Delete plan")} aria-label={t("Eliminar", "Delete")} onClick={eliminar}>
													<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
														<polyline points="3 6 5 6 21 6" />
														<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
													</svg>
												</button>
											</div>
										</div>
										<div className="plan-hero-body">
											<h2 className="plan-hero-title" translate="no">
												{planActivo?.nombre || t("Plan de Entrenamiento Semanal", "Weekly Training Plan")}
											</h2>
											<p className="plan-hero-desc">{t("Rutina personalizada con progresión de series, cargas y GIFs.", "Personalized routine with set and load progression and GIFs.")}</p>
											<div className="plan-meta-row">
												<div className="plan-meta-item">
													<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
														<rect x="3" y="4" width="18" height="18" rx="2" />
														<line x1="16" y1="2" x2="16" y2="6" />
														<line x1="8" y1="2" x2="8" y2="6" />
													</svg>
													<span>{t(`${dias.length} días / sem`, `${dias.length} days / wk`)}</span>
												</div>
												<div className="plan-meta-item">
													<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
														<circle cx="12" cy="12" r="10" />
														<polyline points="12 6 12 12 16 14" />
													</svg>
													<span>{t(`${totalEj} ejercicios`, `${totalEj} exercises`)}</span>
												</div>
											</div>
										</div>
									</div>
								)}
							</div>

							{dias.length > 0 && (
								<div className="days-nav-wrapper" style={{ display: "flex" }}>
									<div className="days-nav-title-row">
										<span className="section-label">{t("Días de Entrenamiento", "Training Days")}</span>
										<span className="plan-badge-tag">{t(`${dias.length} días`, `${dias.length} days`)}</span>
									</div>
									<div className="days-scroll-container">
										{dias.map((d, i) => (
											<div key={d.dia + i} className={`day-tab-pill${i === sel ? " is-active" : ""}`} role="button" tabIndex={0} onClick={() => setElegido(i)} onKeyDown={(e) => e.key === "Enter" && setElegido(i)}>
												<span className="day-pill-name">{d.dia}</span>
												<span className="day-pill-focus">{esDiaDescanso(d) ? t("Descanso", "Rest") : d.enfoque || t(`${d.ejercicios.length} ejerc.`, `${d.ejercicios.length} ex.`)}</span>
											</div>
										))}
									</div>
								</div>
							)}
							<Anuncio />
						</aside>

						<section className="workout-desktop-main">
							{dia && (
								<>
									<div className="day-focus-desktop-banner">
										<div className="day-focus-header" style={{ display: "flex" }}>
											<div className="day-focus-indicator-wrap desktop-only">
												<svg className="day-focus-indicator-svg" viewBox="0 0 58 58">
													<circle className="day-focus-indicator-bg" cx="29" cy="29" r="25" />
													<circle className="day-focus-indicator-progress" cx="29" cy="29" r="25" />
												</svg>
												<span className="day-focus-indicator-num">{sel + 1}</span>
											</div>
											<div className="day-focus-info">
												<h3 className="day-focus-title">{dia.dia}</h3>
												<p className="day-focus-sub">{`${t("Enfoque", "Focus")}: ${dia.enfoque || t("Rutina del día", "Today's routine")}`}</p>
											</div>
										</div>
										<div className="day-action-container" style={{ display: "block" }}>
											<button type="button" className="btn-log-workout-main" onClick={() => setRegistrar(dia)}>
												<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
													<polyline points="20 6 9 17 4 12" />
												</svg>
												<span className="mobile-only">{t("Registrar", "Log Session")}</span>
												<span className="desktop-only">{t("Registrar Entrenamiento", "Log Session")}</span>
											</button>
										</div>
									</div>
									<div className="workout-desktop-main-header desktop-only">
										<div>
											<h3 className="workout-section-title">{t("Ejercicios Programados", "Scheduled Exercises")}</h3>
											<p className="workout-section-sub">{t("Técnica recomendada, series, repeticiones y tiempo de descanso", "Recommended technique, sets, reps and rest time")}</p>
										</div>
									</div>
									<div className="exercises-list-wrapper">
										{descanso && dia.ejercicios.length === 0 ? (
											<div className="plan-empty-card" style={{ padding: "36px 20px", gridColumn: "1 / -1", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: "12px", background: "rgba(24, 26, 31, 0.7)", border: "1px solid rgba(255, 255, 255, 0.08)", borderRadius: "20px" }}>
												<div style={{ width: "52px", height: "52px", borderRadius: "50%", background: "rgba(157, 243, 255, 0.08)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--accent)", marginBottom: "2px" }}>
													<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2">
														<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
													</svg>
												</div>
												<h3 style={{ fontSize: "19px", fontWeight: 800, color: "#fff", margin: 0 }}>{t("Día de Descanso", "Rest Day")}</h3>
												<p className="plan-empty-subtitle" style={{ margin: 0, maxWidth: "320px", fontSize: "13.5px", color: "var(--text-secondary)", lineHeight: 1.5 }}>
													{t(
														"Día dedicado a la recuperación muscular y regeneración del sistema nervioso. Hidrátate y mantén una buena nutrición para rendir al máximo en tu próxima sesión.",
														"A day for muscle recovery and nervous-system regeneration. Stay hydrated and eat well to perform at your best next session.",
													)}
												</p>
												<button type="button" className="btn-create-plan" style={{ padding: "9px 18px", fontSize: "13px", marginTop: "4px", background: "rgba(255, 255, 255, 0.08)", color: "#fff", border: "1px solid rgba(255, 255, 255, 0.12)" }} onClick={() => setEditor({ dia: sel })}>
													{t("+ Añadir ejercicios a este día", "+ Add exercises to this day")}
												</button>
											</div>
										) : (
											dia.ejercicios.map((ex, i) => <TarjetaEjercicio key={`${sel}-${i}-${ex.nombre}`} ex={ex} onAbrir={() => setDetalle(ex)} />)
										)}
									</div>
								</>
							)}
						</section>
					</div>
				</main>
			</div>

			<DetalleEjercicio ex={detalle} dia={dia ?? null} grupo={detalle ? etiquetaGrupo(buscar(detalle.nombre)?.grupo ?? "") : undefined} onCerrar={() => setDetalle(null)} />
			<RegistrarEntreno dia={registrar} onCerrar={() => setRegistrar(null)} />
			<EditorManual abierto={!!editor} diasPlan={creandoNuevo ? [] : dias} diaInicial={editor?.dia ?? 0} onCerrar={cerrarEditor} onGuardar={guardarManual} />
			<GeneradorIA abierta={ia} regenerar={!creandoNuevo && dias.length > 0} onCerrar={cerrarIa} onGenerado={guardarGenerado} />
		</div>
	);
}
