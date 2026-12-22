import React, { useState, useEffect } from 'react';
import { formatCountdown } from '../../utils/timeUtils';

const CountdownTimer: React.FC<{ targetDate: string }> = ({ targetDate }) => {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const interval = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(interval);
    }, []);
    const timeLeft = formatCountdown(new Date(targetDate).getTime() - now);
    return <span className="font-mono text-xl sm:text-2xl font-bold text-cyan-600 dark:text-cyan-400">{timeLeft}</span>;
};

export default CountdownTimer;
