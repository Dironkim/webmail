
import { useState } from "react";
import type { FormEvent } from "react";
import {
    Mail,
    LockKeyhole,
    Eye,
    EyeOff,
    ShieldCheck,
    LoaderCircle,
} from "lucide-react";

import { auth } from "../services/auth";
import type { LoginResponse } from "../services/auth";
import { ApiError } from "../services/api";

interface Props {
    onLogin: (data: LoginResponse) => void;
}

export default function LoginPage({ onLogin }: Props) {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();

        if (loading) return;

        setError("");
        setLoading(true);

        try {
            const result = await auth.login(
                email.trim(),
                password
            );

            setPassword("");
            onLogin(result);

        } catch (err) {
            if (err instanceof ApiError) {
                setError(
                    err.status === 429
                        ? "Слишком много попыток. Попробуйте позже."
                        : err.message
                );
            } else {
                setError("Не удалось подключиться к серверу");
            }
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="login-page">
            <div className="login-brand">
                <div className="brand-icon">
                    <Mail size={28} />
                </div>

                <div>
                    <div className="brand-name">ВГАТУ</div>
                    <div className="brand-description">
                        Корпоративная почта
                    </div>
                </div>
            </div>

            <section className="login-card">
                <h1>Вход в почту</h1>

                <p className="login-subtitle">
                    Войдите в свою учётную запись
                </p>

                <form onSubmit={handleSubmit}>
                    <label htmlFor="email">
                        Электронная почта
                    </label>

                    <div className="input-wrapper">
                        <Mail size={19} />

                        <input
                            id="email"
                            type="email"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            placeholder="user@vgatu.ru"
                            autoComplete="username"
                            required
                            disabled={loading}
                        />
                    </div>

                    <label htmlFor="password">
                        Пароль
                    </label>

                    <div className="input-wrapper">
                        <LockKeyhole size={19} />

                        <input
                            id="password"
                            type={showPassword ? "text" : "password"}
                            value={password}
                            onChange={e => setPassword(e.target.value)}
                            placeholder="Введите пароль"
                            autoComplete="current-password"
                            required
                            disabled={loading}
                        />

                        <button
                            type="button"
                            className="password-toggle"
                            onClick={() => setShowPassword(!showPassword)}
                            aria-label={
                                showPassword
                                    ? "Скрыть пароль"
                                    : "Показать пароль"
                            }
                        >
                            {showPassword
                                ? <EyeOff size={19} />
                                : <Eye size={19} />
                            }
                        </button>
                    </div>

                    {error && (
                        <div className="login-error" role="alert">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="login-button"
                        disabled={loading}
                    >
                        {loading ? (
                            <>
                                <LoaderCircle
                                    size={19}
                                    className="spinner"
                                />
                                Вход...
                            </>
                        ) : "Войти"}
                    </button>
                </form>

                <div className="login-security">
                    <ShieldCheck size={17} />
                    Защищённое подключение
                </div>
            </section>

            <footer className="login-footer">
                ВГАТУ · Корпоративная почта
            </footer>
        </main>
    );
}
