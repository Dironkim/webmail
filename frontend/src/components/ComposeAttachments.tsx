
import { useRef, useState } from "react";

import {
    Paperclip,
    FileText,
    X,
    AlertCircle,
} from "lucide-react";

const MIB = 1024 * 1024;

const MAX_SIZE = 18 * MIB;
const MAX_COUNT = 50;

interface Props {
    files: File[];
    onChange: (files: File[]) => void;
    disabled?: boolean;
}

function formatSize(size: number): string {
    if (size >= MIB) {
        return `${(size / MIB).toFixed(1)} МиБ`;
    }

    if (size >= 1024) {
        return `${(size / 1024).toFixed(1)} КиБ`;
    }

    return `${size} Б`;
}

export default function ComposeAttachments({
    files,
    onChange,
    disabled = false,
}: Props) {
    const inputRef = useRef<HTMLInputElement>(null);

    const [error, setError] = useState("");
    const [dragging, setDragging] = useState(false);

    const totalSize = files.reduce(
        (sum, file) => sum + file.size,
        0
    );

    function addFiles(incoming: File[]) {
        if (disabled) return;

        setError("");

        const next = [...files];

        for (const file of incoming) {
            const duplicate = next.some(item =>
                item.name === file.name &&
                item.size === file.size &&
                item.lastModified === file.lastModified
            );

            if (!duplicate) {
                next.push(file);
            }
        }

        const size = next.reduce(
            (sum, file) => sum + file.size,
            0
        );

        if (next.length > MAX_COUNT) {
            setError(
                `Можно прикрепить не более ${MAX_COUNT} файлов`
            );

            return;
        }

        if (size > MAX_SIZE) {
            setError(
                "Суммарный размер файлов превышает 18 МиБ"
            );

            return;
        }

        onChange(next);
    }

    function removeFile(index: number) {
        if (disabled) return;

        setError("");

        onChange(
            files.filter((_, position) =>
                position !== index
            )
        );
    }

    return (
        <div className="compose-attachments">

            <input
                ref={inputRef}
                type="file"
                multiple
                hidden
                disabled={disabled}
                onChange={event => {
                    addFiles(
                        Array.from(
                            event.target.files || []
                        )
                    );

                    event.target.value = "";
                }}
            />

            <div
                className={
                    `compose-attachment-drop ${
                        dragging
                            ? "compose-attachment-dragging"
                            : ""
                    }`
                }
                onDragOver={event => {
                    event.preventDefault();

                    if (!disabled) {
                        setDragging(true);
                    }
                }}
                onDragLeave={() =>
                    setDragging(false)
                }
                onDrop={event => {
                    event.preventDefault();

                    setDragging(false);

                    addFiles(
                        Array.from(
                            event.dataTransfer.files
                        )
                    );
                }}
            >
                <button
                    className="compose-attach-button"
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                        inputRef.current?.click()
                    }
                >
                    <Paperclip size={18} />
                    Прикрепить файлы
                </button>

                <span className="compose-drop-hint">
                    или перетащите сюда
                </span>

                <span className="compose-attachment-total">
                    {formatSize(totalSize)} / 18 МиБ
                </span>
            </div>

            {files.length > 0 && (
                <div className="compose-file-list">

                    {files.map((file, index) => (
                        <div
                            className="compose-file-card"
                            key={`${file.name}:${index}`}
                        >
                            <FileText size={23} />

                            <div className="compose-file-info">

                                <div
                                    className="compose-file-name"
                                    title={file.name}
                                >
                                    {file.name}
                                </div>

                                <div className="compose-file-size">
                                    {formatSize(file.size)}
                                </div>

                            </div>

                            <button
                                type="button"
                                className="compose-file-remove"
                                disabled={disabled}
                                title="Удалить вложение"
                                aria-label={
                                    `Удалить ${file.name}`
                                }
                                onClick={() =>
                                    removeFile(index)
                                }
                            >
                                <X size={17} />
                            </button>
                        </div>
                    ))}

                </div>
            )}

            {error && (
                <div className="compose-attachment-error">
                    <AlertCircle size={16} />
                    {error}
                </div>
            )}

        </div>
    );
}
