import { useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "../../i18n";
import { edge, supabase, TABLA_DATOS } from "../../lib/supabase";
import { LS, lsGet, lsSet } from "../../lib/ls";
import { useSession } from "../../store/session";
import { dialogs } from "../../ui/Dialogs";
import { DrumPicker, drumAltura, drumNacimiento, drumPeso, type DrumConfig } from "../../ui/DrumPicker";
import { imcInfo } from "../../lib/salud";
import "./bienvenida.css";

// Portado de datosUnuevo.html: alta de datos corporales del usuario nuevo.
export default function Bienvenida() {
	const t = useT();
	const navigate = useNavigate();
	const { user, perfil, setPerfil } = useSession();
	const [edad, setEdad] = useState(() => perfil?.edad ?? (parseInt(lsGet(LS.edad) ?? "", 10) || 25));
	const [nacimiento, setNacimiento] = useState<string | null>(() => lsGet(LS.nacimiento) || "2000-06-15");
	const [altura, setAltura] = useState(() => perfil?.altura ?? (parseInt(lsGet(LS.altura) ?? "", 10) || 175));
	const [peso, setPeso] = useState(() => perfil?.peso ?? (parseFloat(lsGet(LS.peso) ?? "") || 72));
	const [pesoObj, setPesoObj] = useState(() => perfil?.pesoObj ?? (parseFloat(lsGet(LS.pesoObj) ?? "") || 75));
	const [drum, setDrum] = useState<DrumConfig | null>(null);
	const [guardando, setGuardando] = useState(false);

	const imc = imcInfo(peso, altura, t);
	const delta = pesoObj - peso;
	const [enfoque, ritmo] =
		Math.abs(delta) < 0.5
			? [t("Mantenimiento", "Maintenance"), t("Recomposición / Fuerza", "Recomp / Strength")]
			: delta > 0
				? [t(`Ganancia (+${delta.toFixed(1)} kg)`, `Surplus (+${delta.toFixed(1)} kg)`), t("Hipertrofia progresiva", "Lean muscle growth")]
				: [t(`Déficit (${delta.toFixed(1)} kg)`, `Deficit (${delta.toFixed(1)} kg)`), t("Pérdida de grasa gradual", "Gradual fat loss")];

	const abrir = (cual: "edad" | "altura" | "peso" | "obj") => {
		if (cual === "edad")
			setDrum(drumNacimiento({
				title: t("Fecha de Nacimiento", "Date of Birth"),
				subtitle: t("Ajusta tu edad con el slider", "Adjust your birth date"),
				unit: t("Día · Mes · Año", "Day · Month · Year"),
				edad, fecha: nacimiento,
				anios: (n) => `${n} ${t("años", "yrs")}`,
				onSave: (e, f) => { setEdad(e); setNacimiento(f); },
			}));
		else if (cual === "altura")
			setDrum(drumAltura({
				title: t("Estatura / Altura", "Height"), subtitle: t("Desliza para seleccionar tu altura", "Slide to select your height"),
				unit: t("Centímetros", "Centimeters"), actual: altura, etiqueta: t("Seleccionado", "Selected"), onSave: setAltura,
			}));
		else if (cual === "peso")
			setDrum(drumPeso({
				title: t("Peso Actual", "Current Weight"), subtitle: t("Desliza para elegir tu peso en kilos", "Slide to pick your weight in kg"),
				unit: t("Kilogramos", "Kilograms"), actual: peso, etiqueta: t("Seleccionado", "Selected"), onSave: setPeso,
			}));
		else
			setDrum(drumPeso({
				title: t("Peso Objetivo", "Goal Weight"), subtitle: t("Tu peso meta o ideal a largo plazo", "Your long term goal weight"),
				unit: t("Kilogramos", "Kilograms"), actual: pesoObj, etiqueta: t("Meta", "Target"), onSave: setPesoObj,
			}));
	};
	const tecla = (cual: Parameters<typeof abrir>[0]) => (e: KeyboardEvent) => {
		if (e.key === "Enter" || e.key === " ") { e.preventDefault(); abrir(cual); }
	};

	const guardar = async () => {
		const error = (desc: string) => dialogs.alert({ iconType: "danger", title: "Error", desc });
		if (edad < 12 || edad > 120) return error(t("Edad inválida", "Invalid age"));
		if (altura < 100 || altura > 230) return error(t("Altura inválida", "Invalid height"));
		if (peso < 35 || peso > 220) return error(t("Peso actual inválido", "Invalid current weight"));
		if (pesoObj < 35 || pesoObj > 220) return error(t("Peso objetivo inválido", "Invalid goal weight"));
		const userId = user?.id || lsGet(LS.id);
		if (!userId)
			return dialogs.alert({ iconType: "warning", title: t("Sesión no detectada", "No session found"), desc: t("Inicia sesión para guardar tus métricas en tu cuenta.", "Please log in to save your metrics.") });

		setGuardando(true);
		try {
			if (nacimiento) lsSet(LS.nacimiento, nacimiento);
			// Igual que la plantilla: primero la edge function y, por las dudas, upsert directo.
			let edgeOk = false;
			try {
				await edge("/registrar_usuario_nuevo", { id_usuario: userId, edad, altura, peso_act: peso, peso_desea: pesoObj });
				edgeOk = true;
			} catch (e) {
				console.warn("No se pudo usar /registrar_usuario_nuevo:", e);
			}
			const { error: upErr } = await supabase
				.from(TABLA_DATOS)
				.upsert({ ID_user: userId, Altura: altura, Peso: peso, Edad: edad, Peso_Obj: pesoObj }, { onConflict: "ID_user" });
			if (upErr && !edgeOk) throw new Error(upErr.message);

			setPerfil({ edad, altura, peso, pesoObj });
			dialogs.toast(t("¡Datos Guardados! Redirigiendo...", "Data Saved! Redirecting..."), "success");
			await new Promise((r) => setTimeout(r, 1200));
			navigate("/", { replace: true });
		} catch (e) {
			console.error("Error guardando datos:", e);
			await dialogs.alert({
				iconType: "danger",
				title: t("Error al guardar", "Save error"),
				desc: (e as Error).message || t("Hubo un problema al registrar tus datos.", "Could not save your metrics."),
			});
		} finally {
			setGuardando(false);
		}
	};

	return (
		<div className="pg-bienvenida">
		    <div className="app-container">
		      {/* ── CABECERA BRAND & PASO ── */}
		      <header className="header-brand">
		        <div className="brand-logo-row">
		          <img src="/Icons/2.png" alt="TrAIner" className="brand-logo-img" />
		          <span className="brand-name">
		            Tr
		            <span>AI</span>
		            ner
		          </span>
		        </div>
		        <span className="badge-step">{t("Perfil Inicial", "Initial Profile")}</span>
		      </header>
		      {/* ── HERO ── */}
		      <section className="hero-banner">
		        <h1 className="hero-title">{t("Completa tus datos", "Set your baseline")}</h1>
		        <p className="hero-subtitle">
		          {t("Tu edad, estatura y pesos nos permiten calcular tu ritmo de progresión, rangos óptimos y planes realistas adaptados a vos.", "We use your age, height, and weights to calculate calories, progression, and realistic plans tailored to your body.")}
		        </p>
		      </section>
		      {/* ── 4 TARJETAS DE SELECCIÓN CON SLIDERS DRUM ── */}
		      <section className="metrics-grid" aria-label={t("Métricas corporales", "Body metrics")}>
		        {/* 1. EDAD */}
		        <div className="card-metric" id="card-metric-edad" role="button" tabIndex={0} aria-label={t("Seleccionar edad", "Select age")} onClick={() => abrir("edad")} onKeyDown={tecla("edad")}>
		          <div className="metric-top-row">
		            <div className="metric-icon-box">
		              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
		                <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
		                <line x1="16" x2="16" y1="2" y2="6" />
		                <line x1="8" x2="8" y1="2" y2="6" />
		                <line x1="3" x2="21" y1="10" y2="10" />
		              </svg>
		            </div>
		            <div className="metric-btn-edit">
		              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
		                <path d="M12 20h9" />
		                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
		              </svg>
		            </div>
		          </div>
		          <div className="metric-body">
		            <div className="metric-val-row">
		              <span className="metric-val-number" id="display-val-edad">{edad}</span>
		              <span className="metric-val-unit">{t("años", "yrs")}</span>
		            </div>
		            <span className="metric-label">{t("Edad / Fecha", "Age / Birth")}</span>
		          </div>
		        </div>
		        {/* 2. ALTURA */}
		        <div className="card-metric" id="card-metric-altura" role="button" tabIndex={0} aria-label={t("Seleccionar altura", "Select height")} onClick={() => abrir("altura")} onKeyDown={tecla("altura")}>
		          <div className="metric-top-row">
		            <div className="metric-icon-box">
		              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
		                <path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48" />
		              </svg>
		            </div>
		            <div className="metric-btn-edit">
		              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
		                <path d="M12 20h9" />
		                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
		              </svg>
		            </div>
		          </div>
		          <div className="metric-body">
		            <div className="metric-val-row">
		              <span className="metric-val-number" id="display-val-altura">{altura}</span>
		              <span className="metric-val-unit">cm</span>
		            </div>
		            <span className="metric-label">{t("Estatura", "Height")}</span>
		          </div>
		        </div>
		        {/* 3. PESO ACTUAL */}
		        <div className="card-metric" id="card-metric-peso" role="button" tabIndex={0} aria-label={t("Seleccionar peso actual", "Select current weight")} onClick={() => abrir("peso")} onKeyDown={tecla("peso")}>
		          <div className="metric-top-row">
		            <div className="metric-icon-box">
		              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
		                <path d="m12 14 4-4" />
		                <path d="M3.34 19a10 10 0 1 1 17.32 0" />
		              </svg>
		            </div>
		            <div className="metric-btn-edit">
		              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
		                <path d="M12 20h9" />
		                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
		              </svg>
		            </div>
		          </div>
		          <div className="metric-body">
		            <div className="metric-val-row">
		              <span className="metric-val-number" id="display-val-peso">{peso.toFixed(1)}</span>
		              <span className="metric-val-unit">kg</span>
		            </div>
		            <span className="metric-label">{t("Peso Actual", "Current Weight")}</span>
		          </div>
		        </div>
		        {/* 4. PESO OBJETIVO */}
		        <div className="card-metric" id="card-metric-peso-obj" role="button" tabIndex={0} aria-label={t("Seleccionar peso objetivo", "Select goal weight")} onClick={() => abrir("obj")} onKeyDown={tecla("obj")}>
		          <div className="metric-top-row">
		            <div className="metric-icon-box">
		              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
		                <circle cx="12" cy="12" r="10" />
		                <circle cx="12" cy="12" r="6" />
		                <circle cx="12" cy="12" r="2" />
		              </svg>
		            </div>
		            <div className="metric-btn-edit">
		              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
		                <path d="M12 20h9" />
		                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
		              </svg>
		            </div>
		          </div>
		          <div className="metric-body">
		            <div className="metric-val-row">
		              <span className="metric-val-number" id="display-val-peso-obj">{pesoObj.toFixed(1)}</span>
		              <span className="metric-val-unit">kg</span>
		            </div>
		            <span className="metric-label">{t("Peso Objetivo", "Goal Weight")}</span>
		          </div>
		        </div>
		      </section>
		      {/* ── PREVIEW DE COMPOSICIÓN & BMI ESTIMADO ── */}
		      <section className="card-summary-preview" id="card-summary-preview">
		        <div className="summary-header">
		          <div className="summary-title">
		            <span className="summary-dot" />
		            <span>{t("Diagnóstico de Perfil", "Calculated Profile")}</span>
		          </div>
		          <span className="bmi-pill" id="display-bmi-badge" style={imc ? { color: imc.color, borderColor: imc.color, background: imc.bg } : undefined}>
						{imc ? `BMI: ${imc.valor.toFixed(1)} · ${imc.categoria}` : "BMI: --"}
					</span>
		        </div>
		        <div className="summary-stats-row">
		          <div className="stat-item">
		            <span className="stat-label">{t("Enfoque", "Objective Focus")}</span>
		            <span className="stat-val" id="display-enfoque-text">{enfoque}</span>
		          </div>
		          <div className="stat-item" style={{ textAlign: "right" }}>
		            <span className="stat-label">{t("Progresión", "Recommended Pace")}</span>
		            <span className="stat-val" id="display-ritmo-text">{ritmo}</span>
		          </div>
		        </div>
		      </section>
		      {/* ── BOTÓN DE ACCIÓN PRINCIPAL ── */}
		      <button type="button" className="btn-submit-primary" id="btn-submit-datos" disabled={guardando} onClick={guardar}>
		        <span id="btn-submit-text">{guardando ? t("Guardando...", "Saving...") : t("Guardar y Continuar", "Save and Continue")}</span>
		        {guardando && <span className="spinner-inline" />}
		        <svg id="btn-submit-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" style={{ display: guardando ? "none" : "block" }}>
		          <path d="M5 12h14" />
		          <path d="m12 5 7 7-7 7" />
		        </svg>
		      </button>
		      {/* ── EXPLICACIÓN TRANSPARENTE ── */}
		      <section className="card-info-copy">
		        <h2 className="info-copy-title">
		          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style={{ width: "17px", height: "17px", color: "var(--accent)" }}>
		            <circle cx="12" cy="12" r="10" />
		            <line x1="12" x2="12" y1="16" y2="12" />
		            <line x1="12" x2="12.01" y1="8" y2="8" />
		          </svg>
		          {t("¿Para qué sirven estos datos?", "How we use your metrics")}
		        </h2>
		        <p className="info-copy-desc">
		          {t("No buscamos perfección, sino un punto de partida realista. Tu peso, altura y edad permiten que la IA calibre los descansos, la intensidad del entrenamiento y el balance calórico para evitar planes genéricos.", "We don't look for perfection, but a realistic starting point. Height and weight allow the AI to adapt rep schemes, training volume, and caloric targets without extremes.")}
		        </p>
		        <div className="info-tip-box">
		          <div className="info-tip-icon">
		            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
		              <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
		            </svg>
		          </div>
		          <span className="info-tip-text">
		            {t("Podrás reajustar tus métricas en cualquier momento desde tu Configuración de Perfil.", "Tip: You can always fine-tune or update these values anytime from your Profile Settings.")}
		          </span>
		        </div>
		      </section>
		    </div>
		    <DrumPicker config={drum} onClose={() => setDrum(null)} />
		</div>
	);
}
