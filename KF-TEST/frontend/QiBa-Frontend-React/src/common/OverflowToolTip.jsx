import React, { useRef, useState, useEffect } from 'react';
import Tooltip from '@mui/material/Tooltip';

const OverflowTooltip = ({ text }) => {
  const textRef = useRef(null);
  const [isOverflow, setIsOverflow] = useState(false);

  useEffect(() => {
    if (textRef.current) {
      setIsOverflow(textRef.current.scrollWidth > textRef.current.clientWidth);
    }
  }, [text]);

  const content = (
    <span
      ref={textRef}
      style={{
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        display: 'block',
        width: '100%',
        textTransform: 'capitalize'
      }}
    >
      {text}
    </span>
  );

  return isOverflow ? (
    <Tooltip title={text} arrow placement="right">
      {content}
    </Tooltip>
  ) : (
    content
  );
};

export default OverflowTooltip;