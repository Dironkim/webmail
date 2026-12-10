
import { api } from "./api";

export interface SendMessageRequest {
    to: string[];
    cc: string[];
    bcc: string[];
    subject: string;
    body: string;
    html: string;
}

export interface SendMessageResponse {
    success: boolean;
    status: "sent" | "partial";
    message_id: string;
    size: number;
    accepted: string[];
    refused: string[];
}

export const sendService = {
    send(data: SendMessageRequest) {
        return api<SendMessageResponse>("/send", {
            method: "POST",
            body: JSON.stringify(data),
        });
    },
};
