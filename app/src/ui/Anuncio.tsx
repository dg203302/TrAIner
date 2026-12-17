import { useEffect, useRef } from "react";
import { useT } from "../i18n";
import "./anuncio.css";

// Banner de Adsterra (728x90). Su script usa document.write, que no funciona una vez cargada la
// página, así que se carga dentro de un iframe propio. Port de anuncio_fijo.js: en móvil el banner
// queda fijo en el hueco del header o, si no entra, como franja encima de la barra inferior.

const KEY = "20fd356d9c7b90b05c268f07099b182f";
const BANNER_W = 728;
const BANNER_H = 90;
const MIN_HEADER_W = 130;
const GAP = 10;

const SRCDOC = `<!doctype html><html><head><style>html,body{margin:0;padding:0;overflow:hidden;background:transparent}</style></head><body>
<script>atOptions={'key':'${KEY}','format':'iframe','height':${BANNER_H},'width':${BANNER_W},'params':{}};</script>
<script src="https://www.highrevenueformat.com/${KEY}/invoke.js"></script></body></html>`;

const VARS = ["--pt-ad-h", "--pt-adh-left", "--pt-adh-w", "--pt-adh-top"];

export function Anuncio({ tag = "section" }: { tag?: "section" | "div" }) {
	const t = useT();
	const box = useRef<HTMLElement>(null);
	const wrap = useRef<HTMLDivElement>(null);
	const frame = useRef<HTMLIFrameElement>(null);

	useEffect(() => {
		const boxEl = box.current, wrapEl = wrap.current, frameEl = frame.current;
		if (!boxEl || !wrapEl || !frameEl) return;
		const root = document.documentElement;
		const header = document.querySelector<HTMLElement>(".app-header");
		const title = header?.querySelector<HTMLElement>(".header-title");
		const actions = header?.querySelector<HTMLElement>(".header-actions");
		const mq = window.matchMedia("(max-width: 1023px)");

		const enHeader = () => {
			if (!header || !title || !actions) return false;
			const hr = header.getBoundingClientRect();
			const range = document.createRange();
			range.selectNodeContents(title);
			const left = Math.ceil(range.getBoundingClientRect().right) + GAP;
			const right = Math.floor(actions.getBoundingClientRect().left) - GAP;
			const w = right - left;
			if (w < MIN_HEADER_W || hr.height <= 0) return false;
			const cs = getComputedStyle(header);
			const innerTop = hr.top + parseFloat(cs.paddingTop);
			const innerH = hr.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
			const width = Math.min(w, Math.floor((innerH * BANNER_W) / BANNER_H));
			const h = Math.round((BANNER_H * width) / BANNER_W);
			root.style.setProperty("--pt-adh-left", Math.round(left + (w - width) / 2) + "px");
			root.style.setProperty("--pt-adh-w", width + "px");
			root.style.setProperty("--pt-adh-top", Math.round(innerTop + (innerH - h) / 2) + "px");
			return true;
		};

		const actualizar = () => {
			const movil = mq.matches;
			document.body.classList.toggle("has-fixed-ad", movil);
			const inHeader = movil && enHeader();
			root.classList.toggle("pt-ad-in-header", inHeader);
			// El banner se escala al ancho disponible (en escritorio también: el iframe tiene tamaño fijo).
			const w = wrapEl.clientWidth || boxEl.clientWidth - 20 || 340;
			const scale = Math.min(1, w / BANNER_W);
			wrapEl.style.setProperty("height", Math.round(BANNER_H * scale) + "px", "important");
			wrapEl.style.setProperty("min-height", "0", "important");
			wrapEl.style.setProperty("position", "relative");
			for (const [k, v] of [["position", "absolute"], ["left", "0"], ["top", "0"], ["width", BANNER_W + "px"], ["height", BANNER_H + "px"], ["max-width", "none"], ["transform-origin", "0 0"], ["transform", `scale(${scale.toFixed(4)})`]])
				frameEl.style.setProperty(k, v, "important");
			if (movil) root.style.setProperty("--pt-ad-h", (inHeader ? 0 : Math.ceil(boxEl.getBoundingClientRect().height)) + "px");
			else VARS.forEach((v) => root.style.removeProperty(v));
		};

		let raf = 0;
		const programar = () => {
			cancelAnimationFrame(raf);
			raf = requestAnimationFrame(actualizar);
		};
		actualizar();
		mq.addEventListener("change", programar);
		const ro = new ResizeObserver(programar);
		[wrapEl, header, header?.querySelector(".header-title-wrap"), actions].forEach((el) => el && ro.observe(el));
		const mo = header ? new MutationObserver(programar) : null;
		mo?.observe(header!, { childList: true, subtree: true, characterData: true });
		document.fonts?.ready.then(programar).catch(() => {});
		window.addEventListener("resize", programar, { passive: true });

		return () => {
			cancelAnimationFrame(raf);
			mq.removeEventListener("change", programar);
			ro.disconnect();
			mo?.disconnect();
			window.removeEventListener("resize", programar);
			document.body.classList.remove("has-fixed-ad");
			root.classList.remove("pt-ad-in-header");
			VARS.forEach((v) => root.style.removeProperty(v));
		};
	}, []);

	const Tag = tag;
	return (
		<Tag ref={box as never} className="pt-ad-container" aria-label={t("Espacio publicitario", "Ad space")}>
			<div className="pt-ad-card">
				<div className="pt-ad-header">
					<span className="pt-ad-tag">
						<span className="pt-ad-dot" aria-hidden="true" />
						<span>{t("Publicidad", "Sponsored")}</span>
					</span>
					<span className="pt-ad-provider">{t("Patrocinado", "Sponsored")}</span>
				</div>
				<div className="pt-ad-slot-wrapper" ref={wrap}>
					<iframe ref={frame} title={t("Publicidad", "Advertisement")} srcDoc={SRCDOC} width={BANNER_W} height={BANNER_H} scrolling="no" style={{ border: 0 }} />
				</div>
			</div>
		</Tag>
	);
}
