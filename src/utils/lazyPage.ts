import { ComponentType, createElement, lazy, LazyExoticComponent } from 'react';

// React.lazy 會記住失敗的結果；進入下一頁時換一個新的，讓該頁可以重新下載
const resets = new Set<() => void>();

export const retryFailedPages = () => {
    resets.forEach(reset => reset());
    resets.clear();
};

export const lazyPage = <P extends object>(load: () => Promise<{ default: ComponentType<P> }>) => {
    const create = (): LazyExoticComponent<ComponentType<P>> => lazy(() => load().catch(error => {
        resets.add(() => { Page = create(); });
        throw error;
    }));
    let Page = create();
    return (props: P) => createElement(Page as ComponentType<P>, props);
};
