/* ui_scroll_chrome.js
   Al scrollear hacia abajo el header se compacta y la barra inferior se vuelve
   un círculo con la sección actual; al scrollear hacia arriba (o tocar el
   círculo) ambos vuelven a expandirse. Funciona en modo clásico y en Glass.

   El header cambia de alto pero compensa con margin-bottom, así el contenido
   de abajo no se mueve y el scroll no "salta" (evita bucles de anclaje). */
(function () {
	"use strict";
	if (window.PTScrollChrome) return;

	const CSS = `
html.pt-sc { overflow-anchor: none; }
html.pt-sc .app-header {
	transition: padding .3s cubic-bezier(.4,0,.2,1), margin-bottom .3s cubic-bezier(.4,0,.2,1), box-shadow .3s ease;
}
html.pt-sc .app-header .header-title {
	transition: font-size .3s cubic-bezier(.4,0,.2,1);
}
html.pt-sc .app-header .header-user-status {
	max-height: 22px; overflow: hidden;
	transition: max-height .3s cubic-bezier(.4,0,.2,1), margin-top .3s cubic-bezier(.4,0,.2,1), opacity .2s ease;
}
html.pt-sc .app-header .header-btn {
	transition: width .3s cubic-bezier(.4,0,.2,1), height .3s cubic-bezier(.4,0,.2,1), background-color .2s ease, transform .2s ease;
}
html.pt-sc .app-header.pt-hdr-compact {
	padding-top: calc(8px + env(safe-area-inset-top, 6px)) !important;
	padding-bottom: 8px !important;
	margin-bottom: var(--pt-hdr-d, 0px) !important;
}
html.pt-sc .app-header.pt-hdr-compact .header-title { font-size: 21px !important; }
html.pt-sc .app-header.pt-hdr-compact .header-user-status { max-height: 0; margin-top: 0; opacity: 0; }
html.pt-sc .app-header.pt-hdr-compact .header-btn { width: 36px !important; height: 36px !important; }
html.pt-sc .app-header.pt-hdr-measure,
html.pt-sc .app-header.pt-hdr-measure * { transition: none !important; }

html.pt-sc .bottom-nav {
	transition: width .38s cubic-bezier(.4,0,.2,1), padding .38s cubic-bezier(.4,0,.2,1), max-width .38s cubic-bezier(.4,0,.2,1);
}
html.pt-sc .bottom-nav .nav-item,
html.pt-sc .bottom-nav .pt-nav-fab {
	flex: none; overflow: hidden;
	transition: width .32s cubic-bezier(.4,0,.2,1), opacity .2s ease, transform .2s cubic-bezier(.4,0,.2,1);
}
html.pt-sc .bottom-nav .nav-item svg,
html.pt-sc .bottom-nav .pt-nav-fab svg { flex: none; }
html.pt-sc .bottom-nav .pt-nav-fab {
	display: flex; align-items: center; justify-content: center;
	width: 0; height: 48px; padding: 0; border: 0; border-radius: 50%;
	background: transparent; color: #fff; opacity: 0; pointer-events: none;
}
html.pt-sc .bottom-nav .pt-nav-fab svg { width: 22px; height: 22px; stroke: currentColor; stroke-width: 2.1; fill: none; }
html.pt-sc .bottom-nav.pt-nav-collapsed {
	width: 64px !important; max-width: 64px !important; padding: 0 !important; cursor: pointer;
}
html.pt-sc .bottom-nav.pt-nav-collapsed .bottom-nav-inner { justify-content: center; }
html.pt-sc .bottom-nav.pt-nav-collapsed .nav-item:not(.is-active) {
	width: 0 !important; opacity: 0; pointer-events: none;
}
html.pt-sc .bottom-nav.pt-nav-collapsed.pt-nav-noactive .pt-nav-fab { width: 48px; opacity: 1; }
html.pt-sc .bottom-nav.pt-nav-collapsed .nav-item.is-active { transform: scale(1.04); }
@media (prefers-reduced-motion: reduce) {
	html.pt-sc .app-header, html.pt-sc .app-header *,
	html.pt-sc .bottom-nav, html.pt-sc .bottom-nav * { transition: none !important; }
}`;

	const DOWN = 14;      // px acumulados hacia abajo para compactar
	const UP = 10;        // px acumulados hacia arriba para expandir
	const MIN_Y = 80;     // no compactar cerca del principio
	const TOP_Y = 24;     // siempre expandido arriba de todo
	const MIN_RANGE = 220; // recorrido mínimo de scroll para compactar

	let header = null, nav = null;
	let compact = false;
	let lastY = 0, acc = 0, scroller = null;

	function injectStyle() {
		if (document.getElementById("pt-scroll-chrome-css")) return;
		const st = document.createElement("style");
		st.id = "pt-scroll-chrome-css";
		st.textContent = CSS;
		document.head.appendChild(st);
	}

	/* Mide cuánto se achica el header para compensarlo con margin-bottom. */
	function measureHeader() {
		if (!header) return;
		const was = header.classList.contains("pt-hdr-compact");
		header.classList.add("pt-hdr-measure");
		header.classList.remove("pt-hdr-compact");
		const full = header.getBoundingClientRect().height;
		header.classList.add("pt-hdr-compact");
		header.style.setProperty("--pt-hdr-d", "0px");
		const small = header.getBoundingClientRect().height;
		header.style.setProperty("--pt-hdr-d", Math.max(0, full - small) + "px");
		if (!was) header.classList.remove("pt-hdr-compact");
		void header.offsetHeight;
		header.classList.remove("pt-hdr-measure");
	}

	function navVisible() {
		return !!nav && nav.getClientRects().length > 0;
	}

	function setCompact(on) {
		if (on === compact) return;
		compact = on;
		if (header) header.classList.toggle("pt-hdr-compact", on);
		if (nav && navVisible()) {
			nav.classList.toggle("pt-nav-collapsed", on);
		}
	}

	function scrollLocked() {
		const b = document.body;
		if (!b) return false;
		if (b.style.position === "fixed") return true;
		const ob = getComputedStyle(b).overflowY, oh = getComputedStyle(document.documentElement).overflowY;
		return ob === "hidden" || oh === "hidden";
	}

	function readY(target) {
		if (!target || target === document || target === document.documentElement || target === document.body) {
			return { y: window.scrollY || document.documentElement.scrollTop || 0, max: (document.scrollingElement || document.documentElement).scrollHeight - window.innerHeight, el: null };
		}
		return { y: target.scrollTop, max: target.scrollHeight - target.clientHeight, el: target };
	}

	function onScroll(e) {
		const t = e.target;
		// Solo el scroll que mueve la página (ventana o el contenedor que tiene al header).
		if (t !== document && t !== document.documentElement && t !== document.body) {
			if (!(t instanceof Element) || !header || !t.contains(header)) return;
		}
		const r = readY(t);
		const max = r.max, el = r.el;
		const y = Math.max(0, Math.min(r.y, max)); // ignora el rebote elástico de iOS
		if (el !== scroller) { scroller = el; lastY = y; acc = 0; return; }
		const dy = y - lastY;
		lastY = y;
		if (scrollLocked() || Math.abs(dy) > window.innerHeight * 0.9) { acc = 0; return; }
		if (y < TOP_Y) { acc = 0; setCompact(false); return; }
		if (max < MIN_RANGE) { acc = 0; setCompact(false); return; } // página corta: no vale la pena
		if ((dy > 0 && acc < 0) || (dy < 0 && acc > 0)) acc = 0;
		acc += dy;
		if (acc > DOWN && y > MIN_Y) { acc = 0; setCompact(true); }
		else if (acc < -UP) { acc = 0; setCompact(false); }
	}

	function setupNav() {
		nav = document.querySelector(".bottom-nav");
		if (!nav) return;
		const inner = nav.querySelector(".bottom-nav-inner") || nav;
		if (!nav.querySelector(".nav-item.is-active") && !inner.querySelector(".pt-nav-fab")) {
			const fab = document.createElement("span");
			fab.className = "pt-nav-fab";
			fab.setAttribute("aria-hidden", "true");
			fab.innerHTML = '<svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="2"></rect><rect x="14" y="3" width="7" height="7" rx="2"></rect><rect x="14" y="14" width="7" height="7" rx="2"></rect><rect x="3" y="14" width="7" height="7" rx="2"></rect></svg>';
			inner.insertBefore(fab, inner.firstChild);
			nav.classList.add("pt-nav-noactive");
		}
		// Tocar el círculo lo expande en vez de navegar.
		nav.addEventListener("click", (e) => {
			if (!nav.classList.contains("pt-nav-collapsed")) return;
			e.preventDefault();
			e.stopPropagation();
			acc = 0;
			setCompact(false);
		}, true);
	}

	function init() {
		header = document.querySelector(".app-header");
		setupNav();
		if (!header && !nav) return;
		injectStyle();
		document.documentElement.classList.add("pt-sc");
		lastY = window.scrollY || 0;
		requestAnimationFrame(measureHeader);
		if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureHeader).catch(() => {});
		let rt = 0;
		window.addEventListener("resize", () => { cancelAnimationFrame(rt); rt = requestAnimationFrame(measureHeader); }, { passive: true });
		document.addEventListener("scroll", onScroll, { capture: true, passive: true });
		window.PTScrollChrome.ready = true;
	}

	window.PTScrollChrome = {
		expand() { acc = 0; setCompact(false); },
		collapse() { setCompact(true); },
		remeasure: () => measureHeader(),
		ready: false,
	};

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
	else init();
})();
