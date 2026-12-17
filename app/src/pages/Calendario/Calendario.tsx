import { useEffect, useMemo, useRef, useState } from "react";
import { useLang, useT } from "../../i18n";
import { MESES_EN, MESES_ES } from "../../lib/planes";
import { edge, supabase, TABLA_PLANES } from "../../lib/supabase";
import { useSession } from "../../store/session";
import { AppHeader } from "../../shell/Shell";
import { dialogs } from "../../ui/Dialogs";
import { FlechaCerrar } from "../Entreno/Hoja";
import { aEvento, calcularStats, dibujarBarras, dibujarDona, formatDuracionMin, hoyIso, isoDe, registroId, type Evento } from "./registros";
import "./calendario.css";
import { Anuncio } from "../../ui/Anuncio";

// Portado de calendario_renov.html: calendario mensual de entrenos, estadísticas y detalle del día.

const ICONO_RACHA = "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z";
const ICONO_RAYO = "13 2 3 14 12 14 11 22 21 10 12 10 13 2";

export default function Calendario() {
	const t = useT();
	const lang = useLang((s) => s.lang);
	const { user, dias, setDias } = useSession();

	const [vista, setVista] = useState(() => {
		const d = new Date();
		return new Date(d.getFullYear(), d.getMonth(), 1);
	});
	const [tab, setTab] = useState<"calendar" | "stats">("calendar");
	const [diaAbierto, setDiaAbierto] = useState<string | null>(null);

	const eventos = useMemo(() => dias.map(aEvento).filter((e) => !!e.start), [dias]);
	const porFecha = useMemo(() => {
		const m = new Map<string, Evento[]>();
		eventos.forEach((e) => m.set(e.start, [...(m.get(e.start) || []), e]));
		return m;
	}, [eventos]);
	const stats = useMemo(() => calcularStats(eventos, vista), [eventos, vista]);

	// Gráficos: se dibujan al mostrar la pestaña y cuando cambia el tamaño.
	const barRef = useRef<HTMLCanvasElement>(null);
	const donaRef = useRef<HTMLCanvasElement>(null);
	useEffect(() => {
		if (tab !== "stats") return;
		const dibujar = () => {
			dibujarBarras(barRef.current, stats);
			dibujarDona(donaRef.current, stats, t);
		};
		const raf = requestAnimationFrame(dibujar);
		const ro = new ResizeObserver(() => requestAnimationFrame(dibujar));
		[barRef.current?.parentElement, donaRef.current?.parentElement].forEach((el) => el && ro.observe(el));
		return () => {
			cancelAnimationFrame(raf);
			ro.disconnect();
		};
	}, [tab, stats, t]);

	const mover = (delta: number) => setVista((v) => new Date(v.getFullYear(), v.getMonth() + delta, 1));
	const irHoy = () => {
		const d = new Date();
		setVista(new Date(d.getFullYear(), d.getMonth(), 1));
	};

	const y = vista.getFullYear(), m = vista.getMonth();
	const primero = new Date(y, m, 1).getDay();
	const vacias = primero === 0 ? 6 : primero - 1; // la semana arranca el lunes
	const hoy = hoyIso();

	const eliminar = async (id: string) => {
		const ok = await dialogs.confirm({
			title: t("¿Eliminar este registro?", "Delete this entry?"),
			desc: t("Esta sesión se eliminará de tu historial y se recalcularán tus estadísticas.", "This session will be removed from your history and your stats recalculated."),
			iconType: "danger",
			confirmText: t("Sí, eliminar", "Yes, delete"),
			isDanger: true,
		});
		if (!ok) return;
		const next = dias.filter((r, i) => registroId(r, i) !== id);
		setDias(next);
		if (user?.id) {
			edge("/guardar_registro_entreno", { id_usuario: user.id, registro_entreno: next }).catch((e) => console.warn("Fallo guardando en /guardar_registro_entreno:", e));
			try {
				await supabase.from(TABLA_PLANES).upsert({ ID_user: user.id, Dias_entrenados: next }, { onConflict: "ID_user" });
			} catch (e) {
				console.warn("Fallo actualizando Planes en Supabase:", e);
			}
		}
		dialogs.toast(t("Registro eliminado correctamente", "Entry deleted"));
	};

	const fechaLarga = (iso: string) => {
		const [yy, mm, dd] = iso.split("-").map(Number);
		return new Intl.DateTimeFormat(lang, { weekday: "long", year: "numeric", month: "long", day: "numeric" }).format(new Date(yy, mm - 1, dd));
	};

	const nDias = (n: number) => `${n} ${n === 1 ? t("día", "day") : t("días", "days")}`;
	const delDia = diaAbierto ? porFecha.get(diaAbierto) || [] : [];

	const quick = [
		{ val: nDias(stats.daysTrained), lbl: t("Entrenados este mes", "Trained this month"), cls: "", icono: <><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></> },
		{ val: nDias(stats.streakCurrent), lbl: t("Racha actual", "Current streak"), cls: " is-streak", icono: <path d={ICONO_RACHA} /> },
		{ val: `${stats.totalCalories.toLocaleString()} kcal`, lbl: t("Calorías quemadas", "Calories burned"), cls: " is-cal", icono: <polygon points={ICONO_RAYO} /> },
		{
			val: formatDuracionMin(stats.totalMinutes),
			lbl: t("Tiempo acumulado", "Total time"),
			cls: " is-time",
			icono: <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />,
		},
	];

	const varPct = stats.variationPct === null ? "N/A" : `${stats.variationPct}%`;
	const signo = (n: number) => (n > 0 ? `+${n}` : `${n}`);

	return (
		<div className="pg-calendario">
			<div className="app-container">
				<AppHeader titulo={t("Calendario", "Calendar")} />
				<main className="page-content">
					<div className="segmented-control" role="tablist">
						<button className={`segmented-tab-btn${tab === "calendar" ? " is-active" : ""}`} role="tab" aria-selected={tab === "calendar"} onClick={() => setTab("calendar")}>
							<svg viewBox="0 0 24 24">
								<rect x="3" y="4" width="18" height="18" rx="3" ry="3" />
								<line x1="16" y1="2" x2="16" y2="6" />
								<line x1="8" y1="2" x2="8" y2="6" />
								<line x1="3" y1="10" x2="21" y2="10" />
							</svg>
							<span>{t("Calendario", "Calendar")}</span>
						</button>
						<button className={`segmented-tab-btn${tab === "stats" ? " is-active" : ""}`} role="tab" aria-selected={tab === "stats"} onClick={() => setTab("stats")}>
							<svg viewBox="0 0 24 24">
								<path d="M18 20V10" />
								<path d="M12 20V4" />
								<path d="M6 20v-6" />
							</svg>
							<span>{t("Estadísticas", "Statistics")}</span>
						</button>
					</div>

					{/* Vista calendario */}
					<section className={`tab-view${tab === "calendar" ? "" : " is-hidden"}`}>
						<div className="calendar-desktop-workspace">
							<div className="calendar-col-left">
								<div className="cal-card">
									<div className="cal-header">
										<div className="cal-month-title-wrap">
											<span className="cal-month-title">{(lang === "en" ? MESES_EN : MESES_ES)[m]}</span>
											<span className="cal-month-year">{y}</span>
										</div>
										<div className="cal-nav-actions">
											<button className="cal-today-pill" title={t("Ir al mes actual", "Go to current month")} onClick={irHoy}>
												{t("Hoy", "Today")}
											</button>
											<button className="cal-nav-btn" aria-label={t("Mes anterior", "Previous month")} onClick={() => mover(-1)}>
												<svg viewBox="0 0 24 24"><path d="m15 18-6-6 6-6" /></svg>
											</button>
											<button className="cal-nav-btn" aria-label={t("Mes siguiente", "Next month")} onClick={() => mover(1)}>
												<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6" /></svg>
											</button>
										</div>
									</div>
									<div className="cal-weekdays-row">
										{(lang === "en" ? ["M", "T", "W", "T", "F", "S", "S"] : ["L", "M", "X", "J", "V", "S", "D"]).map((d, i) => (
											<span key={i} className="cal-weekday-label">{d}</span>
										))}
									</div>
									<div className="cal-grid">
										{Array.from({ length: vacias }, (_, i) => (
											<div key={`v${i}`} className="cal-day-cell is-empty" />
										))}
										{Array.from({ length: stats.daysInMonth }, (_, i) => {
											const iso = isoDe(y, m, i + 1);
											const evs = porFecha.get(iso) || [];
											return (
												<div key={iso} className={`cal-day-cell${iso === hoy ? " is-today" : ""}${evs.length ? " has-workout" : ""}`} onClick={() => setDiaAbierto(iso)}>
													<span className="cal-day-num">{i + 1}</span>
													{evs.length > 0 && (
														<div className="cal-workout-dot-strip">
															{evs.map((e, j) => (
																<div key={e.id} className={`cal-workout-dot${j > 0 ? " is-secondary" : ""}`} />
															))}
														</div>
													)}
												</div>
											);
										})}
									</div>
								</div>
							</div>
							<div className="calendar-col-right">
								<div className="cal-month-quick-stats">
									{quick.map((q) => (
										<div key={q.lbl} className="cal-quick-stat-card">
											<div className={`cal-quick-stat-icon${q.cls}`}>
												<svg viewBox="0 0 24 24">{q.icono}</svg>
											</div>
											<div className="cal-quick-stat-info">
												<span className="cal-quick-stat-val">{q.val}</span>
												<span className="cal-quick-stat-lbl">{q.lbl}</span>
											</div>
										</div>
									))}
								</div>
								<div className="cal-activity-card desktop-only">
									<div className="cal-activity-header">
										<div>
											<span className="cal-activity-tag">{t("REGISTRO DE CONSISTENCIA", "CONSISTENCY LOG")}</span>
											<h3 className="cal-activity-title">{t("Seguimiento de Entrenamientos", "Workout Tracking")}</h3>
										</div>
										<span className="cal-activity-badge">● {t("Sincronizado", "Synced")}</span>
									</div>
									<p className="cal-activity-desc">
										{t(
											"Seleccioná cualquier día del calendario para revisar en detalle el tiempo, las calorías y la hora de cada sesión.",
											"Pick any day on the calendar to see the time, calories and hour of each session.",
										)}
									</p>
									<div className="cal-activity-legend">
										<div className="cal-legend-item">
											<span className="cal-legend-dot has-workout" />
											<span>{t("Sesión completada", "Completed session")}</span>
										</div>
										<div className="cal-legend-item">
											<span className="cal-legend-dot is-today" />
											<span>{t("Día de hoy", "Today")}</span>
										</div>
										<div className="cal-legend-item">
											<span className="cal-legend-dot is-rest" />
											<span>{t("Día de descanso", "Rest day")}</span>
										</div>
									</div>
								</div>
							</div>
						</div>
					</section>

					{/* Vista estadísticas */}
					<section className={`tab-view${tab === "stats" ? "" : " is-hidden"}`}>
						<div className="stats-kpi-grid">
							<div className="stats-kpi-card stats-kpi-card--cal">
								<div className="stats-kpi-top">
									<span className="stats-kpi-title">{t("Calorías Totales", "Total Calories")}</span>
									<div className="stats-kpi-badge is-cal">
										<svg viewBox="0 0 24 24"><polygon points={ICONO_RAYO} /></svg>
									</div>
								</div>
								<span className="stats-kpi-val">{stats.totalCalories.toLocaleString()} kcal</span>
								<span className="stats-kpi-sub">{t(`Promedio: ${stats.avgDailyCalories} kcal/día`, `Average: ${stats.avgDailyCalories} kcal/day`)}</span>
							</div>
							<div className="stats-kpi-card stats-kpi-card--time">
								<div className="stats-kpi-top">
									<span className="stats-kpi-title">{t("Minutos Activos", "Active Minutes")}</span>
									<div className="stats-kpi-badge is-time">
										<svg viewBox="0 0 24 24">
											<circle cx="12" cy="12" r="10" />
											<polyline points="12 6 12 12 16 14" />
										</svg>
									</div>
								</div>
								<span className="stats-kpi-val">{formatDuracionMin(stats.totalMinutes)}</span>
								<span className="stats-kpi-sub">{t(`Promedio: ${formatDuracionMin(stats.avgDailyMinutes)}/día`, `Average: ${formatDuracionMin(stats.avgDailyMinutes)}/day`)}</span>
							</div>
							<div className="stats-kpi-card stats-kpi-card--days">
								<div className="stats-kpi-top">
									<span className="stats-kpi-title">{t("Días Activos", "Active Days")}</span>
									<div className="stats-kpi-badge is-days">
										<svg viewBox="0 0 24 24">
											<rect x="3" y="4" width="18" height="18" rx="2" />
											<line x1="16" y1="2" x2="16" y2="6" />
											<line x1="8" y1="2" x2="8" y2="6" />
										</svg>
									</div>
								</div>
								<span className="stats-kpi-val">{stats.daysTrained}</span>
								<span className="stats-kpi-sub">{t(`${stats.pctActive}% del mes`, `${stats.pctActive}% of the month`)}</span>
							</div>
							<div className="stats-kpi-card stats-kpi-card--streak">
								<div className="stats-kpi-top">
									<span className="stats-kpi-title">{t("Racha Máxima", "Longest Streak")}</span>
									<div className="stats-kpi-badge is-streak">
										<svg viewBox="0 0 24 24"><path d={ICONO_RACHA} /></svg>
									</div>
								</div>
								<span className="stats-kpi-val">{nDias(stats.longestStreak)}</span>
								<span className="stats-kpi-sub">{t(`Racha actual: ${stats.streakCurrent}`, `Current streak: ${stats.streakCurrent}`)}</span>
							</div>
						</div>

						<div className="stats-desktop-workspace">
							<div className="stats-col-main">
								<div className="chart-card chart-card--bar">
									<div className="chart-card-header">
										<div>
											<h3 className="chart-card-title">{t("Actividad Diaria", "Daily Activity")}</h3>
											<p className="chart-card-desc desktop-only">{t("Minutos dedicados a cada sesión del mes", "Minutes spent on each session this month")}</p>
										</div>
										<span className="chart-card-tag">{t("Minutos / Día", "Minutes / Day")}</span>
									</div>
									<div className="chart-canvas-wrap chart-canvas-wrap--bar">
										<canvas ref={barRef} />
									</div>
								</div>
								<div className="stats-insights-card desktop-only">
									<div className="stats-insights-header">
										<div className="stats-insights-icon">
											<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
												<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
												<path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
												<path d="M4 22h16" />
												<path d="M10 14.66V17c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-2.34" />
												<path d="M14 14.66V17c0 .55.45 1 1 1h2c.55 0 1-.45 1-1v-2.34" />
												<path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
											</svg>
										</div>
										<div>
											<h4 className="stats-insights-title">{t("Constancia y Rendimiento Atlético", "Consistency and Performance")}</h4>
											<p className="stats-insights-desc">{t("Análisis inteligente de tu volumen de entrenamiento acumulado", "A look at your accumulated training volume")}</p>
										</div>
									</div>
									<div className="stats-insights-grid">
										<div className="stats-insight-pill">
											<span className="stats-insight-pill-label">{t("Frecuencia Semanal", "Weekly Frequency")}</span>
											<strong className="stats-insight-pill-val">{t("4 - 5 sesiones", "4 - 5 sessions")}</strong>
										</div>
										<div className="stats-insight-pill">
											<span className="stats-insight-pill-label">{t("Objetivo de Recuperación", "Recovery Target")}</span>
											<strong className="stats-insight-pill-val">{t("Óptimo (48h entre grupos)", "Optimal (48h between groups)")}</strong>
										</div>
										<div className="stats-insight-pill">
											<span className="stats-insight-pill-label">{t("Sobrecarga Progresiva", "Progressive Overload")}</span>
											<strong className="stats-insight-pill-val">{t("+2.5% a +5% de carga", "+2.5% to +5% load")}</strong>
										</div>
									</div>
								</div>
							</div>
							<div className="stats-col-side">
								<div className="chart-card chart-card--donut">
									<div className="chart-card-header">
										<div>
											<h3 className="chart-card-title">{t("Días Activos vs Descanso", "Active vs Rest Days")}</h3>
											<p className="chart-card-desc desktop-only">{t("Equilibrio mensual de trabajo y reposo", "Monthly balance of work and rest")}</p>
										</div>
										<span className="chart-card-tag">{t("Mes en Curso", "This Month")}</span>
									</div>
									<div className="chart-canvas-wrap chart-canvas-wrap--donut">
										<canvas ref={donaRef} />
									</div>
									<div className="donut-legend-row desktop-only">
										<div className="donut-legend-item">
											<span className="donut-legend-dot is-active" />
											<span>{t("Entrenados", "Trained")}</span>
										</div>
										<div className="donut-legend-item">
											<span className="donut-legend-dot is-rest" />
											<span>{t("Descanso", "Rest")}</span>
										</div>
									</div>
								</div>
								<div className="metrics-list-card">
									<div className="metrics-header-wrap">
										<span className="metrics-section-title">{t("Rendimiento & Proyección", "Performance & Projection")}</span>
										<span className="metrics-badge-pro desktop-only">{t("Métricas Clave", "Key Metrics")}</span>
									</div>
									<div className="metric-row">
										<span className="metric-lbl">{t("Mejor Día del Mes", "Best Day of the Month")}</span>
										<span className="metric-val is-accent">{stats.bestDay ? `${stats.bestDay.date} (${stats.bestDay.calories} kcal)` : "N/A"}</span>
									</div>
									<div className="metric-row">
										<span className="metric-lbl">{t("Eficiencia Calórica", "Calorie Efficiency")}</span>
										<span className="metric-val is-purple">{stats.efficiency} kcal/min</span>
									</div>
									<div className="metric-row">
										<span className="metric-lbl">{t("Tendencia Semanal", "Weekly Trend")}</span>
										<span className="metric-val is-green">{stats.weeklyTrend === null ? t("Sin datos", "No data") : `${signo(stats.weeklyTrend)} kcal`}</span>
									</div>
									<div className="metric-row">
										<span className="metric-lbl">{t("Variación vs Mes Previo", "Change vs Last Month")}</span>
										<span className="metric-val">{`${signo(stats.variationAbsolute)} kcal (${varPct})`}</span>
									</div>
									<div className="metric-row">
										<span className="metric-lbl">{t("Ritmo Proyectado (Cierre)", "Projected (Month End)")}</span>
										<span className="metric-val is-accent">{stats.projectedCalories.toLocaleString()} kcal</span>
									</div>
								</div>
							</div>
						</div>
					</section>
					<Anuncio />
				</main>
			</div>

			{/* Detalle del día */}
			<div className={`modal-sheet-backdrop${diaAbierto ? " is-open" : ""}`} aria-hidden={!diaAbierto} onClick={(e) => e.target === e.currentTarget && setDiaAbierto(null)}>
				<div className="modal-sheet-panel" role="dialog" aria-modal="true">
					<div className="ios-drum-header">
						<button type="button" className="ios-drum-btn-circle" aria-label={t("Cerrar detalle", "Close details")} onClick={() => setDiaAbierto(null)}>
							<FlechaCerrar />
						</button>
					</div>
					<div className="ios-drum-headings">
						<h2 className="ios-drum-title">{diaAbierto ? fechaLarga(diaAbierto) : ""}</h2>
						<p className="ios-drum-subtitle">{diaAbierto}</p>
					</div>
					<div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
						{delDia.length === 0 ? (
							<div className="day-empty-state">
								<div className="day-empty-icon">
									<svg viewBox="0 0 24 24">
										<circle cx="12" cy="12" r="10" />
										<line x1="12" y1="8" x2="12" y2="12" />
										<line x1="12" y1="16" x2="12.01" y2="16" />
									</svg>
								</div>
								<h4 className="day-empty-title">{t("Sin entrenamientos", "No workouts")}</h4>
								<p className="day-empty-sub">{t("No tenés registros de sesiones para este día. ¡Cualquier día es bueno para entrenar!", "No sessions logged for this day. Any day is a good day to train!")}</p>
							</div>
						) : (
							delDia.map((ev, i) => (
								<div key={ev.id} className="day-workout-card">
									<div className="day-workout-header">
										<h3 className="day-workout-title">{ev.title || t(`Sesión de Entreno #${i + 1}`, `Workout #${i + 1}`)}</h3>
										<span className="day-workout-status-badge">{ev.status === "completado" ? t("completado", "completed") : ev.status}</span>
									</div>
									<div className="day-workout-grid-badges">
										<div className="day-workout-badge-cell">
											<span className="day-workout-badge-lbl">{t("Calorías", "Calories")}</span>
											<span className="day-workout-badge-val">{ev.calorias != null ? `${ev.calorias} kcal` : "-"}</span>
										</div>
										<div className="day-workout-badge-cell">
											<span className="day-workout-badge-lbl">{t("Tiempo", "Time")}</span>
											<span className="day-workout-badge-val">{ev.minutos != null ? formatDuracionMin(ev.minutos) : "-"}</span>
										</div>
										<div className="day-workout-badge-cell">
											<span className="day-workout-badge-lbl">{t("Hora", "Time of day")}</span>
											<span className="day-workout-badge-val">{ev.hora}</span>
										</div>
									</div>
									{ev.descripcion && <div className="day-workout-desc">{ev.descripcion}</div>}
									<div className="day-workout-actions">
										<button className="btn-delete-workout" onClick={() => eliminar(ev.id)}>
											<svg viewBox="0 0 24 24">
												<path d="M3 6h18m-2 0v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6m3 0V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
											</svg>
											<span>{t("Eliminar Registro", "Delete Entry")}</span>
										</button>
									</div>
								</div>
							))
						)}
					</div>
				</div>
			</div>
		</div>
	);
}
