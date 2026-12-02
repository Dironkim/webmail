
import { api } from "./api";
import type { Folder } from "./auth";

interface FoldersResponse {
    folders: Folder[];
}

export const folderService = {
    list() {
        return api<FoldersResponse>("/folders");
    },
};
