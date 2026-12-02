
import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";

import LoginPage from "./pages/LoginPage";
import MailPage from "./pages/MailPage";
import { auth } from "./services/auth";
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

        auth.me()
            .then(result => {
                if (active) setUser(result.user);
            })
            .catch(err => {
                if (
                    active &&
                    !(err instanceof ApiError && err.status === 401)
                ) {
                    setError("Сервер временно недоступен");
                }
            })
            .finally(() => {
                if (active) setChecking(false);
            });

        return () => {
            active = false;
        };
    }, []);

    function handleLogin(result: LoginResponse) {
        setUser(result.user);
        setFolders(result.folders);
    }

    async function handleLogout() {
        try {
            await auth.logout();
            setUser(null);
            setFolders([]);
        } catch {
            window.alert(
                "Не удалось завершить сеанс. Попробуйте ещё раз."
            );
        }
    }

    if (checking) {
        return (
            <div className="loading-screen">
                <LoaderCircle className="spinner" size={32} />
                <span>Загрузка почты...</span>
            </div>
        );
    }

    if (error) {
        return (
            <div className="loading-screen">
                <p>{error}</p>
                <button onClick={() => window.location.reload()}>
                    Повторить
                </button>
            </div>
        );
    }

    if (!user) {
        return <LoginPage onLogin={handleLogin} />;
    }

    return (
        <MailPage
            user={user}
            folders={folders}
            onLogout={handleLogout}
        />
    );
}
