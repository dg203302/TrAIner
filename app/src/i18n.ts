import { useCallback } from "react";
import { create } from "zustand";
import { LS, lsGet, lsSet } from "./lib/ls";

// Idioma de la interfaz. En la SPA cada texto se escribe en los dos idiomas: t("Español", "English").
// La preferencia se guarda en la misma clave que usaba ui_idioma.js.
export type Lang = "es" | "en";

const inicial = (): Lang => {
	const v = lsGet(LS.idioma);
	if (v === "en" || v === "es") return v;
	return navigator.language?.toLowerCase().startsWith("es") ? "es" : "en";
};

interface LangState {
	lang: Lang;
	setLang: (l: Lang) => void;
}

export const useLang = create<LangState>((set) => ({
	lang: inicial(),
	setLang: (lang) => {
		lsSet(LS.idioma, lang);
		document.documentElement.lang = lang;
		set({ lang });
	},
}));

document.documentElement.lang = useLang.getState().lang;

export type T = (es: string, en: string) => string;

/** Fuera de componentes (servicios, callbacks). */
export const tNow: T = (es, en) => (useLang.getState().lang === "en" ? en : es);
export const isEn = () => useLang.getState().lang === "en";

/** En componentes: se vuelve a renderizar al cambiar de idioma. */
export function useT(): T {
	const lang = useLang((s) => s.lang);
	return useCallback((es: string, en: string) => (lang === "en" ? en : es), [lang]);
}
