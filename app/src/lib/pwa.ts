// Instalación como app (PWA). El evento beforeinstallprompt llega temprano, así que se captura al cargar la SPA
// (main.tsx importa este módulo) y la pantalla de Inicio lo usa cuando el usuario toca "Instalá TrAIner".

interface BeforeInstallPromptEvent extends Event {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const K_INSTALADA = "trainer_pwa_installed";
const K_DESCARTADA = "trainer_pwa_dismissed_at";

let diferido: BeforeInstallPromptEvent | null = null;
const oyentes = new Set<() => void>();

window.addEventListener("beforeinstallprompt", (e) => {
	e.preventDefault();
	diferido = e as BeforeInstallPromptEvent;
	oyentes.forEach((f) => f());
});
window.addEventListener("appinstalled", () => {
	localStorage.setItem(K_INSTALADA, "true");
	diferido = null;
	oyentes.forEach((f) => f());
});

export const onPwaCambio = (f: () => void) => {
	oyentes.add(f);
	return () => oyentes.delete(f);
};

export function pwaInstalada(): boolean {
	const mm = (q: string) => window.matchMedia(q).matches;
	const standalone =
		mm("(display-mode: standalone)") || mm("(display-mode: fullscreen)") || mm("(display-mode: minimal-ui)") ||
		(navigator as Navigator & { standalone?: boolean }).standalone === true || document.referrer.includes("android-app://");
	return standalone || localStorage.getItem(K_INSTALADA) === "true";
}

export function esMovil(): boolean {
	const ua = navigator.userAgent || "";
	const touch = navigator.maxTouchPoints > 0 || "ontouchstart" in window;
	return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile|mobile|CriOS/i.test(ua) || (touch && window.innerWidth <= 820);
}

export const esIOS = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

/** Mostrar el aviso: móvil, no instalada y no descartada en las últimas 48 h. */
export function mostrarAvisoPwa(): boolean {
	if (pwaInstalada() || !esMovil()) return false;
	const d = parseInt(localStorage.getItem(K_DESCARTADA) ?? "", 10);
	return !(d && (Date.now() - d) / 3.6e6 < 48);
}

export const descartarAvisoPwa = () => localStorage.setItem(K_DESCARTADA, String(Date.now()));

/** Abre el diálogo nativo si el navegador lo ofrece. Devuelve false si no hay. */
export async function instalarPwa(): Promise<boolean> {
	if (!diferido) return false;
	try {
		await diferido.prompt();
		const r = await diferido.userChoice;
		if (r?.outcome === "accepted") localStorage.setItem(K_INSTALADA, "true");
	} catch (e) {
		console.warn("Error al instalar PWA:", e);
	}
	diferido = null;
	return true;
}
