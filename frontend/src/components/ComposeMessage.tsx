import ComposeAttachments from "./ComposeAttachments";
import { useRef, useState } from "react";
import RichTextEditor from "./RichTextEditor";
import {
    X,
    Send,
    LoaderCircle,
    ArrowLeft,
    AlertCircle,
} from "lucide-react";

import { sendService } from "../services/send";

interface Props {
    email: string;
    onClose: () => void;
    onSent: (notice?: string) => void;
}

function parseRecipients(value: string): string[] {
    return Array.from(
        new Set(
            value
                .split(/[,;\s]+/)
                .map(item => item.trim())
                .filter(Boolean)
        )
    );
}

export default function ComposeMessage({
    email,
    onClose,
    onSent,
}: Props) {
    const [to, setTo] = useState("");
    const [cc, setCc] = useState("");
    const [bcc, setBcc] = useState("");
    const [subject, setSubject] = useState("");
    const [body, setBody] = useState("");
    const [html, setHtml] = useState("");
    const [showCc, setShowCc] = useState(false);
    const [showBcc, setShowBcc] = useState(false);
    const [files, setFiles] = useState<File[]>([]);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [partial, setPartial] = useState(false);

    const sendingRef = useRef(false);

    function handleClose() {
        if (sendingRef.current) {
            return;
        }

        const hasContent =
            to.trim() ||
            cc.trim() ||
            bcc.trim() ||
            subject.trim() ||
            body.trim() ||
            html.trim() ||
            files.length > 0;

        if (
            hasContent &&
            !partial &&
            !window.confirm(
                "Закрыть письмо без сохранения?"
            )
        ) {
            return;
        }

        onClose();
    }

    async function handleSend() {
        if (sendingRef.current || partial) {
            return;
        }

        setError("");

        const recipients = parseRecipients(to);
        const copy = parseRecipients(cc);
        const blindCopy = parseRecipients(bcc);

        if (
            recipients.length +
            copy.length +
            blindCopy.length === 0
        ) {
            setError("Укажите получателя письма");
            return;
        }

        if (
            !subject.trim() &&
            !window.confirm(
                "Отправить письмо без темы?"
            )
        ) {
            return;
        }

        if (
            !body.trim() &&
            !window.confirm(
                "Отправить письмо без текста?"
            )
        ) {
            return;
        }

        sendingRef.current = true;
        setSending(true);

        try {
            const result = await sendService.send(
                {
                    to: recipients,
                    cc: copy,
                    bcc: blindCopy,
                    subject,
                    body,
                    html,
                },
                files
            );

            if (result.status === "partial") {
                setPartial(true);

                setError(
                    "Письмо принято не для всех получателей. " +
                    "Отклонённые адреса: " +
                    result.refused.join(", ") +
                    ". Не отправляйте письмо повторно всем адресатам." +
                    (result.sent_notice
                        ? " " + result.sent_notice
                        : "")
                );

                return;
            }

            if (
                result.success &&
                result.status === "sent"
            ) {
                onSent(result.sent_notice || undefined);
                return;
            }

            setError(
                "Не удалось подтвердить отправку"
            );

        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : "Не удалось отправить письмо"
            );

        } finally {
            sendingRef.current = false;
            setSending(false);
        }
    }

    return (
        <div className="compose-message">

            <div className="compose-toolbar">
                <button
                    type="button"
                    className="back-button"
                    onClick={handleClose}
                    disabled={sending}
                >
                    <ArrowLeft size={18} />
                    Назад
                </button>

                <span className="compose-title">
                    Новое письмо
                </span>

                <button
                    type="button"
                    className="compose-close"
                    onClick={handleClose}
                    disabled={sending}
                    title="Закрыть письмо"
                >
                    <X size={20} />
                </button>
            </div>

            <div className="compose-fields">

                <div className="compose-field">
                    <label>От кого</label>

                    <div className="compose-sender">
                        {email}
                    </div>
                </div>

                <div className="compose-field">
                    <label htmlFor="compose-to">
                        Кому
                    </label>

                    <input
                        id="compose-to"
                        value={to}
                        onChange={event =>
                            setTo(event.target.value)
                        }
                        placeholder="Адрес получателя"
                        disabled={sending || partial}
                        autoFocus
                        autoComplete="off"
                    />

                    <div className="compose-copy-buttons">
                        {!showCc && (
                            <button
                                type="button"
                                onClick={() =>
                                    setShowCc(true)
                                }
                            >
                                Копия
                            </button>
                        )}

                        {!showBcc && (
                            <button
                                type="button"
                                onClick={() =>
                                    setShowBcc(true)
                                }
                            >
                                Скрытая копия
                            </button>
                        )}
                    </div>
                </div>

                {showCc && (
                    <div className="compose-field">
                        <label htmlFor="compose-cc">
                            Копия
                        </label>

                        <input
                            id="compose-cc"
                            value={cc}
                            onChange={event =>
                                setCc(event.target.value)
                            }
                            disabled={sending || partial}
                            autoComplete="off"
                        />

                        <button
                            type="button"
                            className="compose-remove-field"
                            disabled={sending || partial}
                            onClick={() => {
                                setCc("");
                                setShowCc(false);
                            }}
                            title="Убрать копию"
                        >
                            <X size={16} />
                        </button>
                    </div>
                )}

                {showBcc && (
                    <div className="compose-field">
                        <label htmlFor="compose-bcc">
                            Скрытая копия
                        </label>

                        <input
                            id="compose-bcc"
                            value={bcc}
                            onChange={event =>
                                setBcc(event.target.value)
                            }
                            disabled={sending || partial}
                            autoComplete="off"
                        />

                        <button
                            type="button"
                            className="compose-remove-field"
                            disabled={sending || partial}
                            onClick={() => {
                                setBcc("");
                                setShowBcc(false);
                            }}
                            title="Убрать скрытую копию"
                        >
                            <X size={16} />
                        </button>
                    </div>
                )}

                <div className="compose-field">
                    <label htmlFor="compose-subject">
                        Тема
                    </label>

                    <input
                        id="compose-subject"
                        value={subject}
                        onChange={event =>
                            setSubject(event.target.value)
                        }
                        placeholder="Тема письма"
                        maxLength={998}
                        disabled={sending || partial}
                    />
                </div>

            </div>

            <RichTextEditor
                disabled={sending || partial}
                onChange={(htmlValue, textValue) => {
                    setHtml(htmlValue);
                    setBody(textValue);
                }}
            />

            <ComposeAttachments
                files={files}
                onChange={setFiles}
                disabled={sending || partial}
            />

            {error && (
                <div
                    className="compose-error"
                    role="alert"
                >
                    <AlertCircle size={18} />
                    <span>{error}</span>
                </div>
            )}

            <div className="compose-footer">
                <button
                    type="button"
                    className="compose-send-button"
                    onClick={handleSend}
                    disabled={sending || partial}
                >
                    {sending ? (
                        <LoaderCircle
                            size={18}
                            className="compose-spinner"
                        />
                    ) : (
                        <Send size={18} />
                    )}

                    {sending
                        ? "Отправка..."
                        : "Отправить"}
                </button>

                <span className="compose-limit">
                    Лимит письма: 25 МиБ
                </span>
            </div>

        </div>
    );
}
