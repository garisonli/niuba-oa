import { useState, useEffect } from 'react';

/**
 * 响应式 Hook：检测当前是否为移动端
 * @param {number} breakpoint - 断点宽度 (默认 768px)
 * @returns {{ isMobile: boolean, isTablet: boolean, screenWidth: number }}
 */
export function useMobile(breakpoint = 768) {
  const [screenSize, setScreenSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });

  useEffect(() => {
    let ticking = false;
    const handleResize = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          setScreenSize({
            width: window.innerWidth,
            height: window.innerHeight,
          });
          ticking = false;
        });
        ticking = true;
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return {
    isMobile: screenSize.width < breakpoint,
    isTablet: screenSize.width >= breakpoint && screenSize.width < 1024,
    screenWidth: screenSize.width,
  };
}
