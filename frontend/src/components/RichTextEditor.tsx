
import { useEffect } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import Placeholder from "@tiptap/extension-placeholder";

import {
    TextStyle,
    Color,
    FontSize,
} from "@tiptap/extension-text-style";

import {
    Bold,
    Italic,
    Underline,
    Strikethrough,
    AlignLeft,
    AlignCenter,
    AlignRight,
    AlignJustify,
    List,
    ListOrdered,
    Undo2,
    Redo2,
    Link2,
    Unlink,
    RemoveFormatting,
    Highlighter,
} from "lucide-react";

interface Props {
    onChange: (html: string, text: string) => void;
    disabled?: boolean;
    initialHtml?: string;
    autoFocus?: boolean;
}

export default function RichTextEditor({
    onChange,
    disabled = false,
    initialHtml = "",
    autoFocus = false,
}: Props) {

    const editor = useEditor({
        extensions: [
            StarterKit.configure({
                link: {
                    openOnClick: false,
                    autolink: true,
                    defaultProtocol: "https",
                    HTMLAttributes: {
                        target: "_blank",
                        rel: "noopener noreferrer",
                    },
                },
            }),

            TextStyle,
            Color,
            FontSize,

            Highlight.configure({
                multicolor: true,
            }),

            TextAlign.configure({
                types: ["heading", "paragraph"],
            }),

            Placeholder.configure({
                placeholder: "Напишите сообщение...",
            }),
        ],

        content: initialHtml,
        editable: !disabled,
        shouldRerenderOnTransaction: true,

        editorProps: {
            attributes: {
                class: "rich-editor-content",
                "aria-label": "Текст письма",
            },
        },

        onUpdate: ({ editor }) => {
            onChange(
                editor.isEmpty ? "" : editor.getHTML(),
                editor.getText()
            );
        },
        autofocus: autoFocus ? "start" : false,
    });

    useEffect(() => {
        editor?.setEditable(!disabled);
    }, [editor, disabled]);

    if (!editor) {
        return null;
    }

    function addLink() {
        const previous =
            editor?.getAttributes("link").href || "";

        const value = window.prompt(
            "Введите адрес ссылки:",
            previous
        );

        if (value === null || !editor) {
            return;
        }

        const url = value.trim();

        if (!url) {
            editor.chain().focus()
                .extendMarkRange("link")
                .unsetLink().run();

            return;
        }

        if (!/^(https?:\/\/|mailto:)/i.test(url)) {
            window.alert(
                "Укажите полный адрес ссылки"
            );

            return;
        }

        editor.chain().focus()
            .extendMarkRange("link")
            .setLink({ href: url })
            .run();
    }

    const tools = [
        {
            icon: Undo2,
            title: "Отменить",
            action: () =>
                editor.chain().focus().undo().run(),
            unavailable: !editor.can().undo(),
        },
        {
            icon: Redo2,
            title: "Повторить",
            action: () =>
                editor.chain().focus().redo().run(),
            unavailable: !editor.can().redo(),
        },
        {
            icon: Bold,
            title: "Жирный",
            active: editor.isActive("bold"),
            action: () =>
                editor.chain().focus().toggleBold().run(),
        },
        {
            icon: Italic,
            title: "Курсив",
            active: editor.isActive("italic"),
            action: () =>
                editor.chain().focus().toggleItalic().run(),
        },
        {
            icon: Underline,
            title: "Подчёркнутый",
            active: editor.isActive("underline"),
            action: () =>
                editor.chain().focus().toggleUnderline().run(),
        },
        {
            icon: Strikethrough,
            title: "Зачёркнутый",
            active: editor.isActive("strike"),
            action: () =>
                editor.chain().focus().toggleStrike().run(),
        },
        {
            icon: AlignLeft,
            title: "По левому краю",
            active: editor.isActive({ textAlign: "left" }),
            action: () =>
                editor.chain().focus().setTextAlign("left").run(),
        },
        {
            icon: AlignCenter,
            title: "По центру",
            active: editor.isActive({ textAlign: "center" }),
            action: () =>
                editor.chain().focus().setTextAlign("center").run(),
        },
        {
            icon: AlignRight,
            title: "По правому краю",
            active: editor.isActive({ textAlign: "right" }),
            action: () =>
                editor.chain().focus().setTextAlign("right").run(),
        },
        {
            icon: AlignJustify,
            title: "По ширине",
            active: editor.isActive({ textAlign: "justify" }),
            action: () =>
                editor.chain().focus().setTextAlign("justify").run(),
        },
        {
            icon: List,
            title: "Маркированный список",
            active: editor.isActive("bulletList"),
            action: () =>
                editor.chain().focus().toggleBulletList().run(),
        },
        {
            icon: ListOrdered,
            title: "Нумерованный список",
            active: editor.isActive("orderedList"),
            action: () =>
                editor.chain().focus().toggleOrderedList().run(),
        },
        {
            icon: Link2,
            title: "Добавить ссылку",
            active: editor.isActive("link"),
            action: addLink,
        },
        {
            icon: Unlink,
            title: "Удалить ссылку",
            action: () =>
                editor.chain().focus().unsetLink().run(),
        },
        {
            icon: RemoveFormatting,
            title: "Очистить форматирование",
            action: () =>
                editor.chain().focus()
                    .unsetAllMarks()
                    .clearNodes()
                    .unsetTextAlign()
                    .run(),
        },
    ];

    return (
        <div className="rich-editor">

            <div className="rich-editor-toolbar">

                {tools.map(tool => (
                    <button
                        key={tool.title}
                        type="button"
                        title={tool.title}
                        aria-label={tool.title}
                        className={
                            `editor-tool ${
                                tool.active ? "editor-tool-active" : ""
                            }`
                        }
                        disabled={
                            disabled || tool.unavailable
                        }
                        onMouseDown={event =>
                            event.preventDefault()
                        }
                        onClick={tool.action}
                    >
                        <tool.icon size={17} />
                    </button>
                ))}

                <div className="editor-tool-divider" />

                <select
                    className="editor-font-size"
                    title="Размер шрифта"
                    aria-label="Размер шрифта"
                    disabled={disabled}
                    value={
                        editor.getAttributes("textStyle")
                            .fontSize || "14px"
                    }
                    onChange={event => {
                        editor.chain().focus()
                            .setFontSize(event.target.value)
                            .run();
                    }}
                >
                    {[
                        10, 12, 14, 16, 18,
                        20, 24, 28, 32, 36,
                    ].map(size => (
                        <option
                            key={size}
                            value={`${size}px`}
                        >
                            {size}
                        </option>
                    ))}
                </select>

                <label
                    className="editor-color-tool"
                    title="Цвет текста"
                >
                    <strong>A</strong>

                    <input
                        type="color"
                        aria-label="Цвет текста"
                        disabled={disabled}
                        value="#222222"
                        onChange={event =>
                            editor.chain().focus()
                                .setColor(event.target.value)
                                .run()
                        }
                    />
                </label>

                <label
                    className="editor-color-tool"
                    title="Цвет выделения"
                >
                    <Highlighter size={17} />

                    <input
                        type="color"
                        aria-label="Цвет выделения"
                        disabled={disabled}
                        defaultValue="#ffff00"
                        onChange={event =>
                            editor.chain().focus()
                                .setHighlight({
                                    color: event.target.value,
                                })
                                .run()
                        }
                    />
                </label>

            </div>

            <EditorContent
                editor={editor}
                className="rich-editor-scroll"
            />

        </div>
    );
}
