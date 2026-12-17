import { useEffect, useRef, useState } from "react";
import { useT } from "../i18n";
import "./drum.css";

// Selector de rueda estilo iOS (antes openDrumPicker en datosUnuevo.html y config.html).
const ITEM_H = 72;

export interface DrumColumn {
	items: string[];
	defaultIndex: number;
}

export interface DrumConfig {
	title: string;
	subtitle: string;
	unitLabel: string;
	columns: DrumColumn[];
	/** Texto vivo según la selección: subtítulo y valor del pie. */
	describe: (valores: string[]) => { subtitle?: string; live: string };
	onSave: (valores: string[]) => void | Promise<void>;
}

export function DrumPicker({ config, onClose }: { config: DrumConfig | null; onClose: () => void }) {
	const t = useT();
	const [sel, setSel] = useState<number[]>([]);
	const [guardando, setGuardando] = useState(false);
	const colsRef = useRef<(HTMLDivElement | null)[]>([]);
	const open = !!config;

	useEffect(() => {
		if (!config) return;
		const inicial = config.columns.map((c) => Math.max(0, Math.min(c.items.length - 1, c.defaultIndex)));
		setSel(inicial);
		const id = setTimeout(() => {
			colsRef.current.forEach((el, i) => {
				if (el) el.scrollTop = inicial[i] * ITEM_H;
			});
		}, 40);
		return () => clearTimeout(id);
	}, [config]);

	if (!config) return <div className="ios-drum-modal-backdrop" aria-hidden="true" />;

	const valores = config.columns.map((c, i) => c.items[sel[i] ?? c.defaultIndex] ?? "");
	const desc = config.describe(valores);
	const cols = `cols-${config.columns.length}`;

	const onScroll = (i: number) => {
		const el = colsRef.current[i];
		if (!el) return;
		const max = config.columns[i].items.length - 1;
		const idx = Math.max(0, Math.min(max, Math.round(el.scrollTop / ITEM_H)));
		setSel((prev) => (prev[i] === idx ? prev : prev.map((v, j) => (j === i ? idx : v))));
	};

	const guardar = async () => {
		setGuardando(true);
		try {
			await config.onSave(valores);
			onClose();
		} finally {
			setGuardando(false);
		}
	};

	return (
		<div className={`ios-drum-modal-backdrop${open ? " is-open" : ""}`} aria-hidden={!open} onClick={(e) => e.target === e.currentTarget && onClose()}>
			<div className="ios-drum-sheet">
				<div className="ios-drum-header">
					<button type="button" className="ios-drum-btn-circle" aria-label={t("Cerrar", "Close")} onClick={onClose}>
						<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
							<line x1="12" y1="5" x2="12" y2="19" />
							<polyline points="19 12 12 19 5 12" />
						</svg>
					</button>
					<div className="ios-drum-header-right">
						<button type="button" className="ios-drum-btn-pill-save" disabled={guardando} style={{ opacity: guardando ? 0.7 : 1 }} onClick={guardar}>
							{t("Listo", "Done")}
						</button>
					</div>
				</div>

				<div className="ios-drum-headings">
					<h2 className="ios-drum-title">{config.title}</h2>
					<p className="ios-drum-subtitle">{desc.subtitle ?? config.subtitle}</p>
				</div>

				<div className="ios-drum-unit-label">{config.unitLabel}</div>

				<div className={`ios-drum-wheel-box ${cols}`}>
					<div className="ios-drum-selection-frame" />
					<div className="ios-drum-gradient-top" />
					<div className="ios-drum-gradient-bottom" />
					<div className="ios-drum-columns">
						{config.columns.map((c, i) => (
							<div
								key={i}
								className="ios-drum-col"
								ref={(el) => {
									colsRef.current[i] = el;
								}}
								onScroll={() => requestAnimationFrame(() => onScroll(i))}
							>
								{c.items.map((item, j) => (
									<div
										key={j}
										className={`ios-drum-item${sel[i] === j ? " is-selected" : ""}`}
										onClick={() => colsRef.current[i]?.scrollTo({ top: j * ITEM_H, behavior: "smooth" })}
									>
										{item}
									</div>
								))}
							</div>
						))}
					</div>
				</div>

				<div className="ios-drum-footer-card">
					<span className="ios-drum-live-title">{t("Selección actual:", "Live Selection:")}</span>
					<span className="ios-drum-live-val">{desc.live}</span>
				</div>
			</div>
		</div>
	);
}

