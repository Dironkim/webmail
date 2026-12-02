
import { api } from "./api";

export interface User {
    email: string;
}

export interface Folder {
    name: string;
    delimiter: string | null;
    flags: string[];
    selectable?: boolean;
    total?: number | null;
    unread?: number | null;
}

export interface LoginResponse {
    success: boolean;
    user: User;
    folders: Folder[];
}

interface SessionResponse {
    authenticated: boolean;
    user: User;
}

export const auth = {
    login(email: string, password: string) {
        return api<LoginResponse>("/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, password }),
        });
    },

    me() {
        return api<SessionResponse>("/auth/me");
    },

    logout() {
        return api<{ success: boolean }>("/auth/logout", {
            method: "POST",
        });
    },
};
