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

import type { ComposeSource } from "../services/messages";
import { sendService } from "../services/send";

interface Props {
    email: string;
    source?: ComposeSource;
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

function extractAddresses(value?: string): string[] {
    if (!value) return [];

    return value.match(
        /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/gi
    ) || [];
}

export default function ComposeMessage({
    email,
    source,
    onClose,
    onSent,
}: Props) {


    const original = source?.message;
    const isReply = source?.mode === "reply";

    const focusBody =
        isReply || source?.mode === "reply-all";


    const unique = (values: string[]) =>
        Array.from(
            new Map(
                values
                    .map(a => a.trim())
                    .filter(Boolean)
                    .map(a => [a.toLowerCase(), a])
            ).values()
        );

    const fromAddresses = original?.from_addresses?.length
        ? original.from_addresses
        : extractAddresses(original?.from);

    const toAddresses = original?.to_addresses?.length
        ? original.to_addresses
        : extractAddresses(original?.to);

    const ccAddresses = original?.cc_addresses?.length
        ? original.cc_addresses
        : extractAddresses(original?.cc);

    const replyAddresses = unique(
        original?.reply_to_addresses?.length
            ? original.reply_to_addresses
            : fromAddresses
    );

    const initialTo =
        source?.mode === "forward"
            ? []
            : replyAddresses;

    const initialCc =
        source?.mode === "reply-all"
            ? unique([...toAddresses, ...ccAddresses])
                .filter(a =>
                    a.toLowerCase() !== email.toLowerCase()
                )
                .filter(a =>
                    !initialTo.some(b =>
                        b.toLowerCase() === a.toLowerCase()
                    )
                )
            : [];


    const [to, setTo] = useState(initialTo.join(", "));
    const [cc, setCc] = useState(initialCc.join(", "));
    const [bcc, setBcc] = useState("");
    const prefix = source?.mode === "forward" ? "Fwd:" : "Re:";
    const originalSubject = original?.subject ?? "";
    const [subject, setSubject] = useState(original ? (/^(re|fw|fwd|ответ|пересылка):/i.test(originalSubject) && (source?.mode === "forward" ? /^(fw|fwd|пересылка):/i : /^(re|ответ):/i).test(originalSubject) ? originalSubject : `${prefix} ${originalSubject}`).slice(0, 998) : "");
    const quoteText = original ? `От: ${original.from}\nДата: ${original.date}\nКому: ${original.to}\nТема: ${original.subject}\n\n${original.body.slice(0, 40000)}${original.body.length > 40000 ? "\n[Цитата сокращена]" : ""}` : "";
    const quoteHtml = quoteText ? "<p></p><blockquote>" + quoteText.split("\n").map(line => "<p>" + line.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;") + "</p>").join("") + "</blockquote>" : "";
    const [body, setBody] = useState(quoteText);
    const [html, setHtml] = useState(quoteHtml);
    const [showCc, setShowCc] = useState(initialCc.length > 0);
    const [showBcc, setShowBcc] = useState(false);
    const [files, setFiles] = useState<File[]>([]);
    const [forwardIds, setForwardIds] = useState<number[]>(source?.mode === "forward" ? (original?.attachments ?? []).filter(a => !a.blocked).map(a => a.id) : []);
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
                    source: source && original ? {
                        folder: original.folder,
                        uid: original.uid,
                        uidvalidity: original.uidvalidity,
                        mode: source.mode,
                        attachment_ids: forwardIds,
                    } : undefined,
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
                    {source?.mode === "forward" ? "Пересылка" : source ? "Ответ" : "Новое письмо"}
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

                    <input className={isReply ? "compose-readonly" : ""}
                        id="compose-to"
                        value={to}
                        onChange={event =>
                            setTo(event.target.value)
                        }
                        placeholder="Адрес получателя"
                        disabled={sending || partial}
                        autoComplete="off"
                        readOnly={isReply && initialTo.length > 0}
                        autoFocus={!focusBody}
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
                initialHtml={quoteHtml}
                disabled={sending || partial}
                onChange={(htmlValue, textValue) => {
                    setHtml(htmlValue);
                    setBody(textValue);
                }}
                autoFocus={focusBody}
            />

            {source?.mode === "forward" && original && original.attachments.length > 0 && (
                <div className="forward-attachments">
                    <strong>Вложения исходного письма</strong>
                    {original.attachments.map(a => (
                        <label key={a.id}>
                            <input type="checkbox" checked={forwardIds.includes(a.id)} disabled={sending || partial || !!a.blocked} onChange={e => setForwardIds(old => e.target.checked ? [...old, a.id] : old.filter(id => id !== a.id))} />
                            {a.filename} — {a.size_estimated ? "≈ " : ""}{(a.size / 1048576).toFixed(2)} МиБ {a.blocked ? "(превышен лимит, не будет отправлено)" : ""}
                        </label>
                    ))}
                </div>
            )}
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
