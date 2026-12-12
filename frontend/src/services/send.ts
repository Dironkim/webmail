
import { api } from "./api";

export interface SendMessageRequest {
    to: string[];
    cc: string[];
    bcc: string[];
    subject: string;
    body: string;
    html: string;
    source?: {
        folder: string;
        uid: number;
        uidvalidity: number;
        mode: "reply" | "reply-all" | "forward";
        attachment_ids: number[];
    };
}

export interface SendMessageResponse {
    success: boolean;
    status: "sent" | "partial";
    message_id: string;
    size: number;
    accepted: string[];
    refused: string[];

    sent_saved?: boolean;
    sent_folder?: string | null;
    sent_notice?: string | null;
}

export const sendService = {
    async send(
        data: SendMessageRequest,
        files: File[] = []
    ): Promise<SendMessageResponse> {

        if (files.length === 0) {
            return api<SendMessageResponse>("/send", {
                method: "POST",
                body: JSON.stringify(data),
            });
        }

        const formData = new FormData();

        formData.append(
            "metadata",
            JSON.stringify(data)
        );

        for (const file of files) {
            formData.append(
                "files",
                file,
                file.name
            );
        }

        const response = await fetch(
            "/api/send/with-attachments",
            {
                method: "POST",
                credentials: "same-origin",
                cache: "no-store",
                body: formData,
            }
        );

        if (response.status === 413) {
            throw new Error(
                "Превышен допустимый размер письма"
            );
        }

        const result = await response.json();

        if (!response.ok) {
            throw new Error(
                typeof result.detail === "string"
                    ? result.detail
                    : "Не удалось отправить письмо"
            );
        }

        return result as SendMessageResponse;
    },
};
