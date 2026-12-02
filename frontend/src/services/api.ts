
export class ApiError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.status = status;
    }
}

export async function api<T>(
    path: string,
    options: RequestInit = {}
): Promise<T> {
    const response = await fetch(`/api${path}`, {
        ...options,
        credentials: "same-origin",
        cache: "no-store",
        headers: {
            "Content-Type": "application/json",
            ...options.headers,
        },
    });

    const data = await response.json().catch(() => null);

    if (!response.ok) {
        throw new ApiError(
            response.status,
            typeof data?.detail === "string"
                ? data.detail
                : "Ошибка соединения с сервером"
        );
    }

    return data as T;
}
