import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { useT } from "../../i18n";
import {
	alternarFavorito,
	buscar,
	cargarCatalogo,
	esDeCasa,
	etiquetaGrupo,
	etiquetaNivel,
	favoritos,
	filtrar,
	NIVELES_ORDEN,
	nombreVisible,
	sumarReciente,
	type Catalogo,
	type EjercicioCatalogo,
	type FiltroCatalogo,
} from "../../lib/catalogo";
import { normalizeStr } from "../../lib/planes";
import { dialogs } from "../../ui/Dialogs";
import { Hoja } from "./Hoja";
import { DIAS_SEMANA, ejercicioDesdeCatalogo, ordenarDias, type DiaPlan } from "./plan";

// Editor manual del plan (portado de plan_entreno.html): días, enfoque, ejercicios del catálogo y orden por arrastre.

const PAGINA = 40;
const SIN_FOTO = (
	<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" fill="none" strokeWidth="2">
		<rect x="3" y="3" width="18" height="18" rx="2" />
		<circle cx="8.5" cy="8.5" r="1.5" />
		<polyline points="21 15 16 10 5 21" />
	</svg>
);

/** Imagen con alternativa si el GIF no carga. */
function Miniatura({ src, alt, className, fallbackClass }: { src?: string; alt: string; className?: string; fallbackClass: string }) {
	const [rota, setRota] = useState(false);
	if (!src || rota) return <span className={fallbackClass} style={{ display: "flex" }}>{SIN_FOTO}</span>;
	return <img src={src} alt={alt} className={className} loading="lazy" decoding="async" onError={() => setRota(true)} />;
}

const clonar = (dias: DiaPlan[]) => dias.map((d) => ({ ...d, ejercicios: d.ejercicios.map((e) => ({ ...e })) }));
const PLAN_INICIAL = (): DiaPlan[] => [
	{ dia: "Lunes", enfoque: "Pecho y Tríceps", ejercicios: [] },
	{ dia: "Miércoles", enfoque: "Espalda y Bíceps", ejercicios: [] },
	{ dia: "Viernes", enfoque: "Piernas y Hombros", ejercicios: [] },
];

