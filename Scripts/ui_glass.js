/* Modo Glass de TrAIner (con WebGlassFX 0.5).
   - Se carga de forma síncrona en el <head> de cada pantalla de la app: pone html.pt-glass antes de pintar.
   - Solo en modo Glass descarga /Scripts/vendor/webglassfx-0.5.0 y /Styles/glass_mode.css.
   - Tarjetas: se detectan por su fondo oscuro y se vuelven vidrio (pt-gs) o vidrio interno (pt-gi).
   - Barra de navegación y botones del header: vidrio líquido con refracción (solo Chromium; si no, esmerilado).
   - <select>: glassSelect. Ventanas de PTBottomSheet: glassExpand (ver ui_bottom_sheet.js).
   - Fondo: glassBubbles con la paleta de TrAIner.
   - Selector en Configuración: cualquier elemento con [data-glass-switch].
   Expone window.PTGlass.
*/
(() => {
	"use strict";

	const KEY = "pt_estilo"; // "glass" | (vacío = clásico)
	const BG_KEY = "pt_glass_fondo"; // "0" = fondo quieto
	const VENDOR = "/Scripts/vendor/webglassfx-0.5.0/";
	const CSS_VER = "2";

	const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
	const write = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };

	// Preferencia del sistema de transparencia anterior (ya eliminado): se limpia una vez.
	if (read("ui_transparencia") !== null) write("ui_transparencia", null);

	const root = document.documentElement;
	const isOn = read(KEY) === "glass";
	const bgAnimated = read(BG_KEY) !== "0";
	const mq = (q) => { try { return window.matchMedia(q).matches; } catch { return false; } };

	const isEn = () => { try { return window.UIIdioma?.getIdioma?.() === "en"; } catch { return false; } };
	const T = (es, en) => (isEn() ? en : es);

	// ── 1. Antes de pintar: clase y recursos ──
	let libReady = Promise.resolve(null);
	if (isOn) {
		root.classList.add("pt-glass");
		const head = document.head || document.getElementsByTagName("head")[0];
		const addCss = (href, id) => {
			if (document.getElementById(id)) return;
			const l = document.createElement("link");
			l.rel = "stylesheet";
			l.href = href;
			l.id = id;
			head.appendChild(l);
		};
		addCss(VENDOR + "webglassfx.css", "webglassfx-styles-link");
		addCss("/Styles/glass_mode.css?v=" + CSS_VER, "pt-glass-mode-css");
		libReady = new Promise((resolve) => {
			if (window.WebGlassFX) return resolve(window.WebGlassFX);
			const s = document.createElement("script");
			s.src = VENDOR + "webglassfx.global.js";
			s.async = true;
			s.onload = () => {
				try { window.WebGlassFX?.configure?.({ injectStyles: false }); } catch { /* ignore */ }
				resolve(window.WebGlassFX || null);
			};
			s.onerror = () => resolve(null);
			head.appendChild(s);
		});
	}

	const lib = () => (isOn ? window.WebGlassFX || null : null);

	// ── 2. Opciones de vidrio compartidas ──
	const PANEL_GLASS = {
		preset: "dark",
		radius: 26,
		blur: 26,
		saturate: 170,
		tint: "rgb(16 18 26 / 0.62)",
		fallback: "rgb(18 20 28 / 0.96)",
		border: "rgb(255 255 255 / 0.14)",
		highlight: "rgb(255 255 255 / 0.24)",
		shadow: "0 30px 80px -20px rgb(0 0 0 / 0.75)",
	};
	const LIQUID_NAV = {
		preset: "dark",
		tint: "rgb(18 20 28 / 0.38)",
		fallback: "rgb(22 25 31 / 0.92)",
		border: "rgb(255 255 255 / 0.16)",
		highlight: "rgb(255 255 255 / 0.32)",
		shadow: "0 16px 36px -8px rgb(0 0 0 / 0.65)",
		liquid: { refraction: 0.55, aberration: 0.2, blur: 2 },
	};
	const LIQUID_BTN = {
		preset: "dark",
		tint: "rgb(255 255 255 / 0.06)",
		fallback: "rgb(24 26 31 / 0.95)",
		border: "rgb(255 255 255 / 0.18)",
		highlight: "rgb(255 255 255 / 0.4)",
		shadow: "0 6px 18px -6px rgb(0 0 0 / 0.6)",
		liquid: { refraction: 0.45, aberration: 0.15, bezel: 10, blur: 1 },
		animate: { highlight: true, press: 0.08 },
	};

	// ── 3. Detección de superficies (tarjetas) ──
	const parseColor = (s) => {
		const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/.exec(s || "");
		if (!m) return null;
		let a = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
		return { r: +m[1], g: +m[2], b: +m[3], a };
	};

	const SKIP_TAGS = new Set([
		"SCRIPT", "STYLE", "LINK", "META", "NOSCRIPT", "TEMPLATE", "BR", "HR",
		"IMG", "PICTURE", "VIDEO", "CANVAS", "IFRAME", "SVG", "INPUT", "TEXTAREA", "SELECT", "OPTION",
	]);
	// Lo que nunca se toca: fondo, overlays de carga y anuncios, y lo que ya maneja WebGlassFX.
	const EXCLUDE = [
		"#pt-glass-bg", "[class*='preloader']", "[id*='preloader']", "[class*='pt-ad']",
		"[data-no-glass]", ".wgfx-select", ".wgfx-expand__close", "[class*='skeleton']",
	].join(",");
	// Contenedores cuyo interior ya está "dentro del vidrio": lo de adentro es vidrio interno.
	// Hojas propias de las pantallas: en modo Glass son paneles flotantes (glass_mode.css).
	const SHEETS = ".modal-sheet-panel, .ios-drum-sheet, .custom-sheet-card, .glass-modal-card, .pt-resena-card";
	const GLASS_ROOTS = ".pt-gs, .wgfx, .app-header, .bottom-nav, .desktop-sidebar, " + SHEETS;

	// Barra superior, navegación, botones del header y hojas: tienen estilos propios en glass_mode.css.
	const CHROME = ".app-header, .bottom-nav, .bottom-nav-inner, .desktop-sidebar, .header-btn, " + SHEETS;

	const seen = new WeakSet();

	const classify = (el) => {
		if (seen.has(el)) return;
		seen.add(el);
		if (SKIP_TAGS.has(el.tagName) || el.namespaceURI !== "http://www.w3.org/1999/xhtml") return;
		if (el.matches(CHROME) || el.closest(EXCLUDE)) return;
		const cs = getComputedStyle(el);
		const c = parseColor(cs.backgroundColor);
		if (!c || c.a < 0.5) return;
		const max = Math.max(c.r, c.g, c.b);
		const min = Math.min(c.r, c.g, c.b);
		if (max > 64 || max - min > 26) return; // solo grises oscuros (no badges de color)

		const vw = window.innerWidth;
		const vh = window.innerHeight;
		const rect = el.getBoundingClientRect();
		const radius = parseFloat(cs.borderTopLeftRadius) || 0;
		const visible = rect.width > 0 && rect.height > 0;

		// Overlays de pantalla completa (modales, cargas): quedan como están.
		if (cs.position === "fixed" && visible && rect.width >= vw * 0.95 && rect.height >= vh * 0.9) return;

		// Envoltorios de página (fondo negro de toda la vista): se vuelven transparentes.
		if (visible && radius < 8 && rect.width >= vw * 0.6 && rect.height >= vh * 0.85) {
			el.classList.add("pt-gc");
			return;
		}
		if (!visible && radius < 6) return;

		const inGlass = el.parentElement && el.parentElement.closest(GLASS_ROOTS);
		if (inGlass) {
			el.classList.add(max < 22 ? "pt-gi-dark" : "pt-gi");
			// Borde de luz y brillo solo si el elemento no trae los suyos (no se pisan estados activos).
			if (cs.boxShadow === "none") el.classList.add("pt-gi-rim");
			if (cs.backgroundImage === "none" && radius >= 6) el.classList.add("pt-gi-sheen");
		} else {
			el.classList.add("pt-gs");
		}
	};

	const scan = (node) => {
		if (!(node instanceof Element)) return;
		classify(node);
		const all = node.getElementsByTagName("*");
		for (let i = 0; i < all.length; i++) classify(all[i]);
	};

	// ── 4. Componentes de WebGlassFX ──
	const glassed = new WeakSet();
	const glassOnce = (el, opts) => {
		const L = lib();
		if (!L || !el || glassed.has(el)) return null;
		glassed.add(el);
		try { return L.glass(el, opts); } catch (e) { console.warn("[PTGlass]", e); return null; }
	};

	const upgradeSelect = (sel) => {
		const L = lib();
		if (!L || glassed.has(sel) || sel.multiple || sel.closest("[data-no-glass]")) return;
		glassed.add(sel);
		// Nombre accesible: si el select no tiene etiqueta, se usa el título del modal o sección que lo contiene.
		if (!sel.getAttribute("aria-label") && !sel.getAttribute("aria-labelledby") && !(sel.labels && sel.labels.length)) {
			const box = sel.closest("[role='dialog'], dialog, .glass-modal-card, section, form");
			const heading = box && box.querySelector("h1, h2, h3, h4");
			const name = heading && heading.textContent.trim();
			if (name) sel.setAttribute("aria-label", name);
		}
		try {
			L.glassSelect(sel, {
				button: { tint: "rgb(255 255 255 / 0.06)", border: "rgb(255 255 255 / 0.16)", radius: 14 },
				// Sin refracción: el desenfoque fuerte evita que se lea lo que hay detrás de las opciones.
				popup: { preset: "dark", tint: "rgb(16 18 26 / 0.86)", blur: 24, radius: 16 },
			});
		} catch (e) { console.warn("[PTGlass] glassSelect", e); }
	};

	const upgradeComponents = (node) => {
		if (!(node instanceof Element)) return;
		const pick = (sel) => (node.matches(sel) ? [node] : []).concat(Array.from(node.querySelectorAll(sel)));
		pick(".bottom-nav").forEach((el) => glassOnce(el, { ...LIQUID_NAV, radius: 999 }));
		pick(".desktop-sidebar").forEach((el) => glassOnce(el, { preset: "dark", radius: 0, blur: 30, tint: "rgb(12 14 20 / 0.5)", border: "rgb(255 255 255 / 0.08)", highlight: "rgb(255 255 255 / 0.1)", shadow: "none" }));
		pick(".app-header").forEach((el) => glassOnce(el, { preset: "dark", radius: 0, blur: 28, tint: "rgb(10 12 18 / 0.45)", border: "transparent", highlight: "rgb(255 255 255 / 0.08)", shadow: "0 10px 30px -12px rgb(0 0 0 / 0.6)" }));
		pick(".header-btn").forEach((el) => glassOnce(el, { ...LIQUID_BTN, radius: 999 }));
		pick("select").forEach(upgradeSelect);
	};

	// ── 5. Fondo de burbujas ──
	let bubbles = null;
	const mountBackground = () => {
		const L = lib();
		if (document.getElementById("pt-glass-bg")) return;
		const bg = document.createElement("div");
		bg.id = "pt-glass-bg";
		bg.setAttribute("aria-hidden", "true");
		document.body.prepend(bg);
		if (!L || typeof L.glassBubbles !== "function") return; // queda el degradado de CSS
		try {
			const small = window.innerWidth < 768;
			bubbles = L.glassBubbles(bg, {
				// Solo celestes, en tonos del acento de TrAIner.
				palette: {
					background: ["#07121a", "#04080c"],
					colors: ["#9df3ff", "#6fe3ff", "#c4faff", "#47c6ff", "#7ad9ff"],
				},
				count: small ? 14 : 22,
				speed: 0.45,
				parallax: small ? 0.6 : 0.9,
				size: small ? 1.15 : 1,
			});
			if (!bgAnimated) bubbles.pause?.();
			document.addEventListener("visibilitychange", () => {
				if (!bubbles || !bgAnimated) return;
				if (document.hidden) bubbles.pause?.(); else bubbles.play?.();
			});
		} catch (e) { console.warn("[PTGlass] glassBubbles", e); }
	};

	// ── 6. Hojas flotantes: crecen desde el punto tocado (como glassExpand) ──
	// El último toque queda en variables de :root; glass_mode.css calcula con ellas el origen y la
	// inclinación de cada hoja. Se guarda en el pointerdown, antes de que la hoja se abra, para que el
	// estado inicial de la transición ya tenga el punto correcto.
	const trackTap = (e) => {
		const vw = window.innerWidth || 1;
		const vh = window.innerHeight || 1;
		root.style.setProperty("--pt-tap-x", `${Math.round(e.clientX)}px`);
		root.style.setProperty("--pt-tap-y", `${Math.round(e.clientY)}px`);
		root.style.setProperty("--pt-tap-u", ((e.clientX / vw) * 2 - 1).toFixed(3));
		root.style.setProperty("--pt-tap-v", ((e.clientY / vh) * 2 - 1).toFixed(3));
	};

	// ── 7. Arranque ──
	const start = async () => {
		document.addEventListener("pointerdown", trackTap, { capture: true, passive: true });
		scan(document.body);

		let pending = new Set();
		let timer = 0;
		const flush = () => {
			timer = 0;
			const nodes = pending;
			pending = new Set();
			nodes.forEach((n) => { if (n.isConnected) { scan(n); upgradeComponents(n); } });
		};
		new MutationObserver((records) => {
			for (const r of records) r.addedNodes.forEach((n) => { if (n.nodeType === 1) pending.add(n); });
			if (pending.size && !timer) timer = setTimeout(flush, 60);
		}).observe(document.body, { childList: true, subtree: true });

		const L = await libReady;
		mountBackground();
		if (L) {
			root.classList.add("pt-glass-lib");
			upgradeComponents(document.body);
		}
	};

	// ── 7. Selector en Configuración ──
	const injectSwitchStyles = () => {
		if (document.getElementById("pt-glass-switch-styles")) return;
		const st = document.createElement("style");
		st.id = "pt-glass-switch-styles";
		st.textContent = `
			.pt-style-switch { display: inline-flex; padding: 3px; gap: 2px; border-radius: 999px; background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.12); flex-shrink: 0; }
			.pt-style-btn { border: 0; background: transparent; color: rgba(255,255,255,0.65); font-family: inherit; font-size: 12px; font-weight: 700; line-height: 1; padding: 7px 12px; border-radius: 999px; cursor: pointer; transition: background .15s ease, color .15s ease; }
			.pt-style-btn:hover { color: #fff; }
			.pt-style-btn.is-active { background: #fff; color: #0c0d10; }
			.pt-style-btn[data-style="glass"].is-active { background: linear-gradient(135deg, #e9fdff, #9df3ff 55%, #b6a8ff); }
			.pt-bg-toggle { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; font-size: 12.5px; color: rgba(255,255,255,0.7); user-select: none; }
			.pt-bg-toggle input { appearance: none; -webkit-appearance: none; width: 38px; height: 22px; border-radius: 999px; background: rgba(255,255,255,0.14); position: relative; cursor: pointer; transition: background .2s ease; margin: 0; flex-shrink: 0; }
			.pt-bg-toggle input::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .2s ease; }
			.pt-bg-toggle input:checked { background: #9df3ff; }
			.pt-bg-toggle input:checked::after { transform: translateX(16px); background: #0c0d10; }
		`;
		document.head.appendChild(st);
	};

	const setStyle = (style, { reload = true } = {}) => {
		write(KEY, style === "glass" ? "glass" : null);
		if (reload) location.reload();
	};

	const mountSwitch = (container) => {
		injectSwitchStyles();
		const kind = container.getAttribute("data-glass-switch") || "style";
		if (kind === "background") {
			const label = document.createElement("label");
			label.className = "pt-bg-toggle";
			label.innerHTML = `<input type="checkbox" role="switch" ${bgAnimated ? "checked" : ""} aria-label="${T("Fondo animado", "Animated background")}">`;
			const input = label.querySelector("input");
			input.addEventListener("change", () => {
				write(BG_KEY, input.checked ? null : "0");
				if (bubbles) { if (input.checked) bubbles.play?.(); else bubbles.pause?.(); }
			});
			container.appendChild(label);
			return;
		}
		const wrap = document.createElement("div");
		wrap.className = "pt-style-switch";
		wrap.setAttribute("role", "group");
		wrap.setAttribute("aria-label", T("Estilo de la interfaz", "Interface style"));
		wrap.innerHTML = `
			<button type="button" class="pt-style-btn${isOn ? "" : " is-active"}" data-style="clasico" aria-pressed="${!isOn}">${T("Clásico", "Classic")}</button>
			<button type="button" class="pt-style-btn${isOn ? " is-active" : ""}" data-style="glass" aria-pressed="${isOn}">Glass</button>`;
		wrap.addEventListener("click", (e) => {
			const btn = e.target.closest(".pt-style-btn");
			if (!btn) return;
			const style = btn.getAttribute("data-style");
			if ((style === "glass") === isOn) return;
			setStyle(style);
		});
		container.appendChild(wrap);
	};

	const mountAllSwitches = () => {
		document.querySelectorAll("[data-glass-switch]:not([data-glass-switch-ready])").forEach((el) => {
			el.setAttribute("data-glass-switch-ready", "");
			mountSwitch(el);
		});
		// Las filas que solo tienen sentido en modo Glass.
		document.querySelectorAll("[data-glass-only]").forEach((el) => {
			el.hidden = !isOn;
			if (!isOn) el.style.setProperty("display", "none");
		});
	};

	const onReady = () => {
		mountAllSwitches();
		if (isOn) start();
	};
	if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onReady, { once: true });
	else onReady();

	window.PTGlass = {
		isOn: () => isOn,
		/** Activa o desactiva el modo (recarga la página). */
		set: (on) => setStyle(on ? "glass" : "clasico"),
		/** true si las ventanas de PTBottomSheet pueden abrirse con glassExpand. */
		canExpand: () => !!(isOn && window.WebGlassFX && typeof window.WebGlassFX.glassExpand === "function"),
		panelGlass: () => ({ ...PANEL_GLASS }),
		ready: () => libReady,
	};
})();
