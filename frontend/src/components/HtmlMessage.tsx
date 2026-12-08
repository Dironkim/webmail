
import { useMemo, useEffect, useRef, useState } from "react";
import DOMPurify from "dompurify";

interface Props {
    html: string;
}

export default function HtmlMessage({ html }: Props) {
    const iframeRef = useRef<HTMLIFrameElement>(null);
    const [height, setHeight] = useState(500);

    const { frameDocument, token } = useMemo(() => {
        const token = Array.from(
            crypto.getRandomValues(new Uint8Array(24))
        )
            .map(value => value.toString(16).padStart(2, "0"))
            .join("");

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
                "template",
            ],

            FORBID_ATTR: [
                "srcset",
                "action",
                "formaction",
                "ping",
                "target",
                "background",
                "nonce",
            ],

            ALLOW_UNKNOWN_PROTOCOLS: false,
            SANITIZE_NAMED_PROPS: true,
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

        template.content.querySelectorAll("img").forEach(img => {
            const src = (
                img.getAttribute("src") || ""
            ).trim();

            let allowed = false;

            if (/^https:\/\//i.test(src)) {
                try {
                    const url = new URL(src);
                    allowed = url.protocol === "https:";
                } catch {
                    allowed = false;
                }
            } else if (/^data:/i.test(src)) {
                allowed =
                    /^data:image\/(png|jpeg|gif|webp);base64,/i
                        .test(src);
            }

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

        const safeHtml = template.innerHTML;

        const frameDocument = `
<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">

    <meta
        http-equiv="Content-Security-Policy"
        content="
            default-src 'none';
            script-src 'nonce-${token}';
            style-src 'unsafe-inline';
            img-src https: data:;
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
            height: auto !important;
            min-height: 0 !important;
            background: #ffffff;
        }

        body {
            margin: 0;
            padding: 0;
            height: auto !important;
            min-height: 0 !important;
            font-family: Arial, sans-serif;
            font-size: 14px;
            color: #222222;
            background: #ffffff;
            overflow-wrap: anywhere;
        }

        #webmail-content {
            display: flow-root !important;
            box-sizing: border-box !important;
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            padding: 16px;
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
    <div id="webmail-content">
        ${safeHtml}
    </div>

    <script nonce="${token}">
        (() => {
            const content = document.getElementById(
                "webmail-content"
            );

            if (!content) {
                return;
            }

            let previousHeight = 0;
            let scheduled = false;

            const sendHeight = () => {
                scheduled = false;

                const height = Math.ceil(
                    Math.max(
                        content.getBoundingClientRect().height,
                        content.scrollHeight
                    )
                ) + 2;

                if (height === previousHeight) {
                    return;
                }

                previousHeight = height;

                window.parent.postMessage(
                    {
                        type: "webmail-message-height",
                        token: "${token}",
                        height: height
                    },
                    ${JSON.stringify(window.location.origin)}
                );
            };

            const scheduleResize = () => {
                if (scheduled) {
                    return;
                }

                scheduled = true;
                requestAnimationFrame(sendHeight);
            };

            const observer = new ResizeObserver(
                scheduleResize
            );

            observer.observe(content);

            document.addEventListener(
                "load",
                scheduleResize,
                true
            );

            document.addEventListener(
                "error",
                scheduleResize,
                true
            );

            window.addEventListener(
                "resize",
                scheduleResize
            );

            window.addEventListener(
                "message",
                event => {
                    if (
                        event.source === window.parent &&
                        event.origin ===
                            ${JSON.stringify(window.location.origin)} &&
                        event.data?.type ===
                            "webmail-measure-request" &&
                        event.data?.token === "${token}"
                    ) {
                        previousHeight = 0;
                        scheduleResize();
                    }
                }
            );

            scheduleResize();
        })();
    </script>
</body>
</html>
        `;

        return {
            frameDocument,
            token,
        };

    }, [html]);

    useEffect(() => {
        const handleMessage = (event: MessageEvent) => {
            if (
                event.source !== iframeRef.current?.contentWindow ||
                event.origin !== "null"
            ) {
                return;
            }

            const data = event.data;

            if (
                !data ||
                data.type !== "webmail-message-height" ||
                data.token !== token
            ) {
                return;
            }

            if (
                typeof data.height !== "number" ||
                !Number.isFinite(data.height)
            ) {
                return;
            }

            const newHeight = Math.max(
                24,
                Math.min(50000, Math.ceil(data.height))
            );

            setHeight(previous =>
                previous === newHeight
                    ? previous
                    : newHeight
            );
        };

        window.addEventListener(
            "message",
            handleMessage
        );

        iframeRef.current?.contentWindow?.postMessage(
            {
                type: "webmail-measure-request",
                token,
            },
            "*"
        );

        return () => {
            window.removeEventListener(
                "message",
                handleMessage
            );
        };

    }, [token]);

    return (
        <div className="html-message">
            <iframe
                ref={iframeRef}
                key={token}
                className="message-iframe"
                title="Содержимое письма"
                sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
                referrerPolicy="no-referrer"
                srcDoc={frameDocument}
                style={{
                    height: `${height}px`,
                    minHeight: 0,
                    width: "100%",
                    border: "none",
                }}
                onLoad={() => {
                    iframeRef.current?.contentWindow?.postMessage(
                        {
                            type: "webmail-measure-request",
                            token,
                        },
                        "*"
                    );
                }}
            />
        </div>
    );
}
