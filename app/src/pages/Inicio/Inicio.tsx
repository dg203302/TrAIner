import { useEffect, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "../../i18n";
import { buscarEjercicio, indiceCatalogo, type EjercicioCatalogo } from "../../lib/catalogo";
import { DIAS_EN, DIAS_ES, DIAS_NORM, MESES_EN, MESES_ES, esDescanso, extractDaysFromPlan, extractDietFromPlan, isoLocal, type EjercicioPlan } from "../../lib/planes";
import { descartarAvisoPwa, esIOS, instalarPwa, mostrarAvisoPwa, onPwaCambio } from "../../lib/pwa";
import { imcInfo } from "../../lib/salud";
import { useSession } from "../../store/session";
import { AppHeader } from "../../shell/Shell";
import { dialogs } from "../../ui/Dialogs";
import "./inicio.css";
import { Anuncio } from "../../ui/Anuncio";

// Portado de dashboard.html: resumen del día (entreno, peso, dieta), carrusel de ejercicios con GIF,
// calendario de puntos de los últimos 3 meses y métricas del mes.

const ICONO_SLIDERS = (
	<svg className="card-top-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
		<line x1="4" y1="21" x2="4" y2="14" />
		<line x1="4" y1="10" x2="4" y2="3" />
		<line x1="12" y1="21" x2="12" y2="12" />
		<line x1="12" y1="8" x2="12" y2="3" />
		<line x1="20" y1="21" x2="20" y2="16" />
		<line x1="20" y1="12" x2="20" y2="3" />
		<line x1="1" y1="14" x2="7" y2="14" />
		<line x1="9" y1="8" x2="15" y2="8" />
		<line x1="17" y1="16" x2="23" y2="16" />
	</svg>
);

function Anillo({ offset, letra, chico }: { offset: number; letra: string; chico?: boolean }) {
	return (
		<div className="workout-indicator-wrap" style={chico ? { width: "46px", height: "46px", marginBottom: 0 } : undefined}>
			<svg className="workout-indicator-svg" viewBox="0 0 58 58">
				<circle className="workout-indicator-bg" cx="29" cy="29" r="25" />
				<circle className="workout-indicator-progress" cx="29" cy="29" r="25" style={{ strokeDashoffset: offset }} />
			</svg>
			<span className="workout-indicator-num" style={chico ? { fontSize: "16px" } : undefined}>
				{letra}
			</span>
		</div>
	);
}

/** Div clickeable accesible (las tarjetas del dashboard llevan a otras pantallas). */
function Tarjeta({ ir, className, children, id }: { ir: () => void; className: string; children: ReactNode; id?: string }) {
	const onKey = (e: KeyboardEvent) => {
		if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			ir();
		}
	};
	return (
		<div className={className} id={id} role="button" tabIndex={0} onClick={ir} onKeyDown={onKey}>
			{children}
		</div>
	);
}

