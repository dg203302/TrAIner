import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { useT } from "../i18n";
import { cargarScript } from "../lib/legado";
import { useSession } from "../store/session";
import "./shell.css";

// Marco común de las pantallas de la app: sidebar en escritorio, barra inferior en móvil
// (un círculo con la sección actual que se abre al tocarlo) y el header de cada pantalla (AppHeader).

interface Seccion {
	to: string;
	es: string;
	en: string;
	icon: ReactNode;
}

const SECCIONES: Seccion[] = [
	{
		to: "/", es: "Inicio", en: "Home",
		icon: (
			<svg viewBox="0 0 24 24">
				<rect x="3" y="3" width="7" height="7" rx="2" />
				<rect x="14" y="3" width="7" height="7" rx="2" />
				<rect x="14" y="14" width="7" height="7" rx="2" />
				<rect x="3" y="14" width="7" height="7" rx="2" />
			</svg>
		),
	},
	{
		to: "/calendario", es: "Calendario", en: "Calendar",
		icon: (
			<svg viewBox="0 0 24 24">
				<rect x="3" y="4" width="18" height="18" rx="3" ry="3" />
				<line x1="16" y1="2" x2="16" y2="6" />
				<line x1="8" y1="2" x2="8" y2="6" />
				<line x1="3" y1="10" x2="21" y2="10" />
			</svg>
		),
	},
	{
		to: "/entreno", es: "Plan de Entreno", en: "Workout Plan",
		icon: (
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
				<path d="m6.5 6.5 11 11" />
				<path d="m21 21-1-1" />
				<path d="m3 3 1 1" />
				<path d="m18 22 4-4" />
				<path d="m2 6 4-4" />
				<path d="m3 10 7-7" />
				<path d="m14 21 7-7" />
			</svg>
		),
	},
	{
		to: "/alimentacion", es: "Alimentación", en: "Nutrition",
		icon: (
			<svg viewBox="0 0 24 24">
				<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2" />
				<path d="M7 2v20" />
				<path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7" />
			</svg>
		),
	},
	{
		to: "/chat", es: "Chat", en: "Chat",
		icon: (
			<svg viewBox="0 0 24 24">
				<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
			</svg>
		),
	},
];

const seccionActual = (path: string) => SECCIONES.find((s) => (s.to === "/" ? path === "/" : path.startsWith(s.to)));

