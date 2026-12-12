
import { api } from "./api";

export interface Address {
    name: string;
    email: string;
}

export interface Message {
    uid: number;
    subject: string;
    from: Address[];
    date: string | null;
    seen: boolean;
    flagged: boolean;
    answered: boolean;
    size: number;
    has_attachment: boolean;
}

export interface MessagesResponse {
    folder: string;
    uidvalidity: number;
    total: number;
    page: number;
    limit: number;
    pages: number;
    messages: Message[];
}


export interface Attachment {
    id: number;
    filename: string;
    content_type: string;
    size: number;
    size_estimated?: boolean;
    blocked?: boolean;
    notice?: string;
}

export interface MessageDetail {
    uid: number;
    uidvalidity: number;
    folder: string;
    subject: string;
    from: string;
    to: string;
    cc: string;
    date: string;
    body: string;
    html: string;
    seen: boolean;
    attachments: Attachment[];
    notices?: string[];
    reply_to_addresses: string[];
    from_addresses: string[];
    to_addresses: string[];
    cc_addresses: string[];
}



export type MessageAction = "seen" | "unseen" | "flag" | "unflag" | "move" | "trash" | "junk" | "restore" | "delete";

export const messageService = {
    action(folder: string, uidvalidity: number, uids: number[], action: MessageAction, destination?: string) {
        return api<{ success: boolean; destination?: string }>("/messages/actions", {
            method: "POST",
            body: JSON.stringify({ folder, uidvalidity, uids, action, destination }),
        });
    },
    list(
        folder = "INBOX",
        page = 1,
        signal?: AbortSignal
    ) {
        const params = new URLSearchParams({
            folder,
            page: String(page),
            limit: "50",
        });

        return api<MessagesResponse>(
            `/messages?${params.toString()}`,
            { signal }
        );
    },

    get(
        folder: string,
        uid: number,
        uidvalidity: number,
        signal?: AbortSignal
    ) {
        const params = new URLSearchParams({
            folder,
            uidvalidity: String(uidvalidity),
        });

        return api<MessageDetail>(
            `/messages/${uid}?${params.toString()}`,
            { signal }
        );
    },

    markSeen(
        folder: string,
        uid: number,
        uidvalidity: number
    ) {
        const params = new URLSearchParams({
            folder,
            uidvalidity: String(uidvalidity),
        });

        return api<{
            success: boolean;
            uid: number;
            seen: boolean;
        }>(
            `/messages/${uid}/seen?${params.toString()}`,
            { method: "POST" }
        );
    },
    
    attachmentUrl(
        folder: string,
        uid: number,
        uidvalidity: number,
        attachmentId: number
    ): string {
        const params = new URLSearchParams({
            folder,
            uidvalidity: String(uidvalidity),
        });

        return `/api/messages/${uid}/attachments/${attachmentId}?${params.toString()}`;
    },
};

export type ReplyMode = "reply" | "reply-all" | "forward";
export interface ComposeSource {
    mode: ReplyMode;
    message: MessageDetail;
}
