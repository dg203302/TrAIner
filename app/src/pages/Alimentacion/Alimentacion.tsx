import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useT } from "../../i18n";
import { LS, lsSet } from "../../lib/ls";
import { DIAS_NORM, normalizeStr } from "../../lib/planes";
import { edge, supabase, TABLA_PLANES } from "../../lib/supabase";
import { useSession } from "../../store/session";
import { AppHeader } from "../../shell/Shell";
import { dialogs } from "../../ui/Dialogs";
import { FlechaCerrar } from "../Entreno/Hoja";
import { diasDeDieta, generarDietaLocal, type Comida, type DiaDieta } from "./dieta";
import "./alimentacion.css";
import { Anuncio } from "../../ui/Anuncio";

// Portado de plan_alimentacion.html: plan semanal, comidas del día, detalle, resumen y generador con IA.

const DESTELLO = (
	<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
		<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
	</svg>
);
const INFO = (tam: number) => (
	<svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
		<circle cx="12" cy="12" r="10" />
		<line x1="12" y1="16" x2="12" y2="12" />
		<line x1="12" y1="8" x2="12.01" y2="8" />
	</svg>
);

function Hoja({ abierta, onCerrar, bloqueada, titulo, subtitulo, accion, children }: { abierta: boolean; onCerrar: () => void; bloqueada?: boolean; titulo: ReactNode; subtitulo: ReactNode; accion?: ReactNode; children: ReactNode }) {
	const t = useT();
	const cerrar = () => !bloqueada && onCerrar();
	return (
		<div className={`custom-sheet-backdrop${abierta ? " is-open" : ""}`} aria-hidden={!abierta} onClick={(e) => e.target === e.currentTarget && cerrar()}>
			<div className="custom-sheet-card" role="dialog" aria-modal="true">
				<div className="ios-drum-header">
					<button type="button" className="ios-drum-btn-circle" aria-label={t("Cerrar", "Close")} onClick={cerrar} style={bloqueada ? { opacity: 0.3, pointerEvents: "none" } : undefined}>
						<FlechaCerrar />
					</button>
					{accion && <div className="ios-drum-header-right">{accion}</div>}
				</div>
				<div className="ios-drum-headings">
					<h2 className="ios-drum-title">{titulo}</h2>
					<p className="ios-drum-subtitle">{subtitulo}</p>
				</div>
				{children}
			</div>
		</div>
	);
}

const Tips = ({ items }: { items: string[] }) => (
	<>
		{items.map((x, i) => (
			<li key={i} className="diet-tip-item">
				<span className="diet-tip-bullet">✦</span>
				<span>{x}</span>
			</li>
		))}
	</>
);