export default function Inicio() {
	const t = useT();
	const navigate = useNavigate();
	const { perfil, planEntreno, planDieta, dias } = useSession();
	const en = t("es", "en") === "en";
	const hoy = new Date();
	const hoyIdx = hoy.getDay();
	const nombreDia = (en ? DIAS_EN : DIAS_ES)[hoyIdx];
	const inicial = (en ? ["S", "M", "T", "W", "T", "F", "S"] : ["D", "L", "M", "X", "J", "V", "S"])[hoyIdx];

	// ── Entreno de hoy / próximo ──
	const entreno = useMemo(() => {
		const sinPlan = { titulo: t("Descanso", "Rest"), sub: `${nombreDia} · ${t("Sin entrenamiento", "No workout")}`, offset: 160, ejercicios: [] as EjercicioPlan[], proximos: false };
		const days = extractDaysFromPlan(planEntreno);
		if (!planEntreno || days.length === 0)
			return planEntreno ? { ...sinPlan, sub: `${nombreDia} · ${t("Recuperación activa", "Active recovery")}` } : sinPlan;
		let hoyCfg = days.find((d) => d.diaNorm === DIAS_NORM[hoyIdx]);
		if (!hoyCfg && days.length === 1 && days[0].diaNorm === "todos") hoyCfg = days[0];
		const conEj = (d: (typeof days)[number]) => d.ejercicios.length > 0 && !esDescanso(d.enfoque);
		let prox = null;
		for (let o = 1; o <= 7 && !prox; o++) prox = days.find((d) => d.diaNorm === DIAS_NORM[(hoyIdx + o) % 7] && conEj(d)) ?? null;
		prox ??= days.find(conEj) ?? null;
		if (hoyCfg && conEj(hoyCfg))
			return {
				titulo: hoyCfg.enfoque || t("Entrenamiento de hoy", "Today's workout"),
				sub: `${nombreDia} · ${hoyCfg.ejercicios.length} ${t("ejercicios", "exercises")}`,
				offset: 40,
				ejercicios: hoyCfg.ejercicios,
				proximos: false,
			};
		return { ...sinPlan, sub: `${nombreDia} · ${t("Recuperación activa", "Active recovery")}`, ejercicios: prox?.ejercicios ?? [], proximos: true };
	}, [planEntreno, hoyIdx, nombreDia, t]);

	// ── Carrusel con GIFs del catálogo ──
	const [catalogo, setCatalogo] = useState<Map<string, EjercicioCatalogo> | null>(null);
	const [slide, setSlide] = useState(0);
	const [pausa, setPausa] = useState(false);
	const n = entreno.ejercicios.length;
	useEffect(() => {
		indiceCatalogo().then(setCatalogo);
	}, []);
	useEffect(() => setSlide(0), [entreno]);
	useEffect(() => {
		if (n < 2 || pausa) return;
		const id = setInterval(() => setSlide((s) => (s + 1) % n), 4200);
		return () => clearInterval(id);
	}, [n, pausa]);
	const ex = entreno.ejercicios[slide];
	const exCat = catalogo && ex ? buscarEjercicio(catalogo, ex.nombre) : undefined;

	// ── Dieta de hoy ──
	const dieta = useMemo(() => {
		if (!planDieta) return { titulo: t("Sin plan nutricional", "No nutrition plan"), desc: t("Generá tu plan de comidas en Alimentación", "Create your meal plan in Nutrition"), kcal: "--" };
		const ds = extractDietFromPlan(planDieta);
		if (!ds?.length) return { titulo: t("Plan Nutricional", "Nutrition Plan"), desc: t("Distribución de macronutrientes diaria", "Daily macronutrient split"), kcal: "2.400" };
		const d = ds.find((x) => x.diaNorm === DIAS_NORM[hoyIdx]) ?? ds[hoyIdx % ds.length] ?? ds[0];
		const m = d.macros;
		return {
			titulo: d.dia || t("Hoy", "Today"),
			desc: m.carbohidratos && m.proteinas ? `${m.carbohidratos}%C · ${m.proteinas}%P · ${m.grasas || 25}%G` : `${d.comidas.length || 4} ${t("comidas planificadas", "planned meals")}`,
			kcal: d.calorias_objetivo ? Math.round(d.calorias_objetivo).toLocaleString() : "2.400",
		};
	}, [planDieta, hoyIdx, t]);

	// ── Calendario de puntos y métricas del mes ──
	const { meses, sesiones, tiempo, calorias, racha } = useMemo(() => {
		const fechas = new Set<string>();
		const prefijo = isoLocal(hoy).slice(0, 7);
		let sesiones = 0, minutos = 0, calorias = 0;
		for (const r of dias) {
			const d = String(r?.start ?? r?.fecha ?? "").trim();
			if (d) fechas.add(d.slice(0, 10));
			if (d.startsWith(prefijo)) {
				const p = (r?.extendedProps ?? {}) as Record<string, unknown>;
				const min = Number(p.tiempo_total_min ?? p.duracion_minutos ?? r?.tiempo_total_min ?? r?.duracion_minutos ?? 45);
				const cal = Number(p.calories_burnt ?? p.calorias ?? r?.calorias_quemadas ?? r?.calorias ?? 300);
				sesiones++;
				minutos += Number.isFinite(min) ? min : 45;
				calorias += Number.isFinite(cal) ? cal : 300;
			}
		}
		const nombresMes = en ? ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] : ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
		const meses = [2, 1, 0].map((atras) => {
			const m = new Date(hoy.getFullYear(), hoy.getMonth() - atras, 1);
			const total = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
			return {
				nombre: nombresMes[m.getMonth()],
				dias: Array.from({ length: total }, (_, i) => {
					const iso = isoLocal(new Date(m.getFullYear(), m.getMonth(), i + 1));
					return { iso, hecho: fechas.has(iso), hoy: atras === 0 && i + 1 === hoy.getDate() };
				}),
			};
		});
		let racha = 0;
		for (let i = 0; i < 30; i++) {
			const c = new Date();
			c.setDate(c.getDate() - i);
			if (fechas.has(isoLocal(c))) racha++;
			else if (i > 0) break;
		}
		const mins = Math.round(minutos);
		const h = Math.floor(mins / 60), mm = mins % 60;
		const tiempo = h === 0 ? `${mm}m` : mm === 0 ? `${h}h` : `${h}h ${mm}m`;
		return { meses, sesiones, tiempo, calorias, racha };
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [dias, en]);

	// ── Peso ──
	const imc = perfil ? imcInfo(perfil.peso, perfil.altura, t) : null;
	const subPeso = imc ? `BMI: ${imc.valor.toFixed(1)} · ${imc.categoria}` : perfil?.pesoObj ? `${t("Meta", "Goal")}: ${Math.round(perfil.pesoObj)} kg` : "BMI: --";

	// ── Aviso para instalar la app ──
	const [pwaVisible, setPwaVisible] = useState(false);
	const [pwaIos, setPwaIos] = useState(false);
	useEffect(() => {
		const evaluar = () => setPwaVisible(mostrarAvisoPwa());
		const id = setTimeout(evaluar, 1600);
		const off = onPwaCambio(evaluar);
		return () => {
			clearTimeout(id);
			off();
		};
	}, []);
	const cerrarPwa = () => {
		descartarAvisoPwa();
		setPwaVisible(false);
	};
	const instalar = async () => {
		if (await instalarPwa()) return cerrarPwa();
		if (esIOS()) return setPwaIos(true);
		await dialogs.alert({
			title: t("Instalar TrAIner", "Install TrAIner"),
			desc: t(
				"Para instalar: toca el menú de tres puntos (⋮) de tu navegador y selecciona 'Instalar aplicación' o 'Agregar a la pantalla principal'.",
				"To install: tap your browser's three-dot menu (⋮) and choose 'Install app' or 'Add to Home screen'.",
			),
		});
		cerrarPwa();
	};

	const irEntreno = () => navigate("/entreno");
	const irCalendario = () => navigate("/calendario");

	return (
		<div className="pg-inicio">
			<div className="app-container">
				<AppHeader titulo={t("Inicio", "Home")} />

				<div className={`pwa-hint${pwaVisible ? " is-visible" : ""}`} aria-hidden={!pwaVisible}>
					<button type="button" className="pwa-hint-link" onClick={instalar}>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
							<path d="M12 3v12" />
							<path d="m7 10 5 5 5-5" />
							<path d="M5 21h14" />
						</svg>
						<span>{t("Instalá TrAIner en tu celular", "Install TrAIner on your phone")}</span>
					</button>
					<button type="button" className="pwa-hint-close" aria-label={t("Ocultar aviso", "Hide notice")} onClick={cerrarPwa}>
						×
					</button>
					<span className="pwa-hint-ios" style={{ display: pwaIos ? "flex" : "none" }}>
						{t("En Safari, tocá Compartir y luego «Agregar a inicio».", "In Safari, tap Share and then 'Add to Home Screen'.")}
					</span>
				</div>

				<div className="desktop-bento-grid">
					<div className="desktop-col-main">
						<section className="hero-grid">
							<Tarjeta className="card card-workout-summary" id="card-workout-today" ir={irEntreno}>
								{ICONO_SLIDERS}
								<Anillo offset={entreno.offset} letra={inicial} />
								<div>
									<h2 className="workout-title">{entreno.titulo}</h2>
									<p className="workout-subtitle">{entreno.sub}</p>
								</div>
							</Tarjeta>
							<Tarjeta className="card card-weight" id="card-weight" ir={() => navigate("/perfil")}>
								{ICONO_SLIDERS}
								<div className="weight-value-wrap">
									<span className="weight-number">{perfil?.peso ? Math.round(perfil.peso) : 70}</span>
									<span className="weight-unit">kg</span>
								</div>
								<div>
									<h2 className="weight-label">{t("Peso corporal", "Body weight")}</h2>
									<p className="weight-sub">{subPeso}</p>
								</div>
							</Tarjeta>
						</section>

						{n > 0 && (
							<section
								className="slideshow-card"
								id="today-slideshow-card"
								role="button"
								tabIndex={0}
								style={{ display: "flex" }}
								onClick={irEntreno}
								onMouseEnter={() => setPausa(true)}
								onMouseLeave={() => setPausa(false)}
							>
								<div className="slideshow-header">
									<span className="slideshow-header-title">{entreno.proximos ? t("Próximos ejercicios", "Upcoming Exercises") : t("Ejercicios de hoy", "Today's Exercises")}</span>
									<span className="slideshow-counter">
										{slide + 1} / {n}
									</span>
								</div>
								<div className="slideshow-body">
									<div className="slideshow-media">
										{exCat?.gifUrl ? (
											<img src={exCat.gifUrl} alt={t("Demostración ejercicio", "Exercise demo")} />
										) : (
											<div style={{ color: "#666", fontSize: "11px" }}>{String(ex?.nombre || "TrAIner").slice(0, 15)}</div>
										)}
									</div>
									<div className="slideshow-info">
										<div className="slideshow-ex-name" translate="no">
											{ex?.nombre || t("Ejercicio", "Exercise")}
										</div>
										<div className="slideshow-ex-meta">
											<span className="slideshow-badge">{ex?.series || 3} {t("series", "sets")}</span>
											<span className="slideshow-badge">{ex?.repeticiones || "8-12"} reps</span>
											<span className="slideshow-badge">{ex?.descanso_segundos || 60}s {t("desc", "rest")}</span>
										</div>
									</div>
								</div>
								<div className="slideshow-nav-controls">
									<div className="slideshow-dots-bar">
										{entreno.ejercicios.map((_, i) => (
											<div key={i} className={`slideshow-dot${i === slide ? " is-active" : ""}`} />
										))}
									</div>
									<div className="slideshow-arrows">
										<button
											className="slideshow-arrow-btn"
											aria-label={t("Anterior", "Previous")}
											onClick={(e) => {
												e.stopPropagation();
												setSlide((s) => (s - 1 + n) % n);
											}}
										>
											<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="15 18 9 12 15 6" /></svg>
										</button>
										<button
											className="slideshow-arrow-btn"
											aria-label={t("Siguiente", "Next")}
											onClick={(e) => {
												e.stopPropagation();
												setSlide((s) => (s + 1) % n);
											}}
										>
											<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="9 18 15 12 9 6" /></svg>
										</button>
									</div>
								</div>
							</section>
						)}

						<Tarjeta className="card-metric-row" ir={irCalendario}>
							<div className="metric-left">
								<div className="metric-label">{t("Entrenos del mes", "Monthly sessions")}</div>
								<div className="metric-sub">{`${(en ? MESES_EN : MESES_ES)[hoy.getMonth()]} ${hoy.getFullYear()}`}</div>
							</div>
							<div className="metric-right">
								<span className="metric-big-num">{sesiones}</span>
								<span className="metric-unit">{t("ses", "sess.")}</span>
							</div>
							{ICONO_SLIDERS}
						</Tarjeta>

						<section className="metrics-triplet">
							<Tarjeta className="metric-mini-card" ir={irCalendario}>
								<span className="mini-metric-title">{t("Tiempo", "Time")}</span>
								<span className="mini-metric-num">{tiempo}</span>
								<span className="mini-metric-sub">{t("este mes", "This month")}</span>
							</Tarjeta>
							<Tarjeta className="metric-mini-card" ir={irCalendario}>
								<span className="mini-metric-title">{t("Calorías", "Calories")}</span>
								<span className="mini-metric-num">{calorias.toLocaleString()}</span>
								<span className="mini-metric-sub">{t("kcal totales", "total kcal")}</span>
							</Tarjeta>
							<Tarjeta className="metric-mini-card" ir={irCalendario}>
								<span className="mini-metric-title">{t("Racha", "Streak")}</span>
								<span className="mini-metric-num">{racha}d</span>
								<span className="mini-metric-sub">{t("consecutivos", "in a row")}</span>
							</Tarjeta>
						</section>
					</div>

					<div className="desktop-col-side">
						<Tarjeta className="card-diet" id="card-diet" ir={() => navigate("/alimentacion")}>
							<div className="diet-info">
								<span className="diet-tag">{t("Plan Nutricional de hoy", "Nutrition for today")}</span>
								<h3 className="diet-title">{dieta.titulo}</h3>
								<p className="diet-desc">{dieta.desc}</p>
							</div>
							<div className="diet-kcal-badge">
								<div className="diet-kcal-val">{dieta.kcal}</div>
								<div className="diet-kcal-lbl">kcal</div>
							</div>
						</Tarjeta>

						<Tarjeta className="card-calendar-dots" ir={irCalendario}>
							<div className="months-dot-grid">
								{meses.map((m) => (
									<div key={m.nombre} className="month-column">
										<div className="month-title">{m.nombre}</div>
										<div className="dots-grid">
											{m.dias.map((d) => (
												<div key={d.iso} className={`dot-day${d.hecho ? " trained" : ""}${d.hoy ? " today" : ""}`} title={d.iso} />
											))}
										</div>
									</div>
								))}
							</div>
							<div
								className="card-cal-subitem"
								id="cal-subitem-next"
								onClick={(e) => {
									e.stopPropagation();
									irEntreno();
								}}
							>
								<Anillo offset={entreno.offset} letra={inicial} chico />
								<div className="cal-subitem-info">
									<div className="cal-subitem-title">{entreno.titulo}</div>
									<div className="cal-subitem-sub">{entreno.sub}</div>
								</div>
								<svg style={{ width: "18px", height: "18px", color: "var(--text-muted)", opacity: 0.6 }} viewBox="0 0 24 24" fill="none" stroke="currentColor">
									<line x1="4" y1="21" x2="4" y2="14" />
									<line x1="4" y1="10" x2="4" y2="3" />
									<line x1="12" y1="21" x2="12" y2="12" />
									<line x1="12" y1="8" x2="12" y2="3" />
									<line x1="20" y1="21" x2="20" y2="16" />
									<line x1="20" y1="12" x2="20" y2="3" />
									<line x1="1" y1="14" x2="7" y2="14" />
									<line x1="9" y1="8" x2="15" y2="8" />
									<line x1="17" y1="16" x2="23" y2="16" />
								</svg>
							</div>
						</Tarjeta>
						<Anuncio />
					</div>
				</div>
			</div>
		</div>
	);
}
