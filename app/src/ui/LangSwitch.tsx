import { useLang } from "../i18n";

// Selector ES | EN (antes UIIdioma.mountSwitch sobre [data-lang-switch]). Cambia el idioma sin recargar.
export function LangSwitch({ style }: { style?: React.CSSProperties }) {
	const { lang, setLang } = useLang();
	return (
		<span className="pt-lang-switch" style={style} role="group" aria-label="Idioma / Language">
			{(["es", "en"] as const).map((l) => (
				<button key={l} type="button" className={`pt-lang-btn${lang === l ? " is-active" : ""}`} aria-pressed={lang === l} onClick={() => setLang(l)}>
					{l.toUpperCase()}
				</button>
			))}
		</span>
	);
}
