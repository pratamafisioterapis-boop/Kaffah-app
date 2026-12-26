import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { Textarea } from '@/components/ui/textarea';

/** Textarea yang tingginya mengikuti isi, jadi teks panjang tidak terpotong dan tidak perlu digulir. */
const AutoGrowTextarea = ({ value, ...props }) => {
  const ref = useRef(null);
  const ukur = () => {
    const el = ref.current;
    if (!el || !el.offsetWidth) return; // sedang disembunyikan: tingginya terbaca 0
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight + 2}px`;
  };
  useLayoutEffect(ukur, [value]);
  // Diukur lagi saat baru tampil atau lebarnya berubah, karena teks bisa terisi ketika kolomnya tersembunyi.
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return undefined;
    let lebar = ref.current.offsetWidth;
    const ro = new ResizeObserver(() => {
      const kini = ref.current?.offsetWidth || 0;
      if (kini !== lebar) { lebar = kini; ukur(); }
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return <Textarea ref={ref} value={value} {...props} />;
};

export default AutoGrowTextarea;