export default function Alimentacion() {
	const t = useT();
	const { user, planDieta, setPlanDieta } = useSession();
	const dias = useMemo(() => diasDeDieta(planDieta), [planDieta]);

	const hoy = dias.findIndex((d) => normalizeStr(d.dia).includes(DIAS_NORM[new Date().getDay()]));
	const [elegido, setElegido] = useState<number | null>(null);
	useEffect(() => setElegido(null), [planDieta]);
	const sel = Math.min(elegido ?? (hoy >= 0 ? hoy : 0), Math.max(0, dias.length - 1));
	const dia: DiaDieta | undefined = dias[sel];

	const [comida, setComida] = useState<Comida | null>(null);
	const [resumen, setResumen] = useState(false);
	const [ia, setIa] = useState(false);

	const eliminar = async () => {
		const ok = await dialogs.confirm({
			title: t("¿Eliminar plan nutricional?", "Delete nutrition plan?"),
			desc: t("Esta acción borrará tu plan de alimentación actual de tu cuenta.", "This deletes your current meal plan from your account."),
			iconType: "danger",
			confirmText: t("Sí, eliminar", "Yes, delete"),
			isDanger: true,
		});
		if (!ok) return;
		setPlanDieta(null);
		lsSet(LS.planDieta, "Ninguno");
		localStorage.setItem("plan_alim_usuario", "Ninguno");
		if (user?.id) {
			try {
				await supabase.from(TABLA_PLANES).update({ Plan_alimenta: "Ninguno" }).eq("ID_user", user.id);
			} catch (e) {
				console.warn("Aviso actualizando Planes en Supabase:", e);
			}
			edge("/actualizar_cambios_plan_alimentacion", { id_usuario: user.id, plan_alimenta: "Ninguno" }).catch((e) => console.warn("Aviso /actualizar_cambios_plan_alimentacion:", e));
		}
		dialogs.toast(t("Plan nutricional eliminado correctamente", "Nutrition plan deleted"));
	};

	const promedio = dias.length ? Math.round(dias.reduce((a, d) => a + (d.calorias_objetivo || 2400), 0) / dias.length) : 0;
	const tipsDia = dia ? [...dia.recomendaciones, ...dia.tips].slice(0, 3) : [];

	return (
		<div className="pg-alimentacion">
			<div className="app-container">
				<AppHeader titulo={t("Alimentación", "Nutrition")} />
				<main className="page-content">
					<div className="nutrition-desktop-workspace">
						<aside className="nutrition-desktop-aside">
							<section>
								{!dia ? (
									<div className="plan-empty-card">
										<div className="plan-empty-icon">
											<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
												<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
												<path d="M7 2v20" />
												<path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
											</svg>
										</div>
										<h2 className="plan-empty-title">{t("Sin Plan Nutricional", "No Nutrition Plan")}</h2>
										<p className="plan-empty-desc">
											{t(
												"Generá un plan de alimentación semanal personalizado con inteligencia artificial adaptado a tus metas calóricas y biométricas.",
												"Create a personalized weekly meal plan with AI, tailored to your calorie and body goals.",
											)}
										</p>
										<button className="btn-primary-action" style={{ marginTop: "8px" }} onClick={() => setIa(true)}>
											<span>{t("Crear Plan con IA", "Create Plan with AI")}</span>
											{DESTELLO}
										</button>
									</div>
								) : (
									<div className="plan-hero-card">
										<div className="plan-hero-top">
											<span className="plan-badge-tag highlight">{t("PLAN NUTRICIONAL ACTIVO", "ACTIVE NUTRITION PLAN")}</span>
											<div className="plan-hero-actions">
												<button className="btn-icon-hero" title={t("Regenerar plan con IA", "Regenerate with AI")} aria-label={t("Regenerar plan con IA", "Regenerate with AI")} onClick={() => setIa(true)}>
													{DESTELLO}
												</button>
												<button className="btn-icon-hero btn-danger-action" title={t("Eliminar plan", "Delete plan")} aria-label={t("Eliminar plan", "Delete plan")} onClick={eliminar}>
													<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
														<path d="M3 6h18" />
														<path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
														<path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
													</svg>
												</button>
											</div>
										</div>
										<div>
											<h2 className="plan-hero-title">{t("Plan de Alimentación Semanal", "Weekly Meal Plan")}</h2>
											<p className="plan-hero-desc">{t("Estrategia nutricional adaptada para maximizar tu energía y composición corporal.", "A nutrition strategy tailored to maximize your energy and body composition.")}</p>
										</div>
										<div className="plan-meta-row">
											<div className="plan-meta-item">
												<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
													<rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
													<line x1="16" y1="2" x2="16" y2="6" />
													<line x1="8" y1="2" x2="8" y2="6" />
													<line x1="3" y1="10" x2="21" y2="10" />
												</svg>
												<span>{t(`${dias.length} días configurados`, `${dias.length} days set`)}</span>
											</div>
											<div className="plan-meta-item">
												<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
													<path d="M12 2v20" />
													<path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
												</svg>
												<span>{t(`~${promedio.toLocaleString()} kcal / día`, `~${promedio.toLocaleString()} kcal / day`)}</span>
											</div>
										</div>
									</div>
								)}
							</section>

							{dia && (
								<section className="days-nav-wrapper" style={{ display: "block" }}>
									<div className="days-nav-header desktop-only">
										<span className="days-nav-title">{t("Días de Alimentación", "Meal Days")}</span>
									</div>
									<div className="days-nav-container">
										{dias.map((d, i) => (
											<button
												key={d.dia + i}
												className={`day-pill-btn${i === sel ? " is-active" : ""}`}
												onClick={(e) => {
													setElegido(i);
													e.currentTarget.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
												}}
											>
												{d.dia}
											</button>
										))}
									</div>
								</section>
							)}

							{tipsDia.length > 0 && (
								<section className="diet-tips-card" style={{ display: "flex" }}>
									<div className="diet-tips-title">
										{INFO(16)}
										<span>{t("Consejos de Nutrición de Hoy", "Today's Nutrition Tips")}</span>
									</div>
									<ul className="diet-tips-list">
										<Tips items={tipsDia} />
									</ul>
								</section>
							)}
							<Anuncio />
						</aside>

						{dia && (
							<section className="nutrition-desktop-main">
								<section className="day-focus-card" style={{ display: "flex" }}>
									<div className="day-focus-top">
										<h2 className="day-focus-title">{dia.dia}</h2>
										<div className="day-cal-badge">
											<span>{dia.calorias_objetivo ? dia.calorias_objetivo.toLocaleString() : "2.400"}</span>
											<span>kcal</span>
										</div>
									</div>
									<div className="day-focus-bottom-row">
										<div className="day-macros-row">
											<span className="macro-pill carb-pill">
												{t("Carbos", "Carbs")}: <strong>{dia.macros.carbohidratos}%</strong>
											</span>
											<span className="macro-pill prot-pill">
												{t("Proteína", "Protein")}: <strong>{dia.macros.proteinas}%</strong>
											</span>
											<span className="macro-pill fat-pill">
												{t("Grasas", "Fats")}: <strong>{dia.macros.grasas}%</strong>
											</span>
										</div>
										<div className="day-summary-btn-wrap">
											<button className="day-btn-summary" onClick={() => setResumen(true)}>
												<span>{t("Ver tips y recomendaciones", "See tips and guidance")}</span>
												<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
													<polyline points="9 18 15 12 9 6" />
												</svg>
											</button>
										</div>
									</div>
								</section>

								<section className="meals-container" style={{ display: "block" }}>
									<div className="meals-section-header" style={{ marginBottom: "10px" }}>
										<span className="meals-section-title">{t("Comidas Planificadas", "Planned Meals")}</span>
										<span style={{ fontSize: "12px", fontWeight: 700, color: "var(--text-muted)" }}>{t(`${dia.comidas.length} comidas`, `${dia.comidas.length} meals`)}</span>
									</div>
									<div className="meals-list">
										{dia.comidas.map((m, i) => (
											<div key={i} className="meal-card" role="button" tabIndex={0} onClick={() => setComida(m)} onKeyDown={(e) => e.key === "Enter" && setComida(m)}>
												<div className="meal-card-top">
													<span className="meal-badge">
														<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
															<circle cx="12" cy="12" r="10" />
															<polyline points="12 6 12 12 16 14" />
														</svg>
														<span>{m.nombre}</span>
													</span>
													{m.calorias_aprox ? <span className="meal-kcal-chip">{Math.round(m.calorias_aprox)} kcal</span> : null}
												</div>
												<h3 className="meal-title">{m.descripcion.split("\n")[0] || m.nombre}</h3>
												{m.descripcion && <p className="meal-desc">{m.descripcion}</p>}
												<div className="meal-card-footer">
													<span className="meal-view-link">
														<span>{t("Ver detalle", "View details")}</span>
														<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
															<polyline points="9 18 15 12 9 6" />
														</svg>
													</span>
												</div>
											</div>
										))}
									</div>
								</section>
							</section>
						)}
					</div>
				</main>
			</div>

			{/* Detalle de comida */}
			<Hoja abierta={!!comida} onCerrar={() => setComida(null)} titulo={comida?.nombre ?? ""} subtitulo={t("Información nutricional y preparación", "Nutrition info and preparation")}>
				<div className="sheet-body">
					<div className="meal-modal-desktop-grid">
						<div className="meal-modal-left-col">
							<div className="meal-modal-hero-badge">
								<span className="meal-badge">{dia?.dia}</span>
								<span className="meal-kcal-chip">{comida?.calorias_aprox ? `${Math.round(comida.calorias_aprox)} kcal` : t("Calorías según porción", "Calories per portion")}</span>
							</div>
							<div className="meal-modal-card-highlight desktop-only">
								<div className="meal-modal-icon-wrap">
									<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2">
										<path d="M18 8h1a4 4 0 0 1 0 8h-1" />
										<path d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
										<line x1="6" y1="1" x2="6" y2="4" />
										<line x1="10" y1="1" x2="10" y2="4" />
										<line x1="14" y1="1" x2="14" y2="4" />
									</svg>
								</div>
								<div className="meal-modal-highlight-label">{t("Aporte Calórico", "Calorie Intake")}</div>
								<div className="meal-modal-highlight-sub">{t("Alineado con tus requerimientos diarios y balance de macronutrientes", "Aligned with your daily needs and macro balance")}</div>
							</div>
							<div className="meal-modal-tip-box desktop-only">
								<div className="meal-modal-tip-title">
									{INFO(15)}
									<span>{t("Hidratación Recomendada", "Recommended Hydration")}</span>
								</div>
								<p className="meal-modal-tip-text">
									{t(
										"Acompañá con al menos 400-500 ml de agua para facilitar la digestión y absorción óptima de micronutrientes.",
										"Have at least 400-500 ml of water with it to help digestion and nutrient absorption.",
									)}
								</p>
							</div>
						</div>
						<div className="meal-modal-right-col">
							<div className="option-group">
								<span className="option-label desktop-only">{t("Menú e Ingredientes Sugeridos", "Suggested Menu and Ingredients")}</span>
								<div className="meal-modal-desc-box">{comida?.descripcion || t("Sin descripción adicional provista.", "No additional description.")}</div>
							</div>
							<div className="option-group meal-modal-prep-group">
								<span className="option-label">{t("Recomendaciones de Preparación", "Preparation Tips")}</span>
								<p className="mobile-only" style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.45 }}>
									{t(
										"Priorizá alimentos enteros y frescos. Mantené una hidratación adecuada con al menos 500 ml de agua alrededor de esta comida.",
										"Favor whole, fresh foods. Stay hydrated with at least 500 ml of water around this meal.",
									)}
								</p>
								<div className="meal-modal-prep-box desktop-only">
									<div className="meal-prep-item">
										<span className="prep-bullet">✦</span>
										<div>
											<strong>{t("Cocción Saludable:", "Healthy Cooking:")}</strong>
											<span>
												{t(
													"Priorizá métodos a la plancha, vapor o al horno con mínimo aceite agregado para preservar el perfil de ácidos grasos.",
													"Prefer grilling, steaming or baking with minimal added oil to preserve the fatty-acid profile.",
												)}
											</span>
										</div>
									</div>
									<div className="meal-prep-item">
										<span className="prep-bullet">✦</span>
										<div>
											<strong>{t("Pesaje en Crudo:", "Weigh Raw:")}</strong>
											<span>
												{t(
													"Para mayor exactitud en el cumplimiento calórico, pesá las fuentes de carbohidratos secos (arroz, avena) antes de cocinarlos.",
													"For accurate calories, weigh dry carbs (rice, oats) before cooking them.",
												)}
											</span>
										</div>
									</div>
								</div>
							</div>
						</div>
					</div>
				</div>
			</Hoja>

			{/* Resumen del día */}
			<Hoja abierta={resumen} onCerrar={() => setResumen(false)} titulo={`${t("Resumen", "Summary")} · ${dia?.dia ?? ""}`} subtitulo={t("Distribución calórica y de macronutrientes", "Calorie and macronutrient split")}>
				{dia && (
					<div className="sheet-body">
						<div className="bio-strip" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
							<div>
								<div className="bio-strip-item-num">{dia.macros.carbohidratos}%</div>
								<div className="bio-strip-item-lbl">{t("Carbohidratos", "Carbs")}</div>
							</div>
							<div>
								<div className="bio-strip-item-num">{dia.macros.proteinas}%</div>
								<div className="bio-strip-item-lbl">{t("Proteínas", "Protein")}</div>
							</div>
							<div>
								<div className="bio-strip-item-num">{dia.macros.grasas}%</div>
								<div className="bio-strip-item-lbl">{t("Grasas", "Fats")}</div>
							</div>
						</div>
						<div className="summary-modal-desktop-grid">
							<div className="option-group">
								<span className="option-label">{t("Pautas y Recomendaciones", "Guidelines")}</span>
								<ul className="diet-tips-list">
									<Tips
										items={
											dia.recomendaciones.length
												? dia.recomendaciones
												: [t("Asegurar una ingesta hídrica de 2 a 3 litros al día.", "Drink 2 to 3 liters of water a day."), t("Distribuir las proteínas equitativamente en cada comida.", "Spread protein evenly across meals.")]
										}
									/>
								</ul>
							</div>
							<div className="option-group">
								<span className="option-label">{t("Tips del Día", "Today's Tips")}</span>
								<ul className="diet-tips-list">
									<Tips
										items={
											dia.tips.length
												? dia.tips
												: [
														t("Si entrenás temprano, consumí carbohidratos de fácil digestión.", "If you train early, eat easy-to-digest carbs."),
														t("Priorizá descansar al menos 7-8 horas para optimizar el metabolismo.", "Get at least 7-8 hours of sleep to support your metabolism."),
													]
										}
									/>
								</ul>
							</div>
						</div>
					</div>
				)}
			</Hoja>

			<GeneradorDieta abierta={ia} onCerrar={() => setIa(false)} />
		</div>
	);
}

