/* ui_scroll_chrome.js
   - El encabezado se muestra siempre compacto.
   - La barra inferior se muestra siempre como un círculo con la sección actual;
     al tocarlo se abre la barra completa para cambiar de sección. Se vuelve a
     cerrar al tocar fuera, con Escape o al scrollear.
   La animación usa solo transform y opacity (sin cambiar tamaños), así el
   navegador no recalcula el diseño ni regenera el vidrio en cada cuadro.
   Se carga sin defer en el <head> para que el header ya pinte compacto. */
(function () {
	"use strict";
	if (window.PTScrollChrome) return;

	const EASE_OUT = "cubic-bezier(.2,.9,.3,1)";
	const CSS = `
html .app-header {
	padding-top: calc(8px + env(safe-area-inset-top, 6px)) !important;
	padding-bottom: 8px !important;
}
html .app-header .header-title { font-size: 21px !important; }
html .app-header .header-user-status { display: none !important; }
html .app-header .header-btn { width: 36px !important; height: 36px !important; }

/* Barra completa y círculo flotante: solo en móvil (< 1024px). */
@media (max-width: 1023px) {
	html.pt-sc .bottom-nav:not(.pt-nav-fab) {
		opacity: 0;
		visibility: hidden;
		pointer-events: none;
		transform: translateX(-50%) translateY(10px) scale(.86) !important;
		transform-origin: 50% 100%;
		transition: opacity .16s ease, transform .2s ${EASE_OUT}, visibility 0s linear .2s;
	}
	html.pt-sc.pt-nav-open .bottom-nav:not(.pt-nav-fab) {
		opacity: 1;
		visibility: visible;
		pointer-events: auto;
		transform: translateX(-50%) !important;
		transition: opacity .16s ease, transform .26s ${EASE_OUT}, visibility 0s;
	}

	/* Círculo con la sección actual. */
	html.pt-sc .bottom-nav.pt-nav-fab {
		width: 64px !important;
		max-width: 64px !important;
		height: 64px !important;
		padding: 0 !important;
		color: #fff;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		transform: translateX(-50%) !important;
		transition: opacity .16s ease, transform .2s ${EASE_OUT}, visibility 0s;
	}
	html.pt-sc .bottom-nav.pt-nav-fab svg {
		width: 22px; height: 22px; flex: none;
		stroke: currentColor; stroke-width: 2.1; fill: none;
	}
	html.pt-sc .bottom-nav.pt-nav-fab:active { transform: translateX(-50%) scale(.92) !important; }
	html.pt-sc.pt-nav-open .bottom-nav.pt-nav-fab {
		opacity: 0;
		visibility: hidden;
		pointer-events: none;
		transform: translateX(-50%) scale(.7) !important;
		transition: opacity .12s ease, transform .2s ${EASE_OUT}, visibility 0s linear .2s;
	}
	html.pt-sc .bottom-nav.pt-nav-animating { will-change: transform, opacity; }
}

@media (prefers-reduced-motion: reduce) {
	html.pt-sc .bottom-nav { transition: none !important; }
}`;

	const GRID_ICON = '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="2"></rect><rect x="14" y="3" width="7" height="7" rx="2"></rect><rect x="14" y="14" width="7" height="7" rx="2"></rect><rect x="3" y="14" width="7" height="7" rx="2"></rect></svg>';
	const CLOSE_SCROLL = 24; // px de scroll que cierran la barra abierta

	// Estilos ya mismo (estamos en el <head>), antes del primer pintado.
	const st = document.createElement("style");
	st.id = "pt-scroll-chrome-css";
	st.textContent = CSS;
	(document.head || document.documentElement).appendChild(st);

	let nav = null, fab = null, open = false, openY = 0;
	const root = document.documentElement;

	function pulse(el) {
		if (!el) return;
		el.classList.add("pt-nav-animating");
		clearTimeout(el._ptAnim);
		el._ptAnim = setTimeout(() => el.classList.remove("pt-nav-animating"), 320);
	}

	function setOpen(on) {
		if (on === open) return;
		open = on;
		openY = window.scrollY || 0;
		pulse(nav); pulse(fab);
		root.classList.toggle("pt-nav-open", on);
		if (fab) fab.setAttribute("aria-expanded", on ? "true" : "false");
		if (on) {
			const first = nav.querySelector(".nav-item.is-active") || nav.querySelector(".nav-item");
			// Foco solo si se abrió con teclado, para no mostrar el anillo al tocar.
			if (first && fab && fab.matches(":focus-visible")) first.focus({ preventScroll: true });
		}
	}

	function buildFab() {
		const active = nav.querySelector(".nav-item.is-active");
		const b = document.createElement("button");
		b.type = "button";
		b.className = "bottom-nav pt-nav-fab";
		b.setAttribute("aria-expanded", "false");
		const label = active ? (active.getAttribute("aria-label") || "") : "";
		b.setAttribute("aria-label", label ? "Navegación: " + label : "Abrir navegación");
		b.setAttribute("data-i18n-en-aria-label", "Open navigation");
		const svg = active && active.querySelector("svg");
		b.innerHTML = svg ? svg.outerHTML : GRID_ICON;
		nav.after(b);
		return b;
	}

	function init() {
		nav = document.querySelector(".bottom-nav:not(.pt-nav-fab)");
		if (!nav || document.querySelector(".pt-nav-fab")) return;
		fab = buildFab();
		root.classList.add("pt-sc");

		fab.addEventListener("click", () => setOpen(true));

		// Tocar fuera de la barra solo la cierra: ese toque no activa lo que hay debajo.
		let swallowClick = false;
		document.addEventListener("pointerdown", (e) => {
			if (!open) return;
			if (nav.contains(e.target) || fab.contains(e.target)) return;
			setOpen(false);
			swallowClick = true;
			setTimeout(() => { swallowClick = false; }, 600);
		}, true);
		document.addEventListener("click", (e) => {
			if (!swallowClick) return;
			swallowClick = false;
			e.preventDefault();
			e.stopPropagation();
		}, true);
		document.addEventListener("keydown", (e) => {
			if (open && e.key === "Escape") { setOpen(false); fab.focus({ preventScroll: true }); }
		});
		window.addEventListener("scroll", () => {
			if (open && Math.abs((window.scrollY || 0) - openY) > CLOSE_SCROLL) setOpen(false);
		}, { passive: true });
		// Al volver con el botón "atrás" (bfcache) la barra debe estar cerrada.
		window.addEventListener("pageshow", () => setOpen(false));
		// Si el viewport pasa a escritorio (>= 1024px), cerrar el menú flotante móvil.
		if (window.matchMedia) {
			const deskMq = window.matchMedia("(min-width: 1024px)");
			const closeOnDesk = (e) => { if (e.matches) setOpen(false); };
			if (deskMq.addEventListener) deskMq.addEventListener("change", closeOnDesk);
			else if (deskMq.addListener) deskMq.addListener(closeOnDesk);
		}
	}

	window.PTScrollChrome = {
		open: () => setOpen(true),
		close: () => setOpen(false),
		get isOpen() { return open; },
	};

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
	else init();
})();
