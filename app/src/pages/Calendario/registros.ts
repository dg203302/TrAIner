// Lectura de registros de entreno y motor de estadísticas, portado de calendario_renov.html.

type Obj = Record<string, unknown>;

export interface Evento {
	id: string;
	title: string;
	start: string;
	status: string;
	calorias: unknown;
	minutos: unknown;
	hora: string;
	descripcion: string;
}

export const safeNum = (v: unknown) => {
	const n = Number(String(v ?? "").replace(/[^0-9.-]/g, ""));
	return Number.isFinite(n) ? n : 0;
};

export function formatDuracionMin(mins: unknown) {
	const total = Math.round(Number(mins));
	if (!Number.isFinite(total) || total <= 0) return "0 min";
	const h = Math.floor(total / 60);
	const m = total % 60;
	if (h === 0) return `${m} min`;
	if (m === 0) return `${h} h`;
	return `${h} h ${m} min`;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const isoDe = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
export const hoyIso = () => {
	const d = new Date();
	return isoDe(d.getFullYear(), d.getMonth(), d.getDate());
};

// Fecha YYYY-MM-DD de un registro, venga como ISO, DD/MM/YYYY o timestamp.
export function extractDateIso(r: Obj | null | undefined): string {
	if (!r) return "";
	const raw = String(r.start ?? r.fecha ?? r.confirmado_en ?? r.hora_confirmacion ?? r.dia ?? "").trim();
	if (!raw) return "";
	let m = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
	if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
	m = raw.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
	if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
	const d = new Date(raw);
	return isNaN(d.getTime()) ? "" : isoDe(d.getFullYear(), d.getMonth(), d.getDate());
}

export const registroId = (r: Obj, i: number) => String(r?.id_registro ?? r?.id ?? `${extractDateIso(r) || "sin-fecha"}-${i}`);

export function aEvento(r: Obj, i: number): Evento {
	const ep = (r?.extendedProps && typeof r.extendedProps === "object" ? r.extendedProps : {}) as Obj;
	const corta = (v: unknown) => (v ? String(v).slice(11, 16) : null);
	return {
		id: registroId(r, i),
		title: String(r?.title ?? r?.titulo_entreno ?? r?.dia ?? r?.nombre_rutina ?? r?.descripcion ?? `Entreno ${i + 1}`).trim(),
		start: extractDateIso(r),
		status: String(ep.status ?? r?.status ?? "completado"),
		calorias: ep.calories_burnt ?? ep.calorias_quemadas ?? r?.calorias_quemadas ?? r?.calories_burnt ?? r?.calorias ?? r?.calories ?? null,
		minutos: ep.tiempo_total_min ?? ep.duracion_minutos ?? ep.tiempo ?? r?.tiempo_total_min ?? r?.tiempoTotalMin ?? r?.duracion_minutos ?? r?.duracion ?? r?.tiempo ?? r?.minutos ?? null,
		hora: String(ep.hora_confirmacion ?? r?.hora_confirmacion ?? r?.hora ?? corta(r?.confirmado_en) ?? corta(r?.timestamp) ?? "-"),
		descripcion: String(ep.descripcion ?? r?.descripcion ?? r?.subtitulo ?? ""),
	};
}

export interface Stats {
	totalCalories: number;
	totalMinutes: number;
	avgDailyMinutes: number;
	avgDailyCalories: number;
	daysTrained: number;
	bestDay: { date: string; calories: number; minutes: number } | null;
	longestStreak: number;
	streakCurrent: number;
	efficiency: number;
	pctActive: number;
	daysRest: number;
	variationAbsolute: number;
	variationPct: number | null;
	weeklyTrend: number | null;
	projectedCalories: number;
	daysInMonth: number;
	aggByDate: Map<string, { calories: number; minutes: number }>;
	curYear: number;
	curMonth: number;
}

const delMes = (iso: string, y: number, m: number) => {
	const p = iso.split("-");
	return parseInt(p[0], 10) === y && parseInt(p[1], 10) - 1 === m;
};

export function calcularStats(eventos: Evento[], vista: Date): Stats {
	const curYear = vista.getFullYear();
	const curMonth = vista.getMonth();
	const delActual = eventos.filter((e) => delMes(e.start, curYear, curMonth));

	const aggByDate = new Map<string, { calories: number; minutes: number }>();
	for (const ev of eventos) {
		const prev = aggByDate.get(ev.start) || { calories: 0, minutes: 0 };
		prev.calories += safeNum(ev.calorias);
		prev.minutes += safeNum(ev.minutos);
		aggByDate.set(ev.start, prev);
	}

	let totalCalories = 0, totalMinutes = 0;
	const diasMes = new Set<string>();
	const weeks: Record<number, number> = {};
	for (const ev of delActual) {
		const c = safeNum(ev.calorias);
		totalCalories += c;
		totalMinutes += safeNum(ev.minutos);
		diasMes.add(ev.start);
		const w = Math.ceil(parseInt(ev.start.split("-")[2], 10) / 7);
		weeks[w] = (weeks[w] || 0) + c;
	}
	const daysTrained = diasMes.size;

	let bestDay: Stats["bestDay"] = null;
	aggByDate.forEach((v, date) => {
		if (!delMes(date, curYear, curMonth)) return;
		if (!bestDay || v.calories > bestDay.calories || (v.calories === bestDay.calories && v.minutes > bestDay.minutes)) bestDay = { date, ...v };
	});

	// Racha más larga en todo el historial
	const fechas = [...aggByDate.keys()].sort();
	let longestStreak = 0, run = 0, prevTs: number | null = null;
	for (const f of fechas) {
		const [y, m, d] = f.split("-").map(Number);
		const ts = new Date(y, m - 1, d).getTime();
		run = prevTs !== null && Math.round((ts - prevTs) / 86400000) === 1 ? run + 1 : 1;
		prevTs = ts;
		longestStreak = Math.max(longestStreak, run);
	}

	// Racha actual: desde hoy, o desde ayer si hoy todavía no entrenó
	const set = new Set(fechas);
	let streakCurrent = 0;
	for (let i = set.has(hoyIso()) ? 0 : 1; ; i++) {
		const c = new Date();
		c.setDate(c.getDate() - i);
		if (set.has(isoDe(c.getFullYear(), c.getMonth(), c.getDate()))) streakCurrent++;
		else break;
	}

	const daysInMonth = new Date(curYear, curMonth + 1, 0).getDate();
	const prev = new Date(curYear, curMonth - 1, 1);
	const prevTotal = eventos.filter((e) => delMes(e.start, prev.getFullYear(), prev.getMonth())).reduce((a, e) => a + safeNum(e.calorias), 0);
	const variationAbsolute = totalCalories - prevTotal;
	const semanas = Object.keys(weeks).map(Number).sort((a, b) => a - b);

	return {
		totalCalories,
		totalMinutes,
		avgDailyMinutes: daysTrained ? Math.round(totalMinutes / daysTrained) : 0,
		avgDailyCalories: daysTrained ? Math.round(totalCalories / daysTrained) : 0,
		daysTrained,
		bestDay,
		longestStreak,
		streakCurrent,
		efficiency: totalMinutes ? +(totalCalories / totalMinutes).toFixed(2) : 0,
		pctActive: +((daysTrained / daysInMonth) * 100).toFixed(1),
		daysRest: Math.max(0, daysInMonth - daysTrained),
		variationAbsolute,
		variationPct: prevTotal ? +((variationAbsolute / prevTotal) * 100).toFixed(1) : null,
		weeklyTrend: semanas.length ? weeks[semanas[semanas.length - 1]] - weeks[semanas[0]] : null,
		projectedCalories: daysTrained ? Math.round((totalCalories / daysTrained) * daysInMonth) : 0,
		daysInMonth,
		aggByDate,
		curYear,
		curMonth,
	};
}

// ── Gráficos en canvas ──
function prepararCanvas(canvas: HTMLCanvasElement | null) {
	const wrap = canvas?.parentElement;
	if (!canvas || !wrap) return null;
	const w = wrap.clientWidth, h = wrap.clientHeight;
	if (!w || !h) return null;
	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	canvas.width = w * dpr;
	canvas.height = h * dpr;
	const ctx = canvas.getContext("2d")!;
	ctx.scale(dpr, dpr);
	ctx.clearRect(0, 0, w, h);
	return { ctx, w, h };
}

const FUENTE = '"Plus Jakarta Sans", sans-serif';

export function dibujarBarras(canvas: HTMLCanvasElement | null, s: Stats) {
	const c = prepararCanvas(canvas);
	if (!c) return;
	const { ctx, w, h } = c;
	const days = s.daysInMonth;
	const valores = Array.from({ length: days }, (_, i) => s.aggByDate.get(isoDe(s.curYear, s.curMonth, i + 1))?.minutes ?? 0);
	const p = { t: 16, b: 24, l: 36, r: 8 };
	const plotW = w - p.l - p.r, plotH = h - p.t - p.b;
	const barW = Math.max(3, plotW / days - 2);
	const gap = (plotW - barW * days) / (days - 1 || 1);
	const maxVal = Math.max(30, Math.ceil(Math.max(...valores, 1) / 30) * 30);

	ctx.font = `500 10px ${FUENTE}`;
	ctx.textAlign = "right";
	ctx.textBaseline = "middle";
	for (let i = 1; i <= 3; i++) {
		const val = (maxVal / 3) * i;
		const y = p.t + plotH - (val / maxVal) * plotH;
		ctx.beginPath();
		ctx.moveTo(p.l, y);
		ctx.lineTo(w - p.r, y);
		ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
		ctx.lineWidth = 1;
		ctx.stroke();
		ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
		ctx.fillText(`${Math.round(val)}m`, p.l - 6, y);
	}

	const grad = ctx.createLinearGradient(0, p.t, 0, p.t + plotH);
	grad.addColorStop(0, "#9DF3FF");
	grad.addColorStop(1, "rgba(157, 243, 255, 0.2)");
	valores.forEach((val, i) => {
		const barH = (val / maxVal) * plotH;
		const r = Math.min(3, barW / 2);
		ctx.fillStyle = val > 0 ? grad : "rgba(255, 255, 255, 0.04)";
		ctx.beginPath();
		ctx.roundRect(p.l + i * (barW + gap), p.t + plotH - barH, barW, Math.max(barH, 2), [r, r, 0, 0]);
		ctx.fill();
	});

	ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
	ctx.textAlign = "center";
	ctx.textBaseline = "top";
	const step = Math.max(2, Math.ceil(days / 10));
	for (let i = 0; i < days; i += step) ctx.fillText(String(i + 1), p.l + i * (barW + gap) + barW / 2, h - p.b + 6);
}

export function dibujarDona(canvas: HTMLCanvasElement | null, s: Stats, t: (es: string, en: string) => string) {
	const c = prepararCanvas(canvas);
	if (!c) return;
	const { ctx, w, h } = c;
	const active = s.daysTrained, rest = s.daysRest;
	const pct = active / (active + rest || 1);
	const cx = w / 2, cy = h / 2 - 8;
	const radius = Math.min(cx, cy) - 18;
	const lineW = Math.max(16, radius * 0.26);

	ctx.beginPath();
	ctx.arc(cx, cy, radius, 0, Math.PI * 2);
	ctx.lineWidth = lineW;
	ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
	ctx.lineCap = "round";
	ctx.stroke();

	if (active > 0) {
		const a0 = -Math.PI / 2;
		const grad = ctx.createConicGradient(a0, cx, cy);
		grad.addColorStop(0, "#9DF3FF");
		grad.addColorStop(pct * 0.6, "#B6A8FF");
		grad.addColorStop(pct, "#ff4757");
		ctx.beginPath();
		ctx.arc(cx, cy, radius, a0, a0 + pct * Math.PI * 2);
		ctx.strokeStyle = grad;
		ctx.stroke();
	}

	ctx.fillStyle = "#ffffff";
	ctx.font = `800 ${Math.round(radius * 0.38)}px ${FUENTE}`;
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillText(`${Math.round(pct * 100)}%`, cx, cy - 3);
	ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
	ctx.font = `600 ${Math.round(radius * 0.16)}px ${FUENTE}`;
	ctx.fillText(t("activo", "active"), cx, cy + radius * 0.24);

	const legY = h - 6;
	ctx.font = `600 11px ${FUENTE}`;
	ctx.textAlign = "left";
	ctx.fillStyle = "#9DF3FF";
	ctx.beginPath();
	ctx.arc(cx - 50, legY - 3, 4, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
	ctx.fillText(`${active} ${t("activos", "active")}`, cx - 42, legY);
	ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
	ctx.beginPath();
	ctx.arc(cx + 12, legY - 3, 4, 0, Math.PI * 2);
	ctx.fill();
	ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
	ctx.fillText(`${rest} ${t("descanso", "rest")}`, cx + 20, legY);
}
