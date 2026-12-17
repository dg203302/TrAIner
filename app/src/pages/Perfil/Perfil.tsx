import { useState, type KeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "../../i18n";
import { edge, supabase, TABLA_DATOS } from "../../lib/supabase";
import { LS, lsGet, lsSet } from "../../lib/ls";
import { imcInfo } from "../../lib/salud";
import { useSession, type Perfil as PerfilT } from "../../store/session";
import { AppHeader } from "../../shell/Shell";
import { dialogs } from "../../ui/Dialogs";
import { DrumPicker, drumAltura, drumNacimiento, drumPeso, type DrumConfig } from "../../ui/DrumPicker";
import { FondoSwitch, GlassSwitch, glassActivo } from "../../ui/Glass";
import { LangSwitch } from "../../ui/LangSwitch";
import "./perfil.css";

// Portado de config.html: perfil, métricas corporales editables, apariencia, idioma y cuenta.
export default function Perfil() {
	const t = useT();
	const navigate = useNavigate();
	const { user, nombre, avatar, perfil, setPerfil } = useSession();
	const [drum, setDrum] = useState<DrumConfig | null>(null);
	const glassOn = glassActivo();
	const imc = perfil ? imcInfo(perfil.peso, perfil.altura, t) : null;

	// Guarda en Supabase y en la edge function, igual que subirCambiosPerfil() de la plantilla.
	const guardar = async (cambios: Partial<PerfilT>) => {
		if (!perfil) return;
		const nuevo = { ...perfil, ...cambios };
		setPerfil(nuevo);
		const userId = user?.id || lsGet(LS.id);
		if (!userId) return;
		const { error } = await supabase
			.from(TABLA_DATOS)
			.update({ Altura: nuevo.altura, Edad: nuevo.edad, Peso: nuevo.peso, Peso_Obj: nuevo.pesoObj })
			.eq("ID_user", userId);
		if (error) console.warn("Sync Supabase:", error.message);
		try {
			await edge("/cargar_cambios_perfil", {
				id_usuario: userId,
				altura_usuario: String(nuevo.altura),
				edad_usuario: String(nuevo.edad),
				peso_usuario: String(nuevo.peso),
				peso_objetivo_usuario: String(nuevo.pesoObj),
			});
		} catch (e) {
			console.warn("Llamada /cargar_cambios_perfil:", e);
		}
		dialogs.toast(t("Cambios guardados", "Changes saved"));
	};

	const abrir = (cual: "altura" | "edad" | "peso" | "obj") => {
		if (!perfil) return;
		if (cual === "altura")
			setDrum(drumAltura({
				title: t("Altura", "Height"), subtitle: t("Ajusta tu estatura", "Adjust your height"), unit: t("Centímetros", "Centimeters"),
				actual: perfil.altura, etiqueta: t("Seleccionado", "Selected"), onSave: (altura) => guardar({ altura }),
			}));
		else if (cual === "edad")
			setDrum(drumNacimiento({
				title: t("Edad", "Age"), subtitle: t("Selecciona tu fecha de nacimiento", "Select your date of birth"), unit: t("Día · Mes · Año", "Day · Month · Year"),
				edad: perfil.edad, fecha: lsGet(LS.nacimiento), anios: (n) => `${n} ${t("años", "yrs")}`,
				onSave: (edad, fecha) => {
					lsSet(LS.nacimiento, fecha);
					return guardar({ edad });
				},
			}));
		else if (cual === "peso")
			setDrum(drumPeso({
				title: t("Peso Actual", "Current Weight"), subtitle: t("Añadir nuevo registro", "Add a new entry"), unit: t("Kilos", "Kilograms"),
				actual: perfil.peso, etiqueta: t("Seleccionado", "Selected"), onSave: (peso) => guardar({ peso }),
			}));
		else
			setDrum(drumPeso({
				title: t("Peso Objetivo", "Target Weight"), subtitle: t("Establece tu meta de peso", "Set your weight goal"), unit: t("Kilos", "Kilograms"),
				actual: perfil.pesoObj, etiqueta: t("Meta", "Target"), onSave: (pesoObj) => guardar({ pesoObj }),
			}));
	};
	const tecla = (cual: Parameters<typeof abrir>[0]) => (e: KeyboardEvent) => {
		if (e.key === "Enter" || e.key === " ") {
			e.preventDefault();
			abrir(cual);
		}
	};

	const salir = async () => {
		await useSession.getState().cerrarSesion();
		navigate("/login", { replace: true });
	};

	const cerrarSesion = async () => {
		const ok = await dialogs.confirm({
			title: t("¿Cerrar sesión?", "Log out?"),
			desc: t("Tendrás que volver a iniciar sesión para ver tus planes y progreso.", "You'll need to sign in again to see your plans and progress."),
			iconType: "info",
			confirmText: t("Sí, cerrar sesión", "Yes, log out"),
		});
		if (ok) await salir();
	};

	const eliminarCuenta = async () => {
		const ok = await dialogs.confirm({
			title: t("¿Eliminar cuenta?", "Delete account?"),
			desc: t(
				"Esta acción no se puede deshacer. Se borrarán permanentemente todos tus datos personales, rutinas e historial.",
				"This can't be undone. All your personal data, routines and history will be permanently deleted.",
			),
			iconType: "delete",
			isDanger: true,
			confirmText: t("Sí, eliminar cuenta", "Yes, delete account"),
		});
		if (!ok) return;
		try {
			await edge("/eliminar_cuenta_perfil", { id_usuario: user?.id || lsGet(LS.id) });
			dialogs.toast(t("Cuenta eliminada correctamente", "Account deleted"));
			setTimeout(salir, 1200);
		} catch {
			await dialogs.alert({
				iconType: "delete",
				title: t("Error al eliminar", "Couldn't delete"),
				desc: t("No se pudo eliminar la cuenta en este momento. Inténtalo nuevamente más tarde.", "The account couldn't be deleted right now. Please try again later."),
			});
		}
	};

	return (
		<div className="pg-perfil">
			<div className="app-container">
				<AppHeader
					titulo={t("Perfil", "Profile")}
					extra={
						<button type="button" className="header-btn" id="btn-quick-logout" aria-label={t("Cerrar sesión", "Log out")} title={t("Cerrar sesión", "Log out")} onClick={cerrarSesion}>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: "19px", height: "19px" }}>
                <path d="m16 17 5-5-5-5" />
                <path d="M21 12H9" />
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              </svg>
						</button>
					}
				/>
				<main className="page-content" id="page-content">
          {/* 1. HERO CARD DEL USUARIO */}
          <section className="card-profile-hero">
            <div className="profile-avatar-wrap">
              <img id="profile-hero-avatar" src={avatar} alt={t("Avatar usuario", "User avatar")} referrerPolicy="no-referrer" className="profile-avatar-large" />
              <span className="profile-badge-online" />
            </div>
            <div className="profile-hero-info">
              <h2 className="profile-name" id="profile-hero-name">{nombre}</h2>
              <p className="profile-email" id="profile-hero-email">{user?.email || lsGet(LS.email) || "usuario@trainer.ai"}</p>
              <div className="profile-tags-row">
                <span className="profile-pill-badge">{t("Atleta TrAIner", "TrAIner Athlete")}</span>
                <span className="profile-pill-badge bmi-pill" id="bmi-badge-display">{imc ? `BMI: ${imc.valor.toFixed(1)} · ${imc.categoria}` : "BMI: --"}</span>
              </div>
            </div>
          </section>
          {/* 2. MÉTRICAS FÍSICAS EDITABLES (4 tarjetas en 2x2) */}
          <section className="section-container">
            <span className="section-header-title">{t("Métricas Corporales", "Body Metrics")}</span>
            <div className="metrics-grid-2x2">
              {/* Tarjeta: Altura */}
              <div className="card-metric-editable" id="card-edit-altura" role="button" tabIndex={0} aria-label={t("Editar altura", "Edit height")} onClick={() => abrir("altura")} onKeyDown={tecla("altura")}>
                <div className="metric-card-top">
                  <div className="metric-card-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path d="M21 3v18" />
                      <path d="M3 21h18" />
                      <path d="m3 3 18 18" />
                    </svg>
                  </div>
                  <div className="metric-btn-edit">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></svg>
                  </div>
                </div>
                <div className="metric-card-body">
                  <div className="metric-card-val-wrap">
                    <span className="metric-card-number" id="val-altura">{perfil?.altura ?? "--"}</span>
                    <span className="metric-card-unit">cm</span>
                  </div>
                  <span className="metric-card-label">{t("Altura", "Height")}</span>
                </div>
              </div>
              {/* Tarjeta: Edad */}
              <div className="card-metric-editable" id="card-edit-edad" role="button" tabIndex={0} aria-label={t("Editar edad", "Edit age")} onClick={() => abrir("edad")} onKeyDown={tecla("edad")}>
                <div className="metric-card-top">
                  <div className="metric-card-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                  </div>
                  <div className="metric-btn-edit">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></svg>
                  </div>
                </div>
                <div className="metric-card-body">
                  <div className="metric-card-val-wrap">
                    <span className="metric-card-number" id="val-edad">{perfil?.edad ?? "--"}</span>
                    <span className="metric-card-unit">{t("años", "yrs")}</span>
                  </div>
                  <span className="metric-card-label">{t("Edad", "Age")}</span>
                </div>
              </div>
              {/* Tarjeta: Peso Actual */}
              <div className="card-metric-editable" id="card-edit-peso" role="button" tabIndex={0} aria-label={t("Editar peso actual", "Edit current weight")} onClick={() => abrir("peso")} onKeyDown={tecla("peso")}>
                <div className="metric-card-top">
                  <div className="metric-card-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v5l3 3" />
                    </svg>
                  </div>
                  <div className="metric-btn-edit">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></svg>
                  </div>
                </div>
                <div className="metric-card-body">
                  <div className="metric-card-val-wrap">
                    <span className="metric-card-number" id="val-peso">{perfil?.peso ?? "--"}</span>
                    <span className="metric-card-unit">kg</span>
                  </div>
                  <span className="metric-card-label">{t("Peso Actual", "Current Weight")}</span>
                </div>
              </div>
              {/* Tarjeta: Peso Objetivo */}
              <div className="card-metric-editable" id="card-edit-peso-obj" role="button" tabIndex={0} aria-label={t("Editar peso objetivo", "Edit goal weight")} onClick={() => abrir("obj")} onKeyDown={tecla("obj")}>
                <div className="metric-card-top">
                  <div className="metric-card-icon">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                      <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                      <line x1="4" y1="22" x2="4" y2="15" />
                    </svg>
                  </div>
                  <div className="metric-btn-edit">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></svg>
                  </div>
                </div>
                <div className="metric-card-body">
                  <div className="metric-card-val-wrap">
                    <span className="metric-card-number" id="val-peso-obj">{perfil?.pesoObj ?? "--"}</span>
                    <span className="metric-card-unit">kg</span>
                  </div>
                  <span className="metric-card-label">{t("Peso Objetivo", "Target Weight")}</span>
                </div>
              </div>
            </div>
          </section>
          {/* APARIENCIA (modo Glass) */}
          <section className="section-container" id="seccion-apariencia">
            <span className="section-header-title">{t("Apariencia", "Appearance")}</span>
            <div className="card-danger-zone" style={{ gap: "16px" }}>
              <div style={{ display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: "14px" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: "0" }}>
                  <span style={{ fontSize: "14.5px", fontWeight: "700", color: "#ffffff" }}>{t("Estilo de la interfaz", "Interface style")}</span>
                  <span style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                    {t("Glass: paneles translúcidos y efectos líquidos", "Glass: translucent panels and liquid effects")}
                  </span>
                </div>
                <GlassSwitch />
              </div>
              {glassOn && <div style={{ display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: "14px", paddingTop: "14px", borderTop: "1px solid rgba(255, 255, 255, 0.08)" }}>
                <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: "0" }}>
                  <span style={{ fontSize: "14.5px", fontWeight: "700", color: "#ffffff" }}>{t("Fondo animado", "Animated background")}</span>
                  <span style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                    {t("Desactivalo para ahorrar batería", "Turn it off to save battery")}
                  </span>
                </div>
                <FondoSwitch />
              </div>}
            </div>
          </section>
          {/* IDIOMA */}
          <section className="section-container">
            <span className="section-header-title">{t("Idioma", "Language")}</span>
            <div className="card-danger-zone" style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: "14px" }}>
              <div style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: "0" }}>
                <span style={{ fontSize: "14.5px", fontWeight: "700", color: "#ffffff" }}>{t("Idioma de la interfaz", "Interface language")}</span>
                <span style={{ fontSize: "12.5px", color: "var(--text-secondary)" }}>
                  {t("Elegí cómo se muestra TrAIner", "Choose how TrAIner is displayed")}
                </span>
              </div>
              <LangSwitch />
            </div>
          </section>
          {/* 4. ZONA DE SEGURIDAD Y CUENTA */}
          <section className="section-container">
            <span className="section-header-title">{t("Cuenta y Sesión", "Account & Session")}</span>
            <div className="card-danger-zone card-account-actions">
              {/* Botón de Cerrar Sesión */}
              <button type="button" className="btn-action-full btn-logout" id="btn-logout" aria-label={t("Cerrar sesión", "Log out")} onClick={cerrarSesion}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: "18px", height: "18px" }}>
                  <path d="m16 17 5-5-5-5" />
                  <path d="M21 12H9" />
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                </svg>
                <span>{t("Cerrar Sesión", "Log out")}</span>
              </button>
              {/* Botón de Eliminar Cuenta */}
              <button type="button" className="btn-action-full btn-delete-account" id="btn-delete-account" onClick={eliminarCuenta}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: "18px", height: "18px" }}>
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  <line x1="10" y1="11" x2="10" y2="17" />
                  <line x1="14" y1="11" x2="14" y2="17" />
                </svg>
                <span>{t("Eliminar Cuenta", "Delete account")}</span>
              </button>
            </div>
          </section>
          {/* 5. CRÉDITOS */}
          <div className="app-credits-footer">
            <span>TrAIner © 2026</span>
            <a href="https://diegogarcia-dev.com.ar" target="_blank" rel="noopener noreferrer">Diego García</a>
          </div>
        </main>
			</div>
			<DrumPicker config={drum} onClose={() => setDrum(null)} />
		</div>
	);
}
