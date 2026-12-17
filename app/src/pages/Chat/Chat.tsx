import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLang, useT } from "../../i18n";
import { useSession } from "../../store/session";
import { AppHeader } from "../../shell/Shell";
import { dialogs } from "../../ui/Dialogs";
import "./chat.css";
import { Anuncio } from "../../ui/Anuncio";

// Portado de chatbot.html: chat con el entrenador IA (/IA_chatbot), historial en localStorage.

const CLAVE = "pt_chatbot_history";
type Msg = { role: "user" | "assistant"; content: string };
type Fila = Msg & { estado?: "cargando" | "error" };

const escapar = (s: string) => s.replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[m]!);

// Markdown mínimo (negrita, cursiva, listas). El texto se escapa antes de dar formato.
function formatear(texto: string) {
	return escapar(texto)
		.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
		.replace(/\*(.*?)\*/g, "<em>$1</em>")
		.replace(/^[-*]\s+(.*)$/gm, "<li>$1</li>")
		.replace(/(<li>.*<\/li>(?:\n<li>.*<\/li>)*)/g, '<ul style="margin: 8px 0; padding-left: 20px;">$1</ul>')
		.replace(/\n/g, "<br>")
		.replace(/<br><ul/g, "<ul")
		.replace(/<\/ul><br>/g, "</ul>")
		.replace(/<\/li><br>/g, "</li>");
}

function leerHistorial(): Msg[] {
	try {
		const h = JSON.parse(localStorage.getItem(CLAVE) || "[]");
		return Array.isArray(h) ? h : [];
	} catch {
		return [];
	}
}