/** Una sola columna de rueda, para modales propios (p. ej. registrar entreno). Va dentro de .ios-drum-columns. */
export function DrumWheel<T>({ items, value, format, onChange }: { items: T[]; value: T; format: (v: T) => string; onChange: (v: T) => void }) {
	const ref = useRef<HTMLDivElement | null>(null);
	const idx = Math.max(0, items.indexOf(value));
	useEffect(() => {
		const id = setTimeout(() => {
			if (ref.current) ref.current.scrollTop = idx * ITEM_H;
		}, 40);
		return () => clearTimeout(id);
		// Solo al montar: después la rueda manda.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);
	const onScroll = () =>
		requestAnimationFrame(() => {
			const el = ref.current;
			if (!el) return;
			const i = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ITEM_H)));
			if (items[i] !== value) onChange(items[i]);
		});
	return (
		<div className="ios-drum-col" ref={ref} onScroll={onScroll}>
			{items.map((v, j) => (
				<div key={j} className={`ios-drum-item${j === idx ? " is-selected" : ""}`} onClick={() => ref.current?.scrollTo({ top: j * ITEM_H, behavior: "smooth" })}>
					{format(v)}
				</div>
			))}
		</div>
	);
}

// ── Configuraciones reutilizadas por Bienvenida y Perfil ──

const rango = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
const DECIMALES = [".0", ".1", ".2", ".3", ".4", ".5", ".6", ".7", ".8", ".9"];

export function drumPeso(opts: { title: string; subtitle: string; unit: string; actual: number; etiqueta: string; onSave: (kg: number) => void | Promise<void> }): DrumConfig {
	const ent = Math.floor(opts.actual);
	const dec = Math.round((opts.actual - ent) * 10);
	const kg = (v: string[]) => parseFloat(`${v[0]}${v[1]}`);
	return {
		title: opts.title,
		subtitle: opts.subtitle,
		unitLabel: opts.unit,
		columns: [
			{ items: rango(35, 220), defaultIndex: ent - 35 },
			{ items: DECIMALES, defaultIndex: dec },
		],
		describe: (v) => ({ subtitle: `${opts.etiqueta}: ${kg(v).toFixed(1)} kg`, live: `${kg(v).toFixed(1)} kg` }),
		onSave: (v) => opts.onSave(kg(v)),
	};
}

export function drumAltura(opts: { title: string; subtitle: string; unit: string; actual: number; etiqueta: string; onSave: (cm: number) => void | Promise<void> }): DrumConfig {
	return {
		title: opts.title,
		subtitle: opts.subtitle,
		unitLabel: opts.unit,
		columns: [{ items: rango(100, 230), defaultIndex: Math.round(opts.actual) - 100 }],
		describe: (v) => ({ subtitle: `${opts.etiqueta}: ${v[0]} cm`, live: `${v[0]} cm` }),
		onSave: (v) => opts.onSave(parseInt(v[0], 10)),
	};
}

/** Edad a partir de la fecha de nacimiento (día, mes, año). Mínimo 10. */
export function edadDesde(d: string, m: string, y: string): number {
	const now = new Date();
	let edad = now.getFullYear() - parseInt(y, 10);
	const dm = now.getMonth() + 1 - parseInt(m, 10);
	if (dm < 0 || (dm === 0 && now.getDate() < parseInt(d, 10))) edad--;
	return Math.max(10, edad);
}

export function drumNacimiento(opts: {
	title: string;
	subtitle: string;
	unit: string;
	edad: number;
	fecha: string | null;
	anios: (n: number) => string;
	onSave: (edad: number, fecha: string) => void | Promise<void>;
}): DrumConfig {
	const anioActual = new Date().getFullYear();
	let [y, m, d] = [anioActual - opts.edad, 6, 15];
	const partes = opts.fecha?.split("-");
	if (partes?.length === 3) {
		y = parseInt(partes[0], 10) || y;
		m = parseInt(partes[1], 10) || m;
		d = parseInt(partes[2], 10) || d;
	}
	const pad = (n: number) => String(n).padStart(2, "0");
	return {
		title: opts.title,
		subtitle: opts.subtitle,
		unitLabel: opts.unit,
		columns: [
			{ items: Array.from({ length: 31 }, (_, i) => pad(i + 1)), defaultIndex: d - 1 },
			{ items: Array.from({ length: 12 }, (_, i) => pad(i + 1)), defaultIndex: m - 1 },
			{ items: rango(1930, anioActual), defaultIndex: y - 1930 },
		],
		describe: ([dd, mm, yy]) => {
			const e = edadDesde(dd, mm, yy);
			return { subtitle: `${opts.anios(e)} (${dd}/${mm}/${yy})`, live: opts.anios(e) };
		},
		onSave: ([dd, mm, yy]) => opts.onSave(edadDesde(dd, mm, yy), `${yy}-${mm}-${dd}`),
	};
}
