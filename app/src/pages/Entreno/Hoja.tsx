import type { CSSProperties, ReactNode } from "react";
import { useT } from "../../i18n";

// Hoja inferior (bottom sheet) con el estilo de las plantillas: .ios-drum-modal-backdrop + .ios-drum-sheet.

export const FlechaCerrar = () => (
	<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
		<line x1="12" y1="5" x2="12" y2="19" />
		<polyline points="19 12 12 19 5 12" />
	</svg>
);

export function Hoja({
	abierta,
	onCerrar,
	bloqueada,
	accion,
	titulo,
	subtitulo,
	children,
	style,
	className,
}: {
	abierta: boolean;
	onCerrar: () => void;
	/** Mientras guarda: no se puede cerrar. */
	bloqueada?: boolean;
	/** Botón de la derecha del encabezado. */
	accion?: ReactNode;
	titulo?: ReactNode;
	subtitulo?: ReactNode;
	children: ReactNode;
	style?: CSSProperties;
	className?: string;
}) {
	const t = useT();
	const cerrar = () => !bloqueada && onCerrar();
	return (
		<div className={`ios-drum-modal-backdrop${abierta ? " is-open" : ""}`} aria-hidden={!abierta} onClick={(e) => e.target === e.currentTarget && cerrar()}>
			<div className={`ios-drum-sheet${bloqueada ? " is-locked" : ""}${className ? " " + className : ""}`} role="dialog" aria-modal="true" style={style}>
				<div className="ios-drum-header">
					<button type="button" className="ios-drum-btn-circle" aria-label={t("Cerrar", "Close")} onClick={cerrar} disabled={bloqueada} style={bloqueada ? { opacity: 0.3 } : undefined}>
						<FlechaCerrar />
					</button>
					<div className="ios-drum-header-right">{accion}</div>
				</div>
				{(titulo || subtitulo) && (
					<div className="ios-drum-headings">
						{titulo && <h2 className="ios-drum-title">{titulo}</h2>}
						{subtitulo && <p className="ios-drum-subtitle">{subtitulo}</p>}
					</div>
				)}
				{children}
			</div>
		</div>
	);
}
