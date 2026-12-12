
import {
    Mail,
    Paperclip,
    Star,
    Reply,
    LoaderCircle,
} from "lucide-react";

import type { Message } from "../services/messages";

interface Props {
    messages: Message[];
    loading: boolean;
    error: string;
    onOpen: (uid: number) => void;
    selected: number[];
    busy: boolean;
    onSelect: (uid: number) => void;
    onFlag: (uid: number, flagged: boolean) => void;
}

function formatDate(value: string | null): string {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    const now = new Date();

    if (date.toDateString() === now.toDateString()) {
        return date.toLocaleTimeString("ru-RU", {
            hour: "2-digit",
            minute: "2-digit",
        });
    }

    return date.toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "short",
        ...(date.getFullYear() !== now.getFullYear()
            ? { year: "numeric" }
            : {}),
    });
}

export default function MessageList({
    messages,
    loading,
    error,
    onOpen, selected, busy, onSelect, onFlag,
}: Props) {
    if (loading) {
        return (
            <div className="message-list-state">
                <LoaderCircle
                    size={30}
                    className="spinner"
                />
                <span>Загрузка писем...</span>
            </div>
        );
    }

    if (error) {
        return (
            <div className="message-list-state">
                <Mail size={38} />
                <p>{error}</p>
            </div>
        );
    }

    if (!messages.length) {
        return (
            <div className="message-list-state">
                <Mail size={48} />
                <h3>В этой папке пока нет писем</h3>
            </div>
        );
    }

    return (
        <div className="message-list">
            {messages.map(message => {
                const sender = message.from[0];

                return (
                    <div
                        key={message.uid}
                        className={
                            `message-row ${message.seen
                                ? "message-read"
                                : "message-unread"} ${selected.includes(message.uid) ? "message-selected" : ""}`
                        }
                        role="button"
                        tabIndex={0}
                        onClick={() => { if (!busy) onOpen(message.uid); }}
                        onKeyDown={event => {
                        if (!busy && event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                            event.preventDefault();
                            onOpen(message.uid);
                            }
                        }}
                    >
                        <input type="checkbox" className="message-check" aria-label={`Выбрать: ${message.subject}`} checked={selected.includes(message.uid)} disabled={busy} onClick={event => event.stopPropagation()} onChange={() => onSelect(message.uid)} />
                        <span className="message-indicator" />

                        <button type="button" className="message-star" disabled={busy} title={message.flagged ? "Снять флажок" : "Установить флажок"} aria-label={message.flagged ? "Снять флажок" : "Установить флажок"} onClick={event => { event.stopPropagation(); onFlag(message.uid, !message.flagged); }}>
                            <Star
                                size={17}
                                fill={
                                    message.flagged
                                        ? "#eab308"
                                        : "none"
                                }
                                color={
                                    message.flagged
                                        ? "#eab308"
                                        : "#94a3b8"
                                }
                            />
                        </button>

                        <div
                            className="message-sender"
                            title={sender?.email}
                        >
                            {sender?.name ||
                                sender?.email ||
                                "Неизвестный отправитель"}
                        </div>

                        <div className="message-subject">
                            {message.answered && (
                                <Reply size={15} />
                            )}

                            <span>{message.subject}</span>
                        </div>

                        <div className="message-attachment">
                            {message.has_attachment && (
                                <Paperclip size={17} />
                            )}
                        </div>

                        <div className="message-date">
                            {formatDate(message.date)}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