// ── Generar con IA ──
const PASOS: [string, string][] = [
	["Analizando requerimiento calórico y TDEE...", "Analyzing calorie needs and TDEE..."],
	["Optimizando distribución de macronutrientes...", "Optimizing macronutrient split..."],
	["Diseñando estructura de comidas para la semana...", "Designing the week's meals..."],
	["Ajustando alimentos según objetivos...", "Adjusting foods to your goals..."],
];

function GeneradorDieta({ abierta, onCerrar }: { abierta: boolean; onCerrar: () => void }) {
	const t = useT();
	const { user, perfil, setPlanDieta } = useSession();
	const [objetivo, setObjetivo] = useState(() => localStorage.getItem("dieta_objetivo") || "grasa");
	const [intensidad, setIntensidad] = useState(() => localStorage.getItem("dieta_intensidad") || "media");
	const [generando, setGenerando] = useState(false);
	const [paso, setPaso] = useState(-1);

	useEffect(() => {
		if (!generando) return;
		const id = setInterval(() => setPaso((p) => (p + 1) % PASOS.length), 2500);
		return () => clearInterval(id);
	}, [generando]);

	const altura = perfil?.altura || 175, peso = perfil?.peso || 70, pesoObj = perfil?.pesoObj || 70, edad = perfil?.edad || 25;

	const generar = async () => {
		if (generando) return;
		setGenerando(true);
		setPaso(-1);
		try {
			let plan: Record<string, unknown> | null = null;
			try {
				const ctrl = new AbortController();
				const id = setTimeout(() => ctrl.abort(), 3500);
				const r = await edge<Record<string, unknown>>(
					"/gen_plan_alimenta",
					{ idioma: t("es", "en"), objetivo, intensidad, Altura: String(altura), Peso_actual: String(peso), Peso_objetivo: String(pesoObj), Edad: String(edad) },
					{ signal: ctrl.signal },
				);
				clearTimeout(id);
				if (r && (r.plan_alimentacion || r.configuracion_semanal)) plan = r;
			} catch (e) {
				console.warn("Servicio IA no disponible, se genera el plan nutricional localmente:", e);
			}
			plan ??= generarDietaLocal({ objetivo, intensidad, altura, peso, pesoObj, edad });
			const texto = JSON.stringify(plan);
			setPlanDieta(plan);
			localStorage.setItem("dieta_objetivo", objetivo);
			localStorage.setItem("dieta_intensidad", intensidad);

			const userId = user?.id;
			if (userId) {
				edge("/generar_plan_alimentacion", { id_usuario: userId, idioma: t("es", "en"), plan_alimenta: texto }).catch((e) => console.warn("Aviso /generar_plan_alimentacion:", e));
				edge("/actualizar_cambios_plan_alimentacion", { id_usuario: userId, plan_alimenta: texto }).catch((e) => console.warn("Aviso /actualizar_cambios_plan_alimentacion:", e));
				try {
					const { data } = await supabase.from(TABLA_PLANES).select("id").eq("ID_user", userId).limit(1);
					if (data?.length) await supabase.from(TABLA_PLANES).update({ Plan_alimenta: texto }).eq("ID_user", userId);
					else await supabase.from(TABLA_PLANES).insert({ ID_user: userId, Plan_entreno: "Ninguno", Plan_alimenta: texto });
				} catch (e) {
					console.warn("Aviso al guardar Plan_alimenta en Supabase:", e);
				}
			}
			setGenerando(false);
			onCerrar();
			dialogs.toast(t("¡Plan nutricional generado y sincronizado!", "Nutrition plan created and synced!"));
		} catch (err) {
			setGenerando(false);
			await dialogs.alert({ iconType: "danger", title: t("Error al generar", "Generation failed"), desc: (err as Error).message || t("No se pudo generar el plan. Por favor, revisá tu conexión.", "The plan could not be generated. Please check your connection.") });
		}
	};

	const opcion = (grupo: "objetivo" | "intensidad", valor: string, titulo: string, sub: string) => {
		const actual = grupo === "objetivo" ? objetivo : intensidad;
		return (
			<div key={valor} className={`option-select-card${actual === valor ? " is-selected" : ""}`} role="button" tabIndex={0} onClick={() => (grupo === "objetivo" ? setObjetivo(valor) : setIntensidad(valor))}>
				<div>
					<div className="option-select-title">{titulo}</div>
					<div className="option-select-sub">{sub}</div>
				</div>
				<div className="option-check-circle">✓</div>
			</div>
		);
	};

	return (
		<Hoja
			abierta={abierta}
			onCerrar={onCerrar}
			bloqueada={generando}
			titulo={t("Generar con IA", "Generate with AI")}
			subtitulo={t("Plan nutricional inteligente adaptado a tus metas", "Smart nutrition plan tailored to your goals")}
			accion={
				<button type="button" className="ios-drum-btn-pill-save" onClick={generar} style={generando ? { opacity: 0.3, pointerEvents: "none" } : undefined}>
					<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" style={{ marginRight: "4px", verticalAlign: "middle" }}>
						<path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" />
					</svg>
					<span>{t("Generar", "Generate")}</span>
				</button>
			}
		>
			{!generando ? (
				<div className="sheet-body" style={{ display: "flex" }}>
					<div className="bio-strip">
						<div>
							<div className="bio-strip-item-num">{edad}</div>
							<div className="bio-strip-item-lbl">{t("Edad", "Age")}</div>
						</div>
						<div>
							<div className="bio-strip-item-num">{altura}cm</div>
							<div className="bio-strip-item-lbl">{t("Altura", "Height")}</div>
						</div>
						<div>
							<div className="bio-strip-item-num">{peso}kg</div>
							<div className="bio-strip-item-lbl">{t("Peso", "Weight")}</div>
						</div>
						<div>
							<div className="bio-strip-item-num">{pesoObj}kg</div>
							<div className="bio-strip-item-lbl">{t("Meta", "Goal")}</div>
						</div>
					</div>
					<div className="ai-modal-desktop-grid">
						<div className="option-group">
							<span className="option-label">{t("1. Objetivo Principal", "1. Main Goal")}</span>
							<div className="option-cards-grid">
								{opcion("objetivo", "grasa", t("Perder Grasa", "Lose Fat"), t("Déficit calórico estratégico con alta proteína", "Strategic calorie deficit with high protein"))}
								{opcion("objetivo", "musculo", t("Ganar Masa Muscular", "Build Muscle"), t("Superávit limpio enfocado en hipertrofia y rendimiento", "Clean surplus focused on hypertrophy and performance"))}
								{opcion("objetivo", "mantener", t("Mantener Peso", "Maintain Weight"), t("Aporte normocalórico balanceado y salud óptima", "Balanced maintenance calories for optimal health"))}
							</div>
						</div>
						<div className="option-group">
							<span className="option-label">{t("2. Frecuencia de Comidas", "2. Meal Frequency")}</span>
							<div className="option-cards-grid">
								{opcion("intensidad", "baja", t("Intensidad Baja (3 comidas)", "Low (3 meals)"), t("Desayuno, Almuerzo y Cena", "Breakfast, Lunch and Dinner"))}
								{opcion("intensidad", "media", t("Intensidad Media (4 comidas)", "Medium (4 meals)"), t("Desayuno, Almuerzo, Merienda y Cena (Recomendado)", "Breakfast, Lunch, Snack and Dinner (Recommended)"))}
								{opcion("intensidad", "alta", t("Intensidad Alta (5 comidas)", "High (5 meals)"), t("Distribución fraccionada con colación / snack", "Split into smaller meals with a snack"))}
							</div>
						</div>
					</div>
					<button className="btn-primary-action" style={{ width: "100%", marginTop: "8px" }} onClick={generar}>
						<span>{t("Crear Plan con Inteligencia Artificial", "Create Plan with AI")}</span>
						{DESTELLO}
					</button>
				</div>
			) : (
				<div className="ai-loading-wrap" style={{ display: "flex" }}>
					<div className="ai-pulse-ring" />
					<h4 className="ai-loading-title">{t("Diseñando tu plan nutricional...", "Designing your nutrition plan...")}</h4>
					<p className="ai-loading-sub">
						{paso < 0 ? t("Calculando requerimiento calórico y macronutrientes adaptados a tu cuerpo.", "Calculating calorie and macro needs for your body.") : t(...PASOS[paso])}
					</p>
				</div>
			)}
		</Hoja>
	);
}
