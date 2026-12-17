import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useT } from "./i18n";
import { useSession } from "./store/session";
import { AppShell } from "./shell/Shell";
import { DialogHost } from "./ui/Dialogs";

// Cada pantalla se carga por separado: entrar a Inicio no descarga el CSS/JS de Entreno.
const Login = lazy(() => import("./pages/Login/Login"));
const Bienvenida = lazy(() => import("./pages/Bienvenida/Bienvenida"));
const Perfil = lazy(() => import("./pages/Perfil/Perfil"));
const Inicio = lazy(() => import("./pages/Inicio/Inicio"));
const Entreno = lazy(() => import("./pages/Entreno/Entreno"));
const Alimentacion = lazy(() => import("./pages/Alimentacion/Alimentacion"));
const Calendario = lazy(() => import("./pages/Calendario/Calendario"));
const Chat = lazy(() => import("./pages/Chat/Chat"));

export function Cargando({ texto }: { texto?: string }) {
	const t = useT();
	return (
		<div className="pt-boot" aria-label={t("Cargando contenido", "Loading content")}>
			<div className="pt-boot-ring" />
			<div className="pt-boot-name">TrAIner</div>
			<div className="pt-boot-sub">{texto ?? t("Cargando...", "Loading...")}</div>
		</div>
	);
}

/** Pide sesión (y, si corresponde, datos corporales cargados) antes de mostrar la pantalla. */
function Protegida({ children, requiereDatos = true }: { children: ReactNode; requiereDatos?: boolean }) {
	const t = useT();
	const { estado, error, cargar } = useSession();
	const { pathname } = useLocation();

	useEffect(() => {
		cargar();
	}, [cargar]);

	if (estado === "idle" || estado === "cargando") return <Cargando texto={t("Sincronizando tu perfil...", "Syncing your profile...")} />;
	if (estado === "sin-sesion") return <Navigate to="/login" replace state={{ desde: pathname }} />;
	if (estado === "sin-datos" && requiereDatos) return <Navigate to="/bienvenida" replace />;
	if (estado === "error")
		return (
			<div className="pt-boot">
				<div className="pt-boot-name">{t("Aviso de conexión", "Connection note")}</div>
				<div className="pt-boot-sub">{error}</div>
				<button type="button" className="pt-lang-btn is-active" onClick={() => cargar(true)}>
					{t("Reintentar", "Retry")}
				</button>
			</div>
		);
	return <>{children}</>;
}

export default function App() {
	return (
		<>
			<Suspense fallback={<Cargando />}>
				<Routes>
					<Route path="/login" element={<Login />} />
					<Route path="/bienvenida" element={<Protegida requiereDatos={false}><Bienvenida /></Protegida>} />
					<Route element={<Protegida><AppShell /></Protegida>}>
						<Route index element={<Inicio />} />
						<Route path="calendario" element={<Calendario />} />
						<Route path="entreno" element={<Entreno />} />
						<Route path="alimentacion" element={<Alimentacion />} />
						<Route path="chat" element={<Chat />} />
						<Route path="perfil" element={<Perfil />} />
					</Route>
					<Route path="*" element={<Navigate to="/" replace />} />
				</Routes>
			</Suspense>
			<DialogHost />
		</>
	);
}
