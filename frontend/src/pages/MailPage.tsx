
import {useCallback, useEffect, useState } from "react";
import MessageView from "../components/MessageView";
import ComposeMessage from "../components/ComposeMessage";

import {
    Mail,
    SquarePen,
    Inbox,
    Folder as FolderIcon,
    LogOut,
    Send,
    FileText,
    Trash2,
    ShieldAlert,
    RefreshCw,
    ChevronLeft,
    ChevronRight,
} from "lucide-react";

import type { User, Folder } from "../services/auth";

import {
    messageService,
} from "../services/messages";

import type {
    MessagesResponse, ComposeSource,
} from "../services/messages";

import MessageList from "../components/MessageList";

interface Props {
    user: User;
    folders: Folder[];
    onLogout: () => void;
}

function folderLabel(folder: Folder): string {
    if (folder.name.toUpperCase() === "INBOX") {
        return "Входящие";
    }

    return folder.name;
}

function FolderSymbol({ folder }: { folder: Folder }) {
    const name = folder.name.toLowerCase();
    const flags = folder.flags.map(flag =>
        flag.toLowerCase()
    );

    if (name === "inbox") {
        return <Inbox size={19} />;
    }

    if (
        flags.includes("\\sent") ||
        ["sent", "sent items", "отправленные"].includes(name)
    ) {
        return <Send size={19} />;
    }

    if (
        flags.includes("\\drafts") ||
        ["drafts", "черновики"].includes(name)
    ) {
        return <FileText size={19} />;
    }

    if (
        flags.includes("\\trash") ||
        ["trash", "deleted items", "корзина"].includes(name)
    ) {
        return <Trash2 size={19} />;
    }

    if (
        flags.includes("\\junk") ||
        ["spam", "junk", "спам"].includes(name)
    ) {
        return <ShieldAlert size={19} />;
    }

    return <FolderIcon size={19} />;
}