export function AppShell() {
	const t = useT();
	const { pathname } = useLocation();
	const { nombre, avatar } = useSession();
	const [abierta, setAbierta] = useState(false);
	const navRef = useRef<HTMLElement>(null);
	const fabRef = useRef<HTMLButtonElement>(null);
	const actual = seccionActual(pathname);

	// Al cambiar de pantalla: barra cerrada y scroll arriba.
	useEffect(() => {
		setAbierta(false);
		window.scrollTo(0, 0);
	}, [pathname]);

	// Cerrar la barra al tocar fuera (sin activar lo de abajo), con Escape o al scrollear.
	useEffect(() => {
		if (!abierta) return;
		const y0 = window.scrollY;
		let tragar = false;
		const down = (e: PointerEvent) => {
			const n = e.target as Node;
			if (navRef.current?.contains(n) || fabRef.current?.contains(n)) return;
			setAbierta(false);
			tragar = true;
			setTimeout(() => (tragar = false), 600);
		};
		const click = (e: MouseEvent) => {
			if (!tragar) return;
			tragar = false;
			e.preventDefault();
			e.stopPropagation();
		};
		const key = (e: KeyboardEvent) => {
			if (e.key === "Escape") {
				setAbierta(false);
				fabRef.current?.focus({ preventScroll: true });
			}
		};
		const scroll = () => Math.abs(window.scrollY - y0) > 24 && setAbierta(false);
		document.addEventListener("pointerdown", down, true);
		document.addEventListener("click", click, true);
		document.addEventListener("keydown", key);
		window.addEventListener("scroll", scroll, { passive: true });
		return () => {
			document.removeEventListener("pointerdown", down, true);
			document.removeEventListener("click", click, true);
			document.removeEventListener("keydown", key);
			window.removeEventListener("scroll", scroll);
		};
	}, [abierta]);

	return (
		<div className={`pt-shell${abierta ? " pt-nav-open" : ""}`}>
			<aside className="desktop-sidebar">
				<div>
					<div className="desktop-sidebar-brand">
						<img src="/Icons/2.png" alt="TrAIner Logo" className="desktop-sidebar-logo" />
						<div>
							<div className="desktop-sidebar-title">TrAIner</div>
							<div className="desktop-sidebar-sub">Fitness &amp; Nutrition AI</div>
						</div>
						<span className="desktop-sidebar-tag">PRO</span>
					</div>
					<nav className="desktop-nav-menu">
						{SECCIONES.map((s) => (
							<NavLink key={s.to} to={s.to} end={s.to === "/"} className={({ isActive }) => `desktop-nav-link${isActive ? " is-active" : ""}`} aria-label={t(s.es, s.en)}>
								{s.icon}
								<span>{t(s.es, s.en)}</span>
							</NavLink>
						))}
					</nav>
				</div>
				<div className="desktop-sidebar-footer">
					<NavLink to="/perfil" className={({ isActive }) => `desktop-user-profile${isActive ? " is-active" : ""}`} title={t("Ajustes y Perfil", "Settings & Profile")}>
						<div className="desktop-user-avatar-wrap">
							<img src={avatar} alt={t("Foto de perfil", "Profile picture")} className="desktop-user-avatar" referrerPolicy="no-referrer" />
							<span className="desktop-user-dot" />
						</div>
						<div className="desktop-user-info">
							<span className="desktop-user-name">{nombre}</span>
							<span className="desktop-user-sub">{t("Configuración & Perfil", "Settings & Profile")}</span>
						</div>
					</NavLink>
				</div>
			</aside>

			<div className="desktop-main-wrap">
				<Outlet />
			</div>

			<nav className="bottom-nav" ref={navRef}>
				<div className="bottom-nav-inner">
					{SECCIONES.map((s) => (
						<NavLink key={s.to} to={s.to} end={s.to === "/"} className={({ isActive }) => `nav-item${isActive ? " is-active" : ""}`} aria-label={t(s.es, s.en)}>
							{s.icon}
						</NavLink>
					))}
				</div>
			</nav>
			<button
				ref={fabRef}
				type="button"
				className="bottom-nav pt-nav-fab"
				aria-expanded={abierta}
				aria-label={actual ? `${t("Navegación", "Navigation")}: ${t(actual.es, actual.en)}` : t("Abrir navegación", "Open navigation")}
				onClick={() => setAbierta(true)}
			>
				{actual?.icon ?? SECCIONES[0].icon}
			</button>
		</div>
	);
}

/** Campanita de novedades: reutiliza Scripts/ui_novedades.js (lista y detalle en hoja inferior, datos en /Datos/novedades.json). */
function Campanita() {
	const t = useT();
	const ref = useRef<HTMLButtonElement>(null);
	useEffect(() => {
		// Al cargar, el script marca la campanita si hay novedades sin leer; en cada header nuevo se vuelve a pedir.
		if (window.PTNovedades) window.PTNovedades.refresh();
		else cargarScript("/Scripts/ui_novedades.js?v=3").catch(() => {});
	}, []);
	return (
		<button
			ref={ref}
			type="button"
			className="header-btn pt-bell-btn"
			title={t("Novedades", "What's new")}
			aria-label={t("Novedades", "What's new")}
			aria-haspopup="dialog"
			onClick={() => window.PTNovedades?.open(ref.current!)}
		>
			<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
				<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
				<path d="M13.73 21a2 2 0 0 1-3.46 0" />
			</svg>
		</button>
	);
}

/** Header de cada pantalla (antes .app-header repetido en cada plantilla). */
export function AppHeader({ titulo, estado, extra }: { titulo: string; estado?: ReactNode; extra?: ReactNode }) {
	const t = useT();
	const { nombre, avatar } = useSession();
	return (
		<header className="app-header">
			<div className="header-title-wrap">
				<h1 className="header-title">{titulo}</h1>
				<div className="header-user-status">
					<span className="header-user-dot" />
					<span>{estado ?? nombre}</span>
				</div>
			</div>
			<div className="header-actions">
				{extra}
				<Campanita />
				<Link to="/perfil" className="header-btn header-avatar-btn" aria-label={t("Perfil de Usuario y Configuración", "User Profile and Settings")} title={t("Perfil de Usuario", "User Profile")}>
					<img src={avatar} alt={t("Foto de perfil", "Profile picture")} className="header-avatar-img" referrerPolicy="no-referrer" />
				</Link>
			</div>
		</header>
	);
}