export function EditorManual({
	abierto,
	diasPlan,
	diaInicial,
	onCerrar,
	onGuardar,
}: {
	abierto: boolean;
	/** Días del plan a editar ([] para crear uno desde cero). */
	diasPlan: DiaPlan[];
	diaInicial: number;
	onCerrar: () => void;
	onGuardar: (dias: DiaPlan[]) => Promise<void>;
}) {
	const t = useT();
	const [dias, setDias] = useState<DiaPlan[]>([]);
	const [idx, setIdx] = useState(0);
	const [guardando, setGuardando] = useState(false);
	const [verCatalogo, setVerCatalogo] = useState(false);

	useEffect(() => {
		if (!abierto) return;
		const base = diasPlan.length ? ordenarDias(clonar(diasPlan)) : PLAN_INICIAL();
		setDias(base);
		setIdx(diasPlan.length && diaInicial >= 0 && diaInicial < base.length ? diaInicial : 0);
		setVerCatalogo(false);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [abierto]);

	const dia = dias[Math.min(idx, dias.length - 1)];
	const cambiarDia = (f: (d: DiaPlan) => DiaPlan) => setDias((ds) => ds.map((d) => (d === dia ? f(d) : d)));

	const libres = DIAS_SEMANA.filter((d) => !dias.some((x) => normalizeStr(x.dia) === normalizeStr(d)));

	const agregarDia = async () => {
		if (!libres.length) return dialogs.toast(t("Ya incluiste todos los días de la semana", "You already added every day of the week"), "info");
		const elegido = await dialogs.select({
			title: t("Agregar día a la rutina", "Add a day"),
			desc: t("Selecciona el día de la semana que deseas incorporar a tu entrenamiento:", "Choose the weekday to add to your training:"),
			options: libres.map((d) => ({ value: d, label: d })),
			confirmText: t("Agregar día", "Add day"),
		});
		if (!elegido) return;
		const nuevo = { dia: elegido, enfoque: "Entrenamiento general", ejercicios: [] };
		const ds = ordenarDias([...dias, nuevo]);
		setDias(ds);
		setIdx(ds.indexOf(nuevo));
	};

	const moverDia = async () => {
		if (!dia) return;
		const elegido = await dialogs.select({
			title: t(`Mover ${dia.dia} a otro día`, `Move ${dia.dia} to another day`),
			desc: t("Elige el nuevo día de la semana. Se conservan el enfoque y los ejercicios ya guardados.", "Choose the new weekday. Focus and exercises are kept."),
			options: libres.map((d) => ({ value: d, label: d })),
			confirmText: t("Mover día", "Move day"),
		});
		if (!elegido) return;
		const movido = { ...dia, dia: elegido };
		const ds = ordenarDias(dias.map((d) => (d === dia ? movido : d)));
		setDias(ds);
		setIdx(ds.indexOf(movido));
		dialogs.toast(t(`${dia.dia} movido a ${elegido}`, `${dia.dia} moved to ${elegido}`));
	};

	const borrarDia = () => {
		if (dias.length <= 1) return;
		setDias(dias.filter((d) => d !== dia));
		setIdx(Math.max(0, idx - 1));
	};

	const agregarEjercicio = (ex: EjercicioCatalogo) => {
		cambiarDia((d) => ({ ...d, ejercicios: [...d.ejercicios, ejercicioDesdeCatalogo(ex)] }));
		sumarReciente(ex.nombre);
	};

	const guardar = async () => {
		if (guardando) return;
		if (!dias.length) return dialogs.alert({ iconType: "warning", title: t("Rutina vacía", "Empty routine"), desc: t("Agrega al menos un día a tu plan.", "Add at least one day to your plan.") });
		if (!dias.some((d) => d.ejercicios.length))
			return dialogs.alert({
				iconType: "warning",
				title: t("Sin ejercicios", "No exercises"),
				desc: t("Añade al menos un ejercicio a alguno de los días antes de guardar.", "Add at least one exercise to a day before saving."),
			});
		setGuardando(true);
		try {
			await onGuardar(ordenarDias(dias));
			setGuardando(false);
			onCerrar();
			dialogs.toast(t("Plan manual guardado correctamente", "Plan saved"));
		} catch (err) {
			console.error("Error al guardar plan manual:", err);
			setGuardando(false);
			await dialogs.alert({ iconType: "danger", title: t("Error al guardar", "Save failed"), desc: (err as Error).message || t("No se pudieron guardar los cambios.", "Changes could not be saved.") });
		}
	};

	return (
		<Hoja
			abierta={abierto}
			onCerrar={onCerrar}
			bloqueada={guardando}
			style={{ maxHeight: "90vh", overflowY: "auto" }}
			titulo={t("Personalizar Rutina", "Customize Routine")}
			subtitulo={t("Configura tus días, enfoque y ejercicios manualmente", "Set up your days, focus and exercises")}
			accion={
				<button type="button" className={`ios-drum-btn-pill-save${guardando ? " is-loading" : ""}`} onClick={guardar} disabled={guardando}>
					{guardando ? (
						<>
							<span className="btn-spinner-icon" />
							<span>{t("Guardando cambios...", "Saving...")}</span>
						</>
					) : (
						t("Guardar Plan", "Save Plan")
					)}
				</button>
			}
		>
			{dia && (
				<div className="manual-editor-body">
					<div className="manual-days-management-wrap">
						<div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
							<span style={{ fontSize: "11.5px", fontWeight: 700, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
								{t("Días de la Rutina", "Routine Days")}
							</span>
							<button type="button" className="btn-add-day-pill" onClick={agregarDia}>
								{t("+ Agregar Día", "+ Add Day")}
							</button>
						</div>
						<div className="manual-day-tabs-row">
							{dias.map((d, i) => (
								<button key={d.dia + i} type="button" className={`manual-day-tab${d === dia ? " is-active" : ""}`} onClick={() => setIdx(i)}>
									{d.dia}
								</button>
							))}
						</div>
					</div>

					<div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
						<input
							type="text"
							className="manual-focus-input"
							placeholder={t("Enfoque del día (ej. Pecho y Tríceps)", "Day focus (e.g. Chest and Triceps)")}
							value={dia.enfoque}
							onChange={(e) => cambiarDia((d) => ({ ...d, enfoque: e.target.value }))}
						/>
						{libres.length > 0 && (
							<button type="button" className="btn-change-day-action" style={{ display: "flex" }} title={t("Mover este día a otro día de la semana", "Move this day")} aria-label={t("Cambiar día", "Change day")} onClick={moverDia}>
								<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
									<polyline points="17 1 21 5 17 9" />
									<path d="M3 11V9a4 4 0 0 1 4-4h14" />
									<polyline points="7 23 3 19 7 15" />
									<path d="M21 13v2a4 4 0 0 1-4 4H3" />
								</svg>
							</button>
						)}
						{dias.length > 1 && (
							<button type="button" className="btn-delete-day-action" style={{ display: "flex" }} title={t("Eliminar este día de la rutina", "Remove this day")} aria-label={t("Eliminar día", "Remove day")} onClick={borrarDia}>
								<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2">
									<polyline points="3 6 5 6 21 6" />
									<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
								</svg>
							</button>
						)}
					</div>

					<ListaEjercicios dia={dia} onCambiar={cambiarDia} />

					<button type="button" className="btn-add-exercise-trigger" onClick={() => setVerCatalogo((v) => !v)}>
						<svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" strokeWidth="2.5" fill="none">
							<line x1="12" y1="5" x2="12" y2="19" />
							<line x1="5" y1="12" x2="19" y2="12" />
						</svg>
						<span>{t("Añadir Ejercicio a esta Jornada", "Add Exercise to this Day")}</span>
					</button>

					{verCatalogo && <SelectorCatalogo onElegir={agregarEjercicio} />}
				</div>
			)}
		</Hoja>
	);
}

// ── Lista de ejercicios del día, con series, reps y orden por arrastre ──
function ListaEjercicios({ dia, onCambiar }: { dia: DiaPlan; onCambiar: (f: (d: DiaPlan) => DiaPlan) => void }) {
	const t = useT();
	const listRef = useRef<HTMLDivElement>(null);
	const [drag, setDrag] = useState<{ desde: number; hasta: number } | null>(null);
	const puntero = useRef({ y: 0, agarre: 0, id: -1 });
	const dragRef = useRef(drag);
	dragRef.current = drag;

	// La fila arrastrada sigue al puntero desde su posición en el flujo (que cambia al reordenar).
	const seguir = () => {
		const fila = listRef.current?.querySelector<HTMLElement>(".manual-ex-item-row.is-dragging");
		if (!fila) return;
		fila.style.transform = "";
		const top = fila.getBoundingClientRect().top;
		fila.style.transform = `translateY(${puntero.current.y - puntero.current.agarre - top}px)`;
	};
	useLayoutEffect(seguir);

	useEffect(() => {
		if (!drag) return;
		const mover = (e: PointerEvent) => {
			if (e.pointerId !== puntero.current.id) return;
			e.preventDefault();
			const lista = listRef.current;
			if (!lista) return;
			const r = lista.getBoundingClientRect();
			if (e.clientY < r.top + 26) lista.scrollTop -= 10;
			else if (e.clientY > r.bottom - 26) lista.scrollTop += 10;
			puntero.current.y = e.clientY;
			const otras = [...lista.querySelectorAll<HTMLElement>(".manual-ex-item-row:not(.is-dragging)")];
			const hasta = otras.filter((f) => {
				const rr = f.getBoundingClientRect();
				return e.clientY >= rr.top + rr.height / 2;
			}).length;
			setDrag((d) => (d && d.hasta !== hasta ? { ...d, hasta } : d));
			seguir();
		};
		const fin = (e: PointerEvent) => {
			if (e.pointerId !== puntero.current.id) return;
			const d = dragRef.current;
			setDrag(null);
			if (d && d.hasta !== d.desde)
				onCambiar((x) => {
					const ej = [...x.ejercicios];
					const [m] = ej.splice(d.desde, 1);
					ej.splice(d.hasta, 0, m);
					return { ...x, ejercicios: ej };
				});
			document.body.style.userSelect = "";
		};
		window.addEventListener("pointermove", mover, { capture: true, passive: false });
		window.addEventListener("pointerup", fin, true);
		window.addEventListener("pointercancel", fin, true);
		return () => {
			window.removeEventListener("pointermove", mover, true);
			window.removeEventListener("pointerup", fin, true);
			window.removeEventListener("pointercancel", fin, true);
		};
	}, [drag !== null]); // eslint-disable-line react-hooks/exhaustive-deps

	const empezar = (e: RPointerEvent, i: number) => {
		if (drag || e.button > 0) return;
		e.preventDefault();
		const fila = (e.currentTarget as HTMLElement).closest(".manual-ex-item-row") as HTMLElement;
		puntero.current = { y: e.clientY, agarre: e.clientY - fila.getBoundingClientRect().top, id: e.pointerId };
		document.body.style.userSelect = "none";
		setDrag({ desde: i, hasta: i });
	};

	if (!dia.ejercicios.length)
		return (
			<div className="manual-ex-list">
				<div style={{ fontSize: "13px", color: "var(--text-secondary)", textAlign: "center", padding: "18px 12px", background: "rgba(255,255,255,0.02)", borderRadius: "14px", border: "1px dashed rgba(255,255,255,0.08)" }}>
					{t(`Sin ejercicios en ${dia.dia}.`, `No exercises on ${dia.dia}.`)}
					<br />
					<span style={{ fontSize: "11.5px", color: "var(--text-muted)" }}>{t("Toca el botón inferior para sumar ejercicios del catálogo.", "Tap the button below to add exercises from the catalog.")}</span>
				</div>
			</div>
		);

	// Orden mostrado: durante el arrastre, la fila va en su posición provisional.
	const orden = dia.ejercicios.map((_, i) => i);
	if (drag) {
		const [m] = orden.splice(drag.desde, 1);
		orden.splice(drag.hasta, 0, m);
	}
	const setCampo = (i: number, campo: "series" | "repeticiones", v: string | number) =>
		onCambiar((d) => ({ ...d, ejercicios: d.ejercicios.map((e, j) => (j === i ? { ...e, [campo]: v } : e)) }));

	return (
		<div className={`manual-ex-list${drag ? " is-sorting" : ""}`} ref={listRef}>
			{orden.map((i) => {
				const ex = dia.ejercicios[i];
				const cat = buscar(ex.nombre);
				return (
					<div key={`${i}-${ex.nombre}`} className={`manual-ex-item-row${drag?.desde === i ? " is-dragging" : ""}`}>
						<span className="manual-ex-drag-handle" title={t("Arrastra para reordenar", "Drag to reorder")} aria-label={t("Reordenar ejercicio", "Reorder exercise")} onPointerDown={(e) => empezar(e, i)}>
							<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
								<circle cx="9" cy="6" r="1.6" />
								<circle cx="15" cy="6" r="1.6" />
								<circle cx="9" cy="12" r="1.6" />
								<circle cx="15" cy="12" r="1.6" />
								<circle cx="9" cy="18" r="1.6" />
								<circle cx="15" cy="18" r="1.6" />
							</svg>
						</span>
						<div className="manual-ex-thumb">
							<Miniatura src={ex.gifUrl || cat?.gifUrl} alt="" className="manual-ex-thumb-img" fallbackClass="manual-ex-thumb-fallback" />
						</div>
						<div className="manual-ex-item-left">
							<span className="manual-ex-item-title" title={ex.nombre} translate="no">
								{ex.nombre}
							</span>
							<span className="manual-ex-item-sub">{cat?.grupo ? etiquetaGrupo(cat.grupo) : dia.enfoque || t("Ejercicio", "Exercise")}</span>
						</div>
						<div className="manual-ex-inputs-row">
							<input type="number" className="manual-small-input input-sets" value={ex.series} min={1} max={10} title={t("Series", "Sets")} onChange={(e) => setCampo(i, "series", parseInt(e.target.value, 10) || 3)} />
							<span style={{ fontSize: "11px", color: "var(--text-muted)" }}>×</span>
							<input type="text" className="manual-small-input input-reps" value={ex.repeticiones} style={{ width: "48px" }} title="Reps" onChange={(e) => setCampo(i, "repeticiones", e.target.value || "10")} />
							<button type="button" className="btn-remove-manual-ex" title={t("Quitar Ejercicio", "Remove exercise")} onClick={() => onCambiar((d) => ({ ...d, ejercicios: d.ejercicios.filter((_, j) => j !== i) }))}>
								<svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" strokeWidth="2.5" fill="none">
									<line x1="18" y1="6" x2="6" y2="18" />
									<line x1="6" y1="6" x2="18" y2="18" />
								</svg>
							</button>
						</div>
					</div>
				);
			})}
		</div>
	);
}

// ── Catálogo: búsqueda, grupos, favoritos, recientes, lugar y nivel ──
function SelectorCatalogo({ onElegir }: { onElegir: (ex: EjercicioCatalogo) => void }) {
	const t = useT();
	const [db, setDb] = useState<Catalogo | null>(null);
	const [f, setF] = useState<FiltroCatalogo>({ grupo: "Pecho", q: "", especial: null, entorno: "all", nivel: "all" });
	const [limite, setLimite] = useState(PAGINA);
	const [favs, setFavs] = useState(() => new Set(favoritos()));
	const [resaltado, setResaltado] = useState<string | null>(null);

	useEffect(() => {
		cargarCatalogo().then((d) => {
			setDb(d);
			setF((x) => (d[x.grupo] ? x : { ...x, grupo: Object.keys(d)[0] ?? x.grupo }));
		});
	}, []);

	const cambiar = (p: Partial<FiltroCatalogo>) => {
		setF((x) => ({ ...x, ...p }));
		setLimite(PAGINA);
	};
	const hayFiltros = f.entorno !== "all" || f.nivel !== "all";
	const limpiar = () => cambiar({ entorno: "all", nivel: "all" });

	if (!db) return <div className="catalog-picker-box" style={{ display: "flex" }}><p className="catalog-count">{t("Cargando catálogo...", "Loading catalog...")}</p></div>;

	const lista = filtrar(db, f);
	const ocultos = hayFiltros && !lista.length ? filtrar(db, f, true).length : 0;
	const btnLimpiar = (
		<button type="button" className="catalog-clear-filters" onClick={limpiar}>
			{t("Quitar filtros", "Clear filters")}
		</button>
	);

	return (
		<div className="catalog-picker-box" style={{ display: "flex" }}>
			<input
				type="search"
				placeholder={t("Buscar por nombre, músculo o nivel...", "Search by name, muscle or level...")}
				className="catalog-search-field"
				autoComplete="off"
				enterKeyHint="search"
				value={f.q}
				onChange={(e) => cambiar({ q: e.target.value })}
			/>
			<div className="catalog-filter-row">
				<button type="button" className={`catalog-filter-btn catalog-special${f.especial === "fav" ? " is-active" : ""}`} onClick={() => cambiar({ especial: f.especial === "fav" ? null : "fav" })}>
					★ {t("Favoritos", "Favorites")}
				</button>
				<button type="button" className={`catalog-filter-btn catalog-special${f.especial === "recent" ? " is-active" : ""}`} onClick={() => cambiar({ especial: f.especial === "recent" ? null : "recent" })}>
					{t("Recientes", "Recent")}
				</button>
				{Object.keys(db).map((g) => (
					<button key={g} type="button" className={`catalog-filter-btn${!f.especial && g === f.grupo ? " is-active" : ""}`} onClick={() => cambiar({ grupo: g, especial: null })}>
						{etiquetaGrupo(g)}
					</button>
				))}
			</div>
			<div className="catalog-filter-row">
				{(
					[
						["all", t("Todos", "All")],
						["casa", t("Casa", "Home")],
						["gimnasio", t("Gimnasio", "Gym")],
					] as const
				).map(([v, l]) => (
					<button key={v} type="button" className={`catalog-filter-btn catalog-opt${f.entorno === v ? " is-active" : ""}`} onClick={() => cambiar({ entorno: v })}>
						{l}
					</button>
				))}
				<span className="catalog-opt-sep" />
				{NIVELES_ORDEN.map((v) => (
					<button key={v} type="button" className={`catalog-filter-btn catalog-opt${f.nivel === v ? " is-active" : ""}`} onClick={() => cambiar({ nivel: f.nivel === v ? "all" : v })}>
						{etiquetaNivel(v)}
					</button>
				))}
			</div>
			<div className="catalog-count" aria-live="polite">
				{t(`${lista.length} ejercicios`, `${lista.length} exercises`)}
				{hayFiltros && <> · {btnLimpiar}</>}
			</div>
			<div className="catalog-items-grid">
				{lista.length === 0 ? (
					<p style={{ fontSize: "12px", color: "var(--text-muted)", textAlign: "center", padding: "12px" }}>
						{f.especial === "fav"
							? t("Aún no tienes favoritos. Toca la estrella de un ejercicio para guardarlo.", "No favorites yet. Tap the star on an exercise to save it.")
							: f.especial === "recent"
								? t("Aún no has añadido ejercicios.", "You haven't added any exercises yet.")
								: t("No se encontraron ejercicios con estos filtros.", "No exercises match these filters.")}
						{hayFiltros && (
							<>
								{ocultos > 0 && (
									<>
										<br />
										{t(`Hay ${ocultos} que coinciden pero están ocultos por los filtros activos.`, `${ocultos} match but are hidden by the active filters.`)}
									</>
								)}
								<br />
								{btnLimpiar}
							</>
						)}
					</p>
				) : (
					<>
						{lista.slice(0, limite).map((ex) => {
							const esFav = favs.has(ex.nombre);
							const casa = esDeCasa(ex);
							return (
								<div
									key={ex.nombre}
									className="catalog-item-btn"
									style={resaltado === ex.nombre ? { borderColor: "var(--accent)" } : undefined}
									onClick={() => {
										onElegir(ex);
										setResaltado(ex.nombre);
										setTimeout(() => setResaltado(null), 300);
									}}
								>
									<div className="catalog-item-gif-thumb">
										<Miniatura src={ex.gifUrl} alt={nombreVisible(ex)} fallbackClass="catalog-gif-fallback" />
									</div>
									<div className="catalog-item-text">
										<span className="catalog-item-name">{nombreVisible(ex)}</span>
										<span className="catalog-item-tags">
											<span className="catalog-item-group-tag">{etiquetaGrupo(ex.grupo ?? "")}</span>
											<span className={`ex-badge ex-badge-env ${casa ? "is-home" : "is-gym"}`}>{casa ? t("Casa", "Home") : t("Gimnasio", "Gym")}</span>
											{ex.nivel && etiquetaNivel(ex.nivel) && <span className={`ex-badge ex-badge-lvl lvl-${ex.nivel}`}>{etiquetaNivel(ex.nivel)}</span>}
										</span>
									</div>
									<button
										type="button"
										className={`catalog-fav-btn${esFav ? " is-on" : ""}`}
										aria-pressed={esFav}
										aria-label={t("Favorito", "Favorite")}
										onClick={(e) => {
											e.stopPropagation();
											alternarFavorito(ex.nombre);
											setFavs(new Set(favoritos()));
										}}
									>
										★
									</button>
									<span className="catalog-item-add-icon">+</span>
								</div>
							);
						})}
						{lista.length > limite && (
							<button type="button" className="catalog-more-btn" onClick={() => setLimite((l) => l + PAGINA)}>
								{t("Mostrar más", "Show more")} ({lista.length - limite})
							</button>
						)}
					</>
				)}
			</div>
		</div>
	);
}
