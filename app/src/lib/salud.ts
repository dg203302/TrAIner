import type { T } from "../i18n";

// Cálculos corporales compartidos (antes repetidos en datosUnuevo.html, config.html y dashboard.html).

export interface ImcInfo {
	valor: number;
	categoria: string;
	color: string;
	bg: string;
}

export function imcInfo(pesoKg: number, alturaCm: number, t: T): ImcInfo | null {
	const m = alturaCm / 100;
	if (!(m > 0) || !(pesoKg > 0)) return null;
	const valor = pesoKg / (m * m);
	if (valor < 18.5) return { valor, categoria: t("Bajo peso", "Underweight"), color: "#9df3ff", bg: "rgba(157, 243, 255, 0.12)" };
	if (valor < 25) return { valor, categoria: t("Normal", "Normal"), color: "#2ed573", bg: "rgba(46, 213, 115, 0.12)" };
	if (valor < 30) return { valor, categoria: t("Sobrepeso", "Overweight"), color: "#ffa502", bg: "rgba(255, 165, 2, 0.12)" };
	return { valor, categoria: t("Obesidad", "Obesity"), color: "#ff4757", bg: "rgba(255, 71, 87, 0.12)" };
}
