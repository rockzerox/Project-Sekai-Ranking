import React, { useEffect, useState } from 'react';
import LoadingSpinner from './LoadingSpinner';

const DELAY_MS = 200;

/** 頁面程式下載中；很快就載完時不顯示，避免閃一下 */
const PageLoading: React.FC = () => {
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => setVisible(true), DELAY_MS);
        return () => clearTimeout(timer);
    }, []);

    return visible ? <LoadingSpinner /> : null;
};

export default PageLoading;
