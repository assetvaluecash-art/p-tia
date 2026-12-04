import { Tooltip } from "@mui/material";
import { useRef, useState, useEffect } from "react";

const EllipsisText = ({ text, isCollapsed, onClick }) => {
    const textRef = useRef(null);
    const [showTooltip, setShowTooltip] = useState(false);

    useEffect(() => {
        const el = textRef.current;
        if (el) {
            setShowTooltip(el.scrollWidth > el.clientWidth);
        }
    }, [text, isCollapsed]);

    const content = (
        <span
            ref={textRef}
            onClick={onClick}
            style={{
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                display: "block",

            }}
        >
            {text}
        </span>
    );

    return showTooltip ? (
        <Tooltip title={text}>
            {content}
        </Tooltip>
    ) : content;
};

export default EllipsisText