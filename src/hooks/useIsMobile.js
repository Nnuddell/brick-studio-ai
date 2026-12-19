import { useEffect, useState } from 'react';

export function useIsMobile(breakpoint = 768) {
  const getSize = () => {
    const w = typeof window !== 'undefined' ? window.innerWidth : 1280;
    return {
      isMobile: w < breakpoint,
      isTablet: w >= breakpoint && w < 1080,
      width: w
    };
  };

  const [size, setSize] = useState(getSize);

  useEffect(() => {
    const onResize = () => setSize(getSize());
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [breakpoint]);

  return size;
}
