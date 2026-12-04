import React, { useEffect, useState } from 'react';

function AnimatedDots({ interval = 500 }) {
    const [dots, setDots] = useState('');

    useEffect(() => {
        const maxDots = 3;
        let count = 0;

        const timer = setInterval(() => {
            count = (count + 1) % (maxDots + 1);
            setDots('.'.repeat(count));
        }, interval);

        return () => clearInterval(timer);
    }, [interval]);

    return <span>{dots}</span>;
}

export default AnimatedDots;
