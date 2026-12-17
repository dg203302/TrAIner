// Herramienta de migración: toma una plantilla de /legacy_plantillas (antes /Templates) y genera
//   1) el CSS de la pantalla, encapsulado bajo una clase raíz (.pg-<clave>) para que las pantallas no choquen entre sí
//   2) un borrador JSX del <body> (sin <script>), con los textos data-i18n-en convertidos a t("es", "en")
// Uso: node tools/extract.mjs <plantilla.html> <clave> [--css-out ruta] [--jsx-out ruta]
// El JSX es un punto de partida: después se cablea a mano con el estado de React.
import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";
import { parse } from "parse5";

const [, , src, key, ...rest] = process.argv;
if (!src || !key) {
	console.error("Uso: node tools/extract.mjs <plantilla.html> <clave> [--css-out ruta] [--jsx-out ruta]");
	process.exit(1);
}
const opt = (name) => {
	const i = rest.indexOf(name);
	return i >= 0 ? rest[i + 1] : null;
};
const html = fs.readFileSync(src, "utf8");
const scope = `.pg-${key}`;

// ───────────────────────── CSS ─────────────────────────
const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");

function scopeSelector(sel) {
	const s = sel.trim();
	if (!s) return s;
	if (/^(:root|html|body|html\s+body)$/.test(s)) return scope;
	// html.algo .x  →  html.algo .pg-x .x
	let m = s.match(/^(html(?:[.:\[][^\s>+~]*)?)\s*(?:body(?:[.:\[][^\s>+~]*)?)?\s*(.*)$/);
	if (m && s.startsWith("html")) return m[2] ? `${m[1]} ${scope} ${m[2]}` : `${m[1]} ${scope}`;
	m = s.match(/^body((?:[.:\[][^\s>+~]*)?)\s*(.*)$/);
	if (m) return m[2] ? `${scope}${m[1]} ${m[2]}` : `${scope}${m[1]}`;
	// El reset universal no debe ganarle a los componentes compartidos (modales, rueda, idioma): especificidad 0
	if (s.startsWith("*")) return `:where(${scope} ${s})`;
	return `${scope} ${s}`;
}

const root = postcss.parse(styles);
const keyframes = new Set();
root.walkAtRules(/keyframes$/, (at) => {
	keyframes.add(at.params.trim());
	at.params = `${key}-${at.params.trim()}`;
});
root.walkRules((rule) => {
	if (rule.parent?.type === "atrule" && /keyframes$/.test(rule.parent.name)) return;
	rule.selectors = rule.selectors.map(scopeSelector);
});
if (keyframes.size) {
	const re = new RegExp(`(^|[\\s,])(${[...keyframes].map((k) => k.replace(/[-]/g, "\\-")).join("|")})(?=$|[\\s,;])`, "g");
	root.walkDecls(/^(animation|animation-name)$/, (d) => {
		d.value = d.value.replace(re, (_, pre, name) => `${pre}${key}-${name}`);
	});
}
const cssOut = `/* Generado desde ${path.basename(src)} con tools/extract.mjs y luego ajustado a mano. */\n${root.toString().trim()}\n`;

// ───────────────────────── JSX ─────────────────────────
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const ATTR = {
	class: "className", for: "htmlFor", tabindex: "tabIndex", readonly: "readOnly", maxlength: "maxLength",
	minlength: "minLength", autocomplete: "autoComplete", autofocus: "autoFocus", colspan: "colSpan", rowspan: "rowSpan",
	inputmode: "inputMode", enterkeyhint: "enterKeyHint", spellcheck: "spellCheck", crossorigin: "crossOrigin",
	srcset: "srcSet", contenteditable: "contentEditable", "xlink:href": "xlinkHref", "xml:space": "xmlSpace",
	checked: "defaultChecked", value: "value", frameborder: "frameBorder", allowfullscreen: "allowFullScreen",
};
const ROUTES = {
	"/Templates/dashboard.html": "/", "/Templates/calendario_renov.html": "/calendario", "/Templates/plan_entreno.html": "/entreno",
	"/Templates/plan_alimentacion.html": "/alimentacion", "/Templates/chatbot.html": "/chat", "/Templates/config.html": "/perfil",
	"/Templates/creacionCuen/loginGoogle.html": "/login", "/Templates/creacionCuen/datosUnuevo.html": "/bienvenida",
};
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const q = (s) => JSON.stringify(s);
const norm = (s) => s.replace(/\s+/g, " ").trim();
const escText = (s) => s.replace(/[{}<>]/g, (c) => `{${q(c)}}`);

function styleObj(str) {
	const parts = str.split(";").map((p) => p.trim()).filter(Boolean).map((p) => {
		const i = p.indexOf(":");
		const k = p.slice(0, i).trim();
		const v = p.slice(i + 1).trim();
		const prop = k.startsWith("--") ? q(k) : camel(k.replace(/^-ms-/, "ms-").replace(/^-(webkit|moz)-/, (_, p1) => p1[0].toUpperCase() + p1.slice(1) + "-"));
		return `${prop}: ${q(v)}`;
	});
	return `{{ ${parts.join(", ")} }}`;
}

function attrs(node, ctx) {
	const out = [];
	const a = Object.fromEntries(node.attrs.map((x) => [x.prefix ? `${x.prefix}:${x.name}` : x.name, x.value]));
	for (const [name, value] of Object.entries(a)) {
		if (name === "data-i18n-en") continue;
		const i18n = name.match(/^data-i18n-en-(.+)$/);
		if (i18n) {
			out.push(`${ATTR[i18n[1]] || (i18n[1].startsWith("aria-") ? i18n[1] : camel(i18n[1]))}={t(${q(a[i18n[1]] ?? "")}, ${q(value)})}`);
			continue;
		}
		if (a[`data-i18n-en-${name}`] !== undefined) continue;
		if (/^on[a-z]+$/.test(name)) {
			ctx.todo.push(`${node.tagName}[${name}="${value}"]`);
			out.push(`/* TODO ${name}: ${value.replace(/\*\//g, "")} */`);
			continue;
		}
		if (name === "xmlns" || name.startsWith("xmlns:")) continue;
		if (name === "style") { out.push(`style=${styleObj(value)}`); continue; }
		if (node.tagName === "a" && name === "href" && ROUTES[value.split("?")[0]]) { out.push(`to=${q(ROUTES[value.split("?")[0]])}`); continue; }
		let n = ATTR[name] || (name.startsWith("data-") || name.startsWith("aria-") ? name : name.includes("-") || name.includes(":") ? camel(name.replace(":", "-")) : name);
		if (node.tagName === "input" && name === "value") n = "defaultValue";
		if (node.tagName === "textarea" && name === "value") n = "defaultValue";
		if (n === "tabIndex") { out.push(`tabIndex={${parseInt(value, 10) || 0}}`); continue; }
		out.push(value === "" && !["value", "alt", "src", "href", "content", "placeholder"].includes(name) ? n : `${n}=${q(value)}`);
	}
	return out.length ? " " + out.join(" ") : "";
}

function isLink(node) {
	const h = node.attrs?.find((x) => x.name === "href")?.value;
	return node.tagName === "a" && h && ROUTES[h.split("?")[0]];
}

function gen(node, ind, ctx) {
	const pad = "  ".repeat(ind);
	if (node.nodeName === "#text") {
		const t = norm(node.value);
		if (!t) return "";
		// JSX descarta los espacios de los bordes de línea: se conservan junto a elementos en línea
		const sib = node.parentNode?.childNodes ?? [];
		const i = sib.indexOf(node);
		const pre = /^\s/.test(node.value) && sib[i - 1]?.tagName ? '{" "}' : "";
		const post = /\s$/.test(node.value) && sib[i + 1]?.tagName ? '{" "}' : "";
		return pad + pre + escText(t) + post;
	}
	if (node.nodeName === "#comment") {
		const t = norm(node.data).replace(/\*\//g, "");
		return t ? `${pad}{/* ${t} */}` : "";
	}
	if (!node.tagName || node.tagName === "script" || node.tagName === "noscript" || node.tagName === "style") return "";
	const tag = isLink(node) ? "Link" : node.tagName;
	const open = `<${tag}${attrs(node, ctx)}`;
	if (VOID.has(node.tagName)) return `${pad}${open} />`;
	const kids = node.tagName === "template" ? node.content.childNodes : node.childNodes;
	const en = node.attrs.find((x) => x.name === "data-i18n-en")?.value;
	let parts;
	if (en !== undefined) {
		const texts = kids.filter((k) => k.nodeName === "#text" && norm(k.value));
		if (texts.length > 1) ctx.todo.push(`${node.tagName} con data-i18n-en="${en}" tiene ${texts.length} textos`);
		const es = norm(texts.map((k) => k.value).join(" "));
		let placed = false;
		parts = kids.map((k) => {
			if (k.nodeName === "#text" && norm(k.value)) {
				if (placed) return "";
				placed = true;
				return `${pad}  {t(${q(es)}, ${q(en)})}`;
			}
			return gen(k, ind + 1, ctx);
		});
		if (!placed) parts.push(`${pad}  {t(${q("")}, ${q(en)})}`);
	} else {
		parts = kids.map((k) => gen(k, ind + 1, ctx));
	}
	parts = parts.filter(Boolean);
	if (!parts.length) return `${pad}${open} />`;
	if (parts.length === 1 && !parts[0].includes("\n") && parts[0].trim().length < 70) return `${pad}${open}>${parts[0].trim()}</${tag}>`;
	return `${pad}${open}>\n${parts.join("\n")}\n${pad}</${tag}>`;
}

const doc = parse(html);
const htmlEl = doc.childNodes.find((n) => n.tagName === "html");
const body = htmlEl.childNodes.find((n) => n.tagName === "body");
const ctx = { todo: [] };
const jsx = body.childNodes.map((n) => gen(n, 2, ctx)).filter(Boolean).join("\n");
const jsxOut = `// Borrador generado desde ${path.basename(src)}. Pendientes: ${ctx.todo.length}\n${ctx.todo.map((t) => `//  - ${t}`).join("\n")}\n<div className="pg-${key}">\n${jsx}\n</div>\n`;

// Esqueleto de componente: el JSX envuelto en una función lista para cablear a mano
const tsxPath = opt("--tsx-out");
if (tsxPath) {
	const nombre = opt("--name") || key[0].toUpperCase() + key.slice(1);
	const cuerpo = `<div className="pg-${key}">\n${jsx}\n\t\t</div>`.replace(/^/gm, "\t\t").trimStart();
	const tsx = `import { Link } from "react-router-dom";\nimport { useT } from "../../i18n";\nimport "./${key}.css";\n\n// Portado de ${path.basename(src)}\nexport default function ${nombre}() {\n\tconst t = useT();\n\treturn (\n\t\t${cuerpo}\n\t);\n}\n`;
	if (fs.existsSync(tsxPath) && !rest.includes("--force")) console.error(`No piso ${tsxPath} (usar --force)`);
	else { fs.mkdirSync(path.dirname(tsxPath), { recursive: true }); fs.writeFileSync(tsxPath, tsx); }
}

const cssPath = opt("--css-out");
const jsxPath = opt("--jsx-out");
if (cssPath) { fs.mkdirSync(path.dirname(cssPath), { recursive: true }); fs.writeFileSync(cssPath, cssOut); }
if (jsxPath) { fs.mkdirSync(path.dirname(jsxPath), { recursive: true }); fs.writeFileSync(jsxPath, jsxOut); }
console.log(`${path.basename(src)}: css ${cssOut.length} B, jsx ${jsxOut.length} B, keyframes ${keyframes.size}, pendientes ${ctx.todo.length}`);
