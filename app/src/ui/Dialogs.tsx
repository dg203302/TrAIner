import { useEffect, useRef, type ReactNode } from "react";
import { create } from "zustand";
import { tNow } from "../i18n";
import "./glass-modal.css";

// Reemplaza showGlassToast / showGlassAlert / showGlassConfirm / showGlassPrompt de las plantillas (y SweetAlert).
// Se puede llamar desde cualquier lado: dialogs.confirm({...}) devuelve una promesa.

export type IconType = "info" | "warning" | "success" | "danger" | "error" | "delete";

export interface ConfirmOpts {
	title: string;
	desc?: ReactNode;
	iconType?: IconType;
	confirmText?: string;
	cancelText?: string;
	isDanger?: boolean;
	singleButton?: boolean;
	/** Si se pasa, el modal muestra un campo de texto y confirm() devuelve el texto (o null si se cancela). */
	prompt?: { value?: string; placeholder?: string; maxLength?: number };
	/** Si se pasa, el modal muestra opciones y devuelve el valor elegido (o null). */
	options?: { value: string; label: string }[];
}

interface Abierto extends ConfirmOpts {
	resolve: (v: unknown) => void;
}

type ToastType = "success" | "danger" | "error" | "info";

interface DialogState {
	modal: Abierto | null;
	toast: { text: string; type: ToastType; n: number } | null;
}

const useDialogStore = create<DialogState>(() => ({ modal: null, toast: null }));
let toastTimer: ReturnType<typeof setTimeout> | undefined;

function abrir<R>(o: ConfirmOpts): Promise<R> {
	return new Promise<R>((resolve) => {
		useDialogStore.getState().modal?.resolve(o.prompt || o.options ? null : false);
		useDialogStore.setState({ modal: { ...o, resolve: resolve as (v: unknown) => void } });
	});
}

export const dialogs = {
	toast(text: string, type: ToastType = "success") {
		clearTimeout(toastTimer);
		useDialogStore.setState({ toast: { text, type, n: Date.now() } });
		toastTimer = setTimeout(() => useDialogStore.setState({ toast: null }), 2600);
	},
	confirm(o: ConfirmOpts): Promise<boolean> {
		return abrir<boolean>({ iconType: "warning", confirmText: tNow("Confirmar", "Confirm"), cancelText: tNow("Cancelar", "Cancel"), ...o });
	},
	alert(o: ConfirmOpts): Promise<boolean> {
		return abrir<boolean>({ iconType: "info", confirmText: tNow("Entendido", "Got it"), ...o, singleButton: true });
	},
	prompt(o: ConfirmOpts & { prompt: NonNullable<ConfirmOpts["prompt"]> }): Promise<string | null> {
		return abrir<string | null>({ iconType: "info", confirmText: tNow("Guardar", "Save"), cancelText: tNow("Cancelar", "Cancel"), ...o });
	},
	select(o: ConfirmOpts & { options: NonNullable<ConfirmOpts["options"]> }): Promise<string | null> {
		return abrir<string | null>({ iconType: "info", cancelText: tNow("Cancelar", "Cancel"), ...o, singleButton: false });
	},
};

const ICONOS: Record<string, ReactNode> = {
	danger: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
			<circle cx="12" cy="12" r="10" />
			<line x1="12" y1="8" x2="12" y2="12" />
			<line x1="12" y1="16" x2="12.01" y2="16" />
		</svg>
	),
	warning: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
			<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
			<line x1="12" y1="9" x2="12" y2="13" />
			<line x1="12" y1="17" x2="12.01" y2="17" />
		</svg>
	),
	success: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
			<polyline points="20 6 9 17 4 12" />
		</svg>
	),
	info: (
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
			<circle cx="12" cy="12" r="10" />
			<line x1="12" y1="16" x2="12" y2="12" />
			<line x1="12" y1="8" x2="12.01" y2="8" />
		</svg>
	),
};

export function DialogHost() {
	const modal = useDialogStore((s) => s.modal);
	const toast = useDialogStore((s) => s.toast);
	const inputRef = useRef<HTMLInputElement>(null);

	const cerrar = (v: unknown) => {
		modal?.resolve(v);
		useDialogStore.setState({ modal: null });
	};
	const cancelar = () => cerrar(modal?.prompt || modal?.options ? null : false);
	const confirmar = () => cerrar(modal?.prompt ? (inputRef.current?.value ?? "").trim() : true);

	useEffect(() => {
		if (!modal) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") cancelar();
		};
		window.addEventListener("keydown", onKey);
		if (modal.prompt) setTimeout(() => inputRef.current?.focus(), 60);
		return () => window.removeEventListener("keydown", onKey);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [modal]);

	const tipo = modal?.isDanger || ["danger", "delete", "error"].includes(modal?.iconType ?? "") ? "danger" : (modal?.iconType ?? "info");
	const toastDanger = toast?.type === "danger" || toast?.type === "error";

	return (
		<>
			<div
				className={`glass-modal-backdrop${modal ? " is-open" : ""}`}
				aria-hidden={!modal}
				onClick={(e) => e.target === e.currentTarget && cancelar()}
			>
				<div className="glass-modal-card" role="dialog" aria-modal="true">
					{modal && (
						<>
							<div className={`glass-modal-icon-wrap${tipo !== "info" ? ` is-${tipo}` : ""}`}>{ICONOS[tipo] ?? ICONOS.info}</div>
							<h3 className="glass-modal-title">{modal.title}</h3>
							{modal.desc && <p className="glass-modal-desc">{modal.desc}</p>}
							{modal.prompt && (
								<input
									ref={inputRef}
									className="glass-modal-input"
									defaultValue={modal.prompt.value ?? ""}
									placeholder={modal.prompt.placeholder}
									maxLength={modal.prompt.maxLength}
									onKeyDown={(e) => e.key === "Enter" && confirmar()}
								/>
							)}
							{modal.options && (
								<div className="glass-modal-options">
									{modal.options.map((o) => (
										<button key={o.value} type="button" className="glass-modal-option" onClick={() => cerrar(o.value)}>
											{o.label}
										</button>
									))}
								</div>
							)}
							<div className="glass-modal-actions">
								{!modal.singleButton && (
									<button type="button" className="btn-modal-cancel" onClick={cancelar}>
										{modal.cancelText}
									</button>
								)}
								{!modal.options && (
									<button
										type="button"
										className={`btn-modal-confirm${tipo === "danger" ? " is-danger" : ""}`}
										style={{ flex: modal.singleButton ? 1 : 1.2 }}
										onClick={confirmar}
									>
										{modal.confirmText}
									</button>
								)}
							</div>
						</>
					)}
				</div>
			</div>

			<div className={`glass-toast-wrap${toast ? " is-visible" : ""}`} aria-live="polite">
				<div className="glass-toast">
					<div className={`glass-toast-icon${toastDanger ? " is-danger" : toast?.type === "info" ? " is-info" : ""}`}>
						{toastDanger || toast?.type === "info" ? ICONOS.danger : ICONOS.success}
					</div>
					<span className="glass-toast-text">{toast?.text}</span>
				</div>
			</div>
		</>
	);
}
