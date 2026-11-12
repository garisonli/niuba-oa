import { useEffect, useRef, useCallback } from 'react';
import { Spin } from 'antd';

/**
 * 无限滚动组件
 * 用 Intersection Observer 监听文档滚动到底部
 * 不设 overflow/height，让页面自然滚动，避免触摸事件冲突
 */
export default function InfiniteScroll({
  onLoadMore,
  hasMore = false,
  loading = false,
  loader = <div className="infinite-scroll-loading"><Spin size="small" /> 加载更多...</div>,
  endMessage = <div className="infinite-scroll-loading" style={{ color: '#bbb' }}>— 已加载全部 —</div>,
  threshold = 200,
  children,
}) {
  const sentinelRef = useRef(null);

  const handleIntersect = useCallback(([entry]) => {
    if (entry.isIntersecting && hasMore && !loading) {
      onLoadMore?.();
    }
  }, [hasMore, loading, onLoadMore]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(handleIntersect, {
      rootMargin: `${threshold}px 0px`,
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [handleIntersect, threshold]);

  return (
    <>
      {children}
      <div ref={sentinelRef} className="load-more-sentinel" />
      {loading && loader}
      {!hasMore && !loading && endMessage}
    </>
  );
}
