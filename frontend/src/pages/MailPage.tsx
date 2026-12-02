
import {
    Mail,
    Inbox,
    Folder as FolderIcon,
    LogOut,
} from "lucide-react";

import type { User, Folder } from "../services/auth";

interface Props {
    user: User;
    folders: Folder[];
    onLogout: () => void;
}

export default function MailPage({
    user,
    folders,
    onLogout,
}: Props) {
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
                    >
                        <LogOut size={18} />
                        Выйти
                    </button>
                </div>
            </header>

            <div className="mail-layout">
                <aside className="mail-sidebar">
                    <h3>Папки</h3>

                    {folders.map(folder => (
                        <div
                            className="folder-item"
                            key={folder.name}
                        >
                            {folder.name.toUpperCase() === "INBOX"
                                ? <Inbox size={19} />
                                : <FolderIcon size={19} />
                            }

                            <span>
                                {folder.name.toUpperCase() === "INBOX"
                                    ? "Входящие"
                                    : folder.name
                                }
                            </span>
{(folder.unread ?? 0) > 0 && (
    <span className="folder-counter">
        {folder.unread}
    </span>
)}
                        </div>
                    ))}
                </aside>

                <main className="mail-content">
                    <div className="mail-placeholder">
                        <Mail size={48} />
                        <h2>Почта подключена</h2>
                        <p>
                            Вы успешно вошли в свою
                            учётную запись.
                        </p>
                        <p>
                            Просмотр писем будет доступен
                            на следующем этапе.
                        </p>
                    </div>
                </main>
            </div>
        </div>
    );
}
