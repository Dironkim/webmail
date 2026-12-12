import { useState } from "react";
import type { Folder } from "../services/auth";
import type { MessageAction } from "../services/messages";

interface Props {
    folder: string;
    folders: Folder[];
    count: number;
    busy: boolean;
    onAction: (action: MessageAction, destination?: string) => void;
}

export default function MessageActions({ folder, folders, count, busy, onAction }: Props) {
    const [destination, setDestination] = useState("");
    const current = folders.find(item => item.name === folder);
    const trash = current?.flags.some(flag => flag.toLowerCase() === "\\trash") ||
        ["trash", "deleted items", "корзина", "удалённые", "удаленные"].includes(folder.toLowerCase());
    const junk = current?.flags.some(flag => flag.toLowerCase() === "\\junk") || ["spam", "junk", "спам"].includes(folder.toLowerCase());
    return <div className="message-actions">
        <button disabled={busy} onClick={() => onAction("seen")}>Прочитано</button>
        <button disabled={busy} onClick={() => onAction("unseen")}>Не прочитано</button>
        <button disabled={busy} onClick={() => onAction("flag")}>Установить флажок</button>
        <button disabled={busy} onClick={() => onAction("unflag")}>Снять флажок</button>
        {!junk && <button disabled={busy} onClick={() => onAction("junk")}>В спам</button>}
        {!trash && <button disabled={busy} onClick={() => onAction("trash")}>В корзину</button>}
        {trash && <>
            <button disabled={busy} onClick={() => onAction("restore")}>Восстановить во входящие</button>
            <button className="action-danger" disabled={busy} onClick={() => { if (window.confirm(`Удалить окончательно (${count})? Восстановление невозможно.`)) onAction("delete"); }}>Удалить окончательно</button>
        </>}
        <select aria-label="Папка назначения" value={destination} disabled={busy} onChange={event => setDestination(event.target.value)}>
            <option value="">Переместить в…</option>
            {folders.filter(item => item.selectable !== false && item.name !== folder).map(item => <option key={item.name} value={item.name}>{item.name.toUpperCase() === "INBOX" ? "Входящие" : item.name}</option>)}
        </select>
        <button disabled={busy || !destination || destination === folder} onClick={() => onAction("move", destination)}>Переместить</button>
    </div>;
}
