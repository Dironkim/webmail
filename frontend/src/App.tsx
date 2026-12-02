
import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";

import LoginPage from "./pages/LoginPage";
import MailPage from "./pages/MailPage";

import { auth } from "./services/auth";
import { folderService } from "./services/folders";
import { ApiError } from "./services/api";

import type {
    User,
    Folder,
    LoginResponse,
} from "./services/auth";

export default function App() {
    const [user, setUser] = useState<User | null>(null);
    const [folders, setFolders] = useState<Folder[]>([]);
    const [checking, setChecking] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;

        async function restoreSession() {
            try {
                const session = await auth.me();

                if (active) {
                    setUser(session.user);
                }

            } catch (err) {
                if (
                    active &&
                    !(err instanceof ApiError && err.status === 401)
                ) {
                    setError("Сервер временно недоступен");
                }

            } finally {
                if (active) setChecking(false);
            }
        }

        restoreSession();

        return () => {
            active = false;
        };
    }, []);

    useEffect(() => {
        if (!user) return;

        let active = true;
        let loading = false;

        async function loadFolders() {
            if (loading) return;

            loading = true;

            try {
                const result = await folderService.list();

                if (active) {
                    setFolders(result.folders);
                    setError("");
                }

            } catch (err) {
                if (!active) return;

                if (
                    err instanceof ApiError &&
                    err.status === 401
                ) {
                    setUser(null);
                    setFolders([]);
                } else {
                    setError("Не удалось обновить папки");
                }

            } finally {
                loading = false;
            }
        }

        loadFolders();

        const timer = window.setInterval(
            loadFolders,
            60000
        );

        return () => {
            active = false;
            window.clearInterval(timer);
        };

    }, [user]);

    function handleLogin(result: LoginResponse) {
        setError("");
        setFolders(result.folders);
        setUser(result.user);
    }

    async function handleLogout() {
        try {
            await auth.logout();

            setUser(null);
            setFolders([]);
            setError("");

        } catch {
            window.alert(
                "Не удалось завершить сеанс"
            );
        }
    }

    if (checking) {
        return (
            <div className="loading-screen">
                <LoaderCircle
                    className="spinner"
                    size={32}
                />
                <span>Загрузка почты...</span>
            </div>
        );
    }

    if (error && !user) {
        return (
            <div className="loading-screen">
                <p>{error}</p>
                <button
                    onClick={() => window.location.reload()}
                >
                    Повторить
                </button>
            </div>
        );
    }

    if (!user) {
        return <LoginPage onLogin={handleLogin} />;
    }

    return (
        <>
            {error && (
                <div className="service-warning" role="alert">
                    {error}
                </div>
            )}

            <MailPage
                user={user}
                folders={folders}
                onLogout={handleLogout}
            />
        </>
    );
}
