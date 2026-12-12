
import { useEffect, useState } from "react";
import HtmlMessage from "./HtmlMessage";
import {
    ArrowLeft,
    FileText,
    LoaderCircle,
    Paperclip,
    Download,
    Reply, ReplyAll, Forward,
} from "lucide-react";

import { messageService } from "../services/messages";
import type {
    MessageDetail, ReplyMode,
} from "../services/messages";

interface Props {
    folder: string;
    uid: number;
    uidvalidity: number;
    onBack: () => void;
    onCompose: (mode: ReplyMode, message: MessageDetail) => void;
    onRead: (uid: number) => void;
}

function formatSize(bytes: number): string {
    if (bytes < 1024) {
        return `${bytes} Б`;
    }

    if (bytes < 1024 * 1024) {
        return `${(bytes / 1024).toFixed(1)} КБ`;
    }

    return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}

export default function MessageView({
    folder,
    uid,
    uidvalidity,
    onBack,
    onCompose,
    onRead,
}: Props) {
    const [message, setMessage] =
        useState<MessageDetail | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;
        const controller = new AbortController();

        async function load() {
            setLoading(true);
            setMessage(null);
            setError("");

            try {
                const result = await messageService.get(
                    folder,
                    uid,
                    uidvalidity,
                    controller.signal
                );

                if (!active) return;

                setMessage(result);

                if (!result.seen) {
                    try {
                        const status =
                            await messageService.markSeen(
                                folder,
                                uid,
                                uidvalidity
                            );

                        if (active && status.seen) {
                            onRead(uid);
                        }
                    } catch {
                        if (active) {
                            setError(
                                "Не удалось отметить письмо прочитанным"
                            );
                        }
                    }
                }

            } catch (err) {
                if (active) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Не удалось открыть письмо"
                    );
                }
            } finally {
                if (active) setLoading(false);
            }
        }

        load();

        return () => {
            active = false;
            controller.abort();
        };
    }, [folder, uid, uidvalidity, onRead]);

    const date = message?.date
        ? new Date(message.date)
        : null;

    return (
        <section className="message-view">

            <div className="message-view-toolbar">
                <button
                    className="back-button"
                    onClick={onBack}
                >
                    <ArrowLeft size={19} />
                    К списку писем
                </button>
                {message && !loading && (
                    <div className="reply-actions">
                        <button type="button" className="back-button" onClick={() => onCompose("reply", message)}><Reply size={18} />Ответить</button>
                        <button type="button" className="back-button" onClick={() => onCompose("reply-all", message)}><ReplyAll size={18} />Ответить всем</button>
                        <button type="button" className="back-button" onClick={() => onCompose("forward", message)}><Forward size={18} />Переслать</button>
                    </div>
                )}
            </div>

            {loading && (
                <div className="message-list-state">
                    <LoaderCircle
                        className="spinner"
                        size={32}
                    />
                    Загрузка письма...
                </div>
            )}

            {error && (
                <div className="service-warning">
                    {error}
                </div>
            )}

            {message && (
                <article className="opened-message">

                    <h1 className="opened-subject">
                        {message.subject}
                    </h1>

                    <div className="opened-header">
                        <div className="sender-avatar">
                            {message.from
                                .trim()
                                .charAt(0)
                                .toUpperCase() || "?"}
                        </div>

                        <div className="opened-addresses">
                            <strong>
                                {message.from}
                            </strong>

                            <div>
                                Кому: {message.to}
                            </div>

                            {message.cc && (
                                <div>
                                    Копия: {message.cc}
                                </div>
                            )}
                        </div>

                        <div className="opened-date">
                            {date && !Number.isNaN(date.getTime())
                                ? date.toLocaleString("ru-RU")
                                : message.date}
                        </div>
                    </div>

                    {message.html ? (
    <HtmlMessage
        key={`${folder}:${uidvalidity}:${uid}`}
        html={message.html}
    />
) : (
    <div className="opened-body">
        {message.body || "(Нет текста)"}
    </div>
)}

                    {message.attachments.length > 0 && (
                        <section className="attachments">
                            <h3>
                                <Paperclip size={18} />
                                Вложения ({message.attachments.length})
                            </h3>

                            
                           
<div className="attachment-list">
    {message.attachments.map(item => (
        <div
            className={
                `attachment-card ${
                    item.blocked ? "attachment-blocked" : ""
                }`
            }
            key={item.id}
        >
            <FileText size={28} />

            <div className="attachment-info">
                <div
                    className="attachment-name"
                    title={item.filename}
                >
                    {item.filename}
                </div>

                <div className="attachment-size">
                    {item.size_estimated ? "≈ " : ""}
                    {formatSize(item.size)}
                </div>

                {item.blocked && (
                    <div className="attachment-warning">
                        {item.notice ||
                            "Превышен допустимый размер"}
                    </div>
                )}
            </div>

            {!item.blocked && (
                <a
                    className="attachment-download-button"
                    href={messageService.attachmentUrl(
                        folder,
                        uid,
                        uidvalidity,
                        item.id
                    )}
                    download={item.filename}
                    title={`Скачать ${item.filename}`}
                >
                    <Download size={19} />
                </a>
            )}
        </div>
    ))}
</div>


                        </section>
                    )}
                </article>
            )}
        </section>
    );
}