export default function MailPage({
    user,
    folders,
    onLogout,
}: Props) {
    const [selectedFolder, setSelectedFolder] = useState("INBOX");
    const [page, setPage] = useState(1);
    const [refresh, setRefresh] = useState(0);

    const [data, setData] =
        useState<MessagesResponse | null>(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [openedUid, setOpenedUid] =
        useState<number | null>(null);
    const [composing, setComposing] = useState(false);
    const [source, setSource] = useState<ComposeSource | undefined>();
    const handleMessageRead = useCallback((uid: number) => {
        setData(previous => {
            if (!previous) return previous;

            return {
                ...previous,
                messages: previous.messages.map(message =>
                    message.uid === uid
                        ? { ...message, seen: true }
                        : message
                ),
            };
        });
    }, []);
   
    useEffect(() => {
        let active = true;
        const controller = new AbortController();

        setLoading(true);
        setError("");
        setData(null);

        messageService
            .list(
                selectedFolder,
                page,
                controller.signal
            )
            .then(result => {
                if (!active) return;

                if (page > Math.max(1, result.pages)) {
                    setPage(Math.max(1, result.pages));
                    return;
                }

                setData(result);
            })
            .catch(err => {
                if (active) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : "Не удалось загрузить письма"
                    );
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
            controller.abort();
        };
    }, [selectedFolder, page, refresh]);

    function openFolder(folder: Folder) {
        if (folder.selectable === false) return;

        setOpenedUid(null);

        if (folder.name === selectedFolder) return;

        setSelectedFolder(folder.name);
        setPage(1);
    }

    const currentFolder = folders.find(
        folder => folder.name === selectedFolder
    );

    const title = currentFolder
        ? folderLabel(currentFolder)
        : selectedFolder === "INBOX"
            ? "Входящие"
            : selectedFolder;

    const total = data?.total ?? 0;
    const limit = data?.limit ?? 50;

    const first = total > 0
        ? (page - 1) * limit + 1
        : 0;

    const last = Math.min(page * limit, total);

    const sortedFolders = [...folders].sort((a, b) => {
        if (a.name === b.name) return 0;
        if (a.name.toUpperCase() === "INBOX") return -1;
        if (b.name.toUpperCase() === "INBOX") return 1;
        return 0;
    });

    return (
        <div className="mail-page">
            <header className="mail-header">
                <div className="mail-brand">
                    <Mail size={25} />
                    <strong>Почта ВГАТУ</strong>
                </div>

                <div className="account">
                    <span>{user.email}</span>

                    <button
                        className="logout-button"
                        onClick={onLogout}
                        disabled={composing}
                    >
                        <LogOut size={18} />
                        Выйти
                    </button>
                </div>
            </header>

            <div className="mail-layout">
                <aside className="mail-sidebar">
                    <button
                        type="button"
                        className="compose-send-button sidebar-compose-button"
                        onClick={() => { setSource(undefined); setComposing(true); }}
                        disabled={composing}
                    >
                        <SquarePen size={18} />
                        Написать письмо
                    </button>
                    <h3>Папки</h3>

                    {sortedFolders.map(folder => (
                        <button
                            key={folder.name}
                            className={
                                `folder-item folder-button ${
                                    selectedFolder === folder.name
                                        ? "folder-active"
                                        : ""
                                }`
                            }
                            disabled={composing || folder.selectable === false}
                            onClick={() => openFolder(folder)}
                        >
                            <FolderSymbol folder={folder} />

                            <span className="folder-name">
                                {folderLabel(folder)}
                            </span>

                            {(folder.unread ?? 0) > 0 && (
                                <span className="folder-counter">
                                    {folder.unread}
                                </span>
                            )}
                        </button>
                    ))}
                </aside>

                <main className="mail-content mailbox-content">
{composing ? (
    <ComposeMessage
        email={user.email}
        source={source}
        onClose={() => setComposing(false)}
        onSent={(notice) => {
            setComposing(false);
            setOpenedUid(null);

            setRefresh(value => value + 1);

            window.alert(
                notice
                    ? "Письмо принято сервером к отправке.\n\n" + notice
                    : "Письмо отправлено и сохранено"
            );
        }}
    />
) : openedUid !== null && data ? (
    <MessageView
        folder={selectedFolder}
        uid={openedUid}
        uidvalidity={data.uidvalidity}
        onBack={() => setOpenedUid(null)}
        onRead={handleMessageRead}
        onCompose={(mode, message) => { setSource({mode, message}); setComposing(true); }}
    />
) : (
    <>
                    <div className="mail-toolbar">
                        <h2>{title}</h2>

                        <button
                            className="toolbar-button"
                            title="Обновить"
                            aria-label="Обновить"
                            disabled={loading}
                            onClick={() =>
                                setRefresh(value => value + 1)
                            }
                        >
                            <RefreshCw size={19} />
                        </button>

                        <div className="mail-pagination">
                            {data && (
                                <span>
                                    {first}–{last} из {total}
                                </span>
                            )}

                            <button
                                className="toolbar-button"
                                title="Предыдущая страница"
                                aria-label="Предыдущая страница"
                                disabled={loading || page <= 1}
                                onClick={() =>
                                    setPage(value => value - 1)
                                }
                            >
                                <ChevronLeft size={20} />
                            </button>

                            <button
                                className="toolbar-button"
                                title="Следующая страница"
                                aria-label="Следующая страница"
                                disabled={
                                    loading ||
                                    page >= (data?.pages ?? 1)
                                }
                                onClick={() =>
                                    setPage(value => value + 1)
                                }
                            >
                                <ChevronRight size={20} />
                            </button>
                        </div>
                    </div>

<MessageList
    messages={data?.messages ?? []}
    loading={loading}
    error={error}
    onOpen={setOpenedUid}
/>
    </>
)}
                </main>
            </div>
        </div>
    );
}