export default function Chat() {
	const t = useT();
	const lang = useLang((s) => s.lang);
	const { nombre, perfil } = useSession();
	const [historial, setHistorial] = useState<Msg[]>(leerHistorial);
	const [pendiente, setPendiente] = useState<Fila[]>([]);
	const [saludo, setSaludo] = useState<"inicio" | "borrado">("inicio");
	const [texto, setTexto] = useState("");
	const [enviando, setEnviando] = useState(false);
	const lista = useRef<HTMLDivElement>(null);
	const entrada = useRef<HTMLTextAreaElement>(null);

	const alFondo = () => {
		const el = lista.current;
		if (el) el.scrollTop = el.scrollHeight;
		window.scrollTo(0, document.body.scrollHeight);
	};
	useLayoutEffect(alFondo, [historial, pendiente]);

	// El textarea crece con el texto hasta 110px.
	useEffect(() => {
		const ta = entrada.current;
		if (!ta) return;
		ta.style.height = "auto";
		ta.style.height = Math.min(ta.scrollHeight, 110) + "px";
	}, [texto]);

	const enviar = async (consulta = texto.trim()) => {
		if (!consulta || enviando) return;
		setTexto("");
		setEnviando(true);
		setPendiente([{ role: "user", content: consulta }, { role: "assistant", content: "", estado: "cargando" }]);
		try {
			const res = await fetch("/IA_chatbot", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					idioma: lang,
					P_ent: localStorage.getItem("plan_entreno_usuario") || "Ninguno",
					P_alim: localStorage.getItem("plan_dieta_usuario") || localStorage.getItem("plan_alim_usuario") || "Ninguno",
					D_user: { edad: String(perfil?.edad ?? ""), altura: String(perfil?.altura ?? ""), peso: String(perfil?.peso ?? ""), peso_objetivo: String(perfil?.pesoObj ?? "") },
					consulta,
					historial,
				}),
			});
			if (!res.ok) throw new Error("Error en la respuesta del servidor");
			const data = await res.json();
			if (data.error) throw new Error(data.error);
			const nuevo: Msg[] = [...historial, { role: "user", content: consulta }, { role: "assistant", content: String(data.respuesta ?? "") }];
			try {
				localStorage.setItem(CLAVE, JSON.stringify(nuevo));
			} catch {
				/* sin espacio: el chat sigue en memoria */
			}
			setHistorial(nuevo);
			setPendiente([]);
		} catch (err) {
			console.error("Error chatbot:", err);
			setPendiente([{ role: "user", content: consulta }, { role: "assistant", content: consulta, estado: "error" }]);
		} finally {
			setEnviando(false);
			entrada.current?.focus();
		}
	};

	const reintentar = (consulta: string) => {
		setPendiente([]);
		enviar(consulta);
	};

	const borrar = async () => {
		const ok = await dialogs.confirm({
			title: t("¿Borrar historial?", "Clear history?"),
			desc: t("Se eliminarán los mensajes previos de la conversación.", "Previous messages in this conversation will be deleted."),
			iconType: "danger",
			confirmText: t("Sí, borrar", "Yes, clear"),
			isDanger: true,
		});
		if (!ok) return;
		localStorage.removeItem(CLAVE);
		setHistorial([]);
		setPendiente([]);
		setSaludo("borrado");
	};

	const bienvenida =
		saludo === "borrado"
			? t(`¡Historial borrado!\n¿Qué te gustaría consultar ahora, ${nombre}?`, `History cleared!\nWhat would you like to ask now, ${nombre}?`)
			: t(`¡Hola ${nombre}! Soy tu asistente inteligente TrAIner.\n¿En qué te puedo ayudar hoy con tu entrenamiento o nutrición?`, `Hi ${nombre}! I'm TrAIner, your smart assistant.\nHow can I help you with your training or nutrition today?`);

	const filas: Fila[] = [...historial, ...pendiente];

	return (
		<div className="pg-chat">
			<div className="app-container">
				<AppHeader
					titulo="Chat"
					estado={t("TrAIner AI · En línea", "TrAIner AI · Online")}
					extra={
						<button type="button" className="header-btn danger-btn" aria-label={t("Limpiar historial", "Clear history")} title={t("Borrar conversación", "Clear conversation")} onClick={borrar}>
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" style={{ width: "19px", height: "19px", strokeWidth: 2 }}>
								<polyline points="3 6 5 6 21 6" />
								<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
								<line x1="10" y1="11" x2="10" y2="17" />
								<line x1="14" y1="11" x2="14" y2="17" />
							</svg>
						</button>
					}
				/>
				<main className="page-content">
					<Anuncio tag="div" />
					<div className="chat-messages" ref={lista}>
						{historial.length === 0 && (
							<div className="chat-msg chat-msg-bot">
								<div className="chat-bubble" dangerouslySetInnerHTML={{ __html: formatear(bienvenida) }} />
							</div>
						)}
						{filas.map((m, i) => (
							<div key={i} className={`chat-msg ${m.role === "user" ? "chat-msg-user" : "chat-msg-bot"}`}>
								{m.estado === "cargando" ? (
									<div className="chat-bubble">
										<div className="chat-typing-dots">
											<span />
											<span />
											<span />
										</div>
									</div>
								) : m.estado === "error" ? (
									<div className="chat-bubble" style={{ color: "#ff6b6b", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
										<span>{t("Error al conectar con la IA.", "Couldn't reach the AI.")}</span>
										<button type="button" className="btn-chat-resend" onClick={() => reintentar(m.content)}>
											{t("Reintentar", "Retry")}
										</button>
									</div>
								) : (
									<div className="chat-bubble" dangerouslySetInnerHTML={{ __html: formatear(m.content) }} />
								)}
							</div>
						))}
					</div>
				</main>
			</div>

			<div className="chat-input-wrapper">
				<div className="chat-input-inner">
					<textarea
						ref={entrada}
						rows={1}
						value={texto}
						disabled={enviando}
						placeholder={t("Preguntale a tu entrenador...", "Ask your coach...")}
						onChange={(e) => setTexto(e.target.value)}
						onFocus={() => setTimeout(alFondo, 300)}
						onKeyDown={(e) => {
							if (e.key === "Enter" && !e.shiftKey) {
								e.preventDefault();
								enviar();
							}
						}}
					/>
					<button aria-label={t("Enviar mensaje", "Send message")} disabled={enviando} onClick={() => enviar()}>
						<svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
							<line x1="22" y1="2" x2="11" y2="13" />
							<polygon points="22 2 15 22 11 13 2 9 22 2" />
						</svg>
					</button>
				</div>
			</div>
		</div>
	);
}
