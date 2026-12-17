import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useT } from "../../i18n";
import { supabase } from "../../lib/supabase";
import { useSession } from "../../store/session";
import { dialogs } from "../../ui/Dialogs";
import { LangSwitch } from "../../ui/LangSwitch";
import "./login.css";

// Portado de loginGoogle.html: inicio de sesión con Google (Supabase OAuth).
// Al volver de Google, Supabase deja la sesión en la URL; el store la lee y se redirige a Inicio o a Bienvenida.
export default function Login() {
	const t = useT();
	const navigate = useNavigate();
	const { estado, cargar } = useSession();
	const [conectando, setConectando] = useState(false);

	useEffect(() => {
		const q = new URLSearchParams(location.search);
		const h = new URLSearchParams(location.hash.replace(/^#/, ""));
		const err = q.get("error_description") || h.get("error_description") || q.get("error");
		if (err) dialogs.alert({ iconType: "error", title: t("Error de autenticación", "Authentication error"), desc: decodeURIComponent(err) });
		cargar(true);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	useEffect(() => {
		if (estado === "listo") navigate("/", { replace: true });
		else if (estado === "sin-datos") navigate("/bienvenida", { replace: true });
	}, [estado, navigate]);

	const loginGoogle = async () => {
		setConectando(true);
		try {
			const { data, error } = await supabase.auth.signInWithOAuth({
				provider: "google",
				options: { redirectTo: `${location.origin}${import.meta.env.BASE_URL}login` },
			});
			if (error) throw error;
			if (data?.url) location.href = data.url;
			else throw new Error(t("No se pudo generar la URL de autenticación.", "Could not create the sign-in URL."));
		} catch (e) {
			console.error("Error al iniciar sesión con Google:", e);
			await dialogs.alert({
				iconType: "error",
				title: t("Error al iniciar sesión", "Login Error"),
				desc: (e as Error).message || t("Ocurrió un inconveniente al conectar con Google.", "Could not connect to Google."),
			});
			setConectando(false);
		}
	};

	return (
		<div className="pg-login">
		    <div className="ambient-glow-top" />
		    <div className="app-container">
		      {/* ── CABECERA BRAND ── */}
		      <header className="brand-header">
		        <div className="brand-logo-wrap"><img src="/Icons/2.png" alt="TrAIner" className="brand-logo-img" /></div>
		        <div className="brand-title-wrap">
		          <h1 className="brand-title">
		            Personal Tr
		            <span>AI</span>
		            ner
		          </h1>
		          <p className="brand-subtitle">
		            {t("Entrenamiento simple, inteligente y móvil", "Simple, clear, mobile-first training")}
		          </p>
		        </div>
		        <LangSwitch style={{ marginLeft: "auto" }} />
		      </header>
		      {/* ── CARD DE ACCIÓN DE LOGIN ── */}
		      <section className="card-login" aria-label={t("Inicio de sesión", "Sign in")}>
		        <div className="login-head">
		          <h2 className="login-title">{t("Inicia sesión con Google", "Sign in with Google")}</h2>
		          <p className="login-desc">
		            {t("Accede a tus rutinas de entrenamiento, seguimiento de cargas y plan alimentario en segundos, sin contraseñas ni fricción.", "Access your training routines, progress tracking, and personalized diet plan in seconds without passwords.")}
		          </p>
		        </div>
		        {/* Beneficios clave */}
		        <div className="benefits-list" aria-label="Beneficios de TrAIner">
		          <div className="benefit-item">
		            <div className="benefit-icon">
		              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="20 6 9 17 4 12" /></svg>
		            </div>
		            <span>
		              {t("Rutinas estructuradas y repetibles con IA", "Build consistent and repeatable routines")}
		            </span>
		          </div>
		          <div className="benefit-item">
		            <div className="benefit-icon">
		              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="20 6 9 17 4 12" /></svg>
		            </div>
		            <span>
		              {t("Registro rápido de series, reps y cargas", "Track sets, reps, and weights easily")}
		            </span>
		          </div>
		          <div className="benefit-item">
		            <div className="benefit-icon">
		              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><polyline points="20 6 9 17 4 12" /></svg>
		            </div>
		            <span>
		              {t("Progresión gradual adaptada a tu perfil", "Gradual and sustainable progression")}
		            </span>
		          </div>
		        </div>
		        {/* Botón de Google OAuth */}
		        <button id="boton_google" className="btn-google" type="button" aria-label={t("Continuar con Google", "Continue with Google")} disabled={conectando} onClick={loginGoogle}>
					{conectando && <span className="spinner-google" />}
		          <svg className="google-svg" viewBox="0 0 48 48" focusable="false" aria-hidden="true">
		            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
		            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
		            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
		            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
		          </svg>
		          <span id="btn-google-text">{conectando ? t("Conectando con Google...", "Connecting to Google...") : t("Continuar con Google", "Continue with Google")}</span>
		        </button>
		        <p className="fine-notice">
		          {t("Al continuar, se iniciará la autenticación oficial de Google. No pedimos ni almacenamos tu contraseña.", "By continuing, you start Google OAuth. We never request or store your password.")}
		        </p>
		      </section>
		      {/* ── CARD DE TRANSPARENCIA Y PRIVACIDAD ── */}
		      <section className="card-info">
		        <h3 className="info-header">
		          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
		            <circle cx="12" cy="12" r="10" />
		            <line x1="12" y1="16" x2="12" y2="12" />
		            <line x1="12" y1="8" x2="12.01" y2="8" />
		          </svg>
		          {t("¿Por qué iniciar con Google?", "Why Google sign-in?")}
		        </h3>
		        <p className="info-text">
		          {t("Garantiza que tus rutinas, métricas corporales y registros de entrenamiento se sincronicen de manera segura y privada en todos tus dispositivos, sin riesgo de pérdida.", "Google authentication ensures that your routines, personal metrics, and progress logs are securely synchronized to your profile across all your devices.")}
		        </p>
		        <div className="info-security-pill">
		          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>
		          <span>
		            {t("Cifrado SSL y autenticado con Supabase OAuth", "SSL encrypted & authenticated via Supabase OAuth")}
		          </span>
		        </div>
		      </section>
		      {/* Regresar al inicio */}
		      <a className="btn-back-home" href="/indice_renovado.html">
		        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="m15 18-6-6 6-6" /></svg>
		        {t("Volver al inicio", "Back to Home")}
		      </a>
		    </div>
				</div>
	);
}
