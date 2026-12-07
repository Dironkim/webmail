
import { useMemo} from "react";
import DOMPurify from "dompurify";

interface Props {
    html: string;
}

export default function HtmlMessage({ html }: Props) {
    const showImages = true;

    const { frameDocument } = useMemo(() => {
        const clean = DOMPurify.sanitize(html, {
            USE_PROFILES: {
                html: true,
            },

            FORBID_TAGS: [
                "script",
                "iframe",
                "object",
                "embed",
                "form",
                "input",
                "button",
                "link",
                "meta",
                "base",
                "video",
                "audio",
                "source",
            ],

            FORBID_ATTR: [
                "srcset",
                "action",
                "formaction",
                "ping",
                "target",
                "background",
            ],

            ALLOW_UNKNOWN_PROTOCOLS: false,
        });

        const template = window.document.createElement("template");

        template.innerHTML = clean;

        // Process links

        template.content.querySelectorAll("a").forEach(link => {
            const href = (
                link.getAttribute("href") || ""
            ).trim();

            if (!/^(https?:\/\/|mailto:)/i.test(href)) {
                link.removeAttribute("href");
                return;
            }

            link.setAttribute("href", href);
            link.setAttribute("target", "_blank");
            link.setAttribute("rel", "noopener noreferrer");
            link.setAttribute("referrerpolicy", "no-referrer");
            link.setAttribute("title", href);
        });

        // Process images

        let remoteImages = false;

        const imageInfo: {
            type: string;
            alt: string | null;
            host: string;
            allowed: boolean;
        }[] = [];

        template.content.querySelectorAll("img").forEach(img => {
            const src = (
                img.getAttribute("src") || ""
            ).trim();

            let type = "OTHER";
            let host = "";
            let allowed = false;

            if (/^https:\/\//i.test(src)) {
                type = "HTTPS";
                remoteImages = true;

                try {
                    host = new URL(src).hostname;
                    allowed = showImages;
                } catch {
                    allowed = false;
                }

            } else if (/^http:\/\//i.test(src)) {
                type = "HTTP";

            } else if (/^cid:/i.test(src)) {
                type = "CID";

            } else if (/^data:/i.test(src)) {
                type = "Base64";

                allowed =
                    /^data:image\/(png|jpeg|gif|webp);base64,/i
                        .test(src);

            } else if (!src) {
                type = "EMPTY";
            }

            imageInfo.push({
                type,
                alt: img.getAttribute("alt"),
                host,
                allowed,
            });

            img.removeAttribute("srcset");
            img.removeAttribute("loading");

            img.setAttribute(
                "referrerpolicy",
                "no-referrer"
            );

            img.setAttribute(
                "decoding",
                "async"
            );

            if (allowed) {
                img.setAttribute("src", src);
            } else {
                img.removeAttribute("src");
            }
        });

        // Remove unused external resource attributes

        template.content
            .querySelectorAll("[src]:not(img)")
            .forEach(element => {
                element.removeAttribute("src");
            });

        // Serialize only after processing all elements

        const safeHtml = template.innerHTML;

        const imagePolicy = showImages
            ? "https: data:"
            : "data:";

        const frameDocument = `
<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">

    <meta
        http-equiv="Content-Security-Policy"
        content="
            default-src 'none';
            script-src 'none';
            style-src 'unsafe-inline';
            img-src ${imagePolicy};
            font-src 'none';
            connect-src 'none';
            media-src 'none';
            object-src 'none';
            frame-src 'none';
            form-action 'none';
            base-uri 'none';
        "
    >

    <meta
        name="referrer"
        content="no-referrer"
    >

    <meta
        name="viewport"
        content="width=device-width, initial-scale=1.0"
    >

    <style>
        html {
            margin: 0;
            padding: 0;
            background: #ffffff;
        }

        body {
            margin: 0;
            padding: 16px;
            font-family: Arial, sans-serif;
            font-size: 14px;
            color: #222222;
            background: #ffffff;
            overflow-wrap: anywhere;
        }

        img {
            max-width: 100%;
        }

        img:not([src]) {
            min-height: 20px;
        }

        pre {
            white-space: pre-wrap;
            overflow-wrap: anywhere;
        }

        a[href] {
            cursor: pointer;
        }
    </style>
</head>

<body>
    ${safeHtml}
</body>
</html>
        `;

        return {
            frameDocument,
            hasRemoteImages: remoteImages,
        };

    }, [html, showImages]);

    return (
        <div className="html-message">

            <iframe
                key={showImages ? "images-on" : "images-off"}
                className="message-iframe"
                title="Содержимое письма"
                sandbox="allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer"
                srcDoc={frameDocument}
            />

        </div>
    );
}
