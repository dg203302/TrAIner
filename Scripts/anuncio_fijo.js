/* Anuncio fijo (solo móvil).
   - Si en el header queda un hueco suficiente entre el título y los botones, el
     anuncio se muestra ahí (clase html.pt-ad-in-header).
   - Si no entra, queda como franja encima de la barra inferior.
   Trabaja sobre el contenedor .pt-ad-container que ya existe en la plantilla; no lo
   mueve en el DOM ni recarga el anuncio: solo cambia su posición y su escala. */
(() => {
	"use strict";

	const BANNER_W = 728;
	const BANNER_H = 90;
	const MIN_HEADER_W = 130; // ancho mínimo del hueco para mostrarlo en el header
	const GAP = 10;           // separación con el título y con los botones

	const init = () => {
		const box = document.querySelector(".pt-ad-container");
		const wrap = box?.querySelector(".pt-ad-slot-wrapper");
		if (!box || !wrap) return;

		const root = document.documentElement;
		const header = document.querySelector(".app-header");
		const titleWrap = header?.querySelector(".header-title-wrap");
		const title = header?.querySelector(".header-title");
		const actions = header?.querySelector(".header-actions");
		const mobileMq = window.matchMedia ? window.matchMedia("(max-width: 1023px)") : null;
		const isMobile = () => (mobileMq ? mobileMq.matches : window.innerWidth < 1024);

		const placeInHeader = () => {
			if (!header || !title || !actions) return false;
			const hr = header.getBoundingClientRect();
			// Ancho real del texto del título (el contenedor puede estirarse).
			const range = document.createRange();
			range.selectNodeContents(title);
			const tr = range.getBoundingClientRect();
			const ar = actions.getBoundingClientRect();
			const left = Math.ceil(tr.right) + GAP;
			const right = Math.floor(ar.left) - GAP;
			const w = right - left;
			if (w < MIN_HEADER_W || hr.height <= 0) return false;
			// El alto sale de la escala del banner; se limita al alto útil del header.
			const cs = getComputedStyle(header);
			const innerTop = hr.top + parseFloat(cs.paddingTop);
			const innerH = hr.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
			const maxW = Math.floor(innerH * BANNER_W / BANNER_H);
			const width = Math.min(w, maxW);
			const h = Math.round(BANNER_H * width / BANNER_W);
			root.style.setProperty("--pt-adh-left", Math.round(left + (w - width) / 2) + "px");
			root.style.setProperty("--pt-adh-w", width + "px");
			root.style.setProperty("--pt-adh-top", Math.round(innerTop + (innerH - h) / 2) + "px");
			return true;
		};

		const update = () => {
			if (!isMobile()) {
				document.body.classList.remove("has-fixed-ad");
				root.classList.remove("pt-ad-in-header");
				root.style.removeProperty("--pt-ad-h");
				root.style.removeProperty("--pt-adh-left");
				root.style.removeProperty("--pt-adh-w");
				root.style.removeProperty("--pt-adh-top");
				box.style.removeProperty("--pt-ad-scale");
				box.style.removeProperty("--pt-ad-slot-h");
				return;
			}
			document.body.classList.add("has-fixed-ad");
			const inHeader = placeInHeader();
			root.classList.toggle("pt-ad-in-header", inHeader);
			const w = wrap.clientWidth || box.clientWidth - 20 || 340;
			const scale = Math.min(1, w / BANNER_W);
			box.style.setProperty("--pt-ad-scale", scale.toFixed(4));
			box.style.setProperty("--pt-ad-slot-h", Math.round(BANNER_H * scale) + "px");
			// Alto real de la franja, para dejar ese espacio libre al final del contenido.
			const h = inHeader ? 0 : Math.ceil(box.getBoundingClientRect().height);
			root.style.setProperty("--pt-ad-h", h + "px");
		};

		let raf = 0;
		const schedule = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(update); };

		update();
		if (mobileMq) {
			if (mobileMq.addEventListener) mobileMq.addEventListener("change", schedule);
			else if (mobileMq.addListener) mobileMq.addListener(schedule);
		}
		if (typeof ResizeObserver === "function") {
			const ro = new ResizeObserver(schedule);
			ro.observe(wrap);
			if (header) ro.observe(header);
			if (titleWrap) ro.observe(titleWrap);
			if (actions) ro.observe(actions);
		}
		// El título cambia de texto al traducir; los botones del header se agregan después.
		if (header && typeof MutationObserver === "function") {
			new MutationObserver(schedule).observe(header, { childList: true, subtree: true, characterData: true });
		}
		if (document.fonts?.ready) document.fonts.ready.then(schedule).catch(() => {});
		window.addEventListener("resize", schedule, { passive: true });
		window.addEventListener("orientationchange", schedule, { passive: true });
	};

	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
	else init();
})();
