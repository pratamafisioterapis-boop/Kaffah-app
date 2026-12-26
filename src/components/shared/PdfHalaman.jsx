import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Loader2 } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

// Renders the PDF onto <canvas> via pdf.js instead of <iframe src={blobUrl}>.
// Mobile Chrome's embedded PDF viewer frequently refuses to render blob:
// URLs inside an iframe and shows a generic "open externally" file card
// instead — rendering to canvas ourselves sidesteps that entirely.
const PdfHalaman = ({ url }) => {
  const containerRef = useRef(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!url) return undefined;

    let cancelled = false;
    let pdfDoc = null;
    setLoading(true);
    setError(null);

    (async () => {
      try {
        // Fetch on the main thread and hand pdf.js the bytes: iOS WebKit workers
        // often can't open blob: URLs ("Unexpected server response (0)").
        const res = await fetch(url);
        const data = new Uint8Array(await res.arrayBuffer());
        if (cancelled) return;
        pdfDoc = await pdfjsLib.getDocument({ data }).promise;
        if (cancelled || !containerRef.current) return;

        containerRef.current.innerHTML = '';
        const containerWidth = containerRef.current.clientWidth || 800;

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
          if (cancelled) return;
          const page = await pdfDoc.getPage(pageNum);
          const baseViewport = page.getViewport({ scale: 1 });
          const scale = containerWidth / baseViewport.width;
          const viewport = page.getViewport({ scale });

          // Render at devicePixelRatio so text stays crisp on high-DPI phone
          // screens instead of looking blurry/pixelated at CSS resolution.
          const outputScale = window.devicePixelRatio || 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width * outputScale);
          canvas.height = Math.floor(viewport.height * outputScale);
          canvas.style.width = `${viewport.width}px`;
          canvas.style.height = `${viewport.height}px`;
          canvas.className = 'shadow-sm mx-auto block';
          canvas.style.marginBottom = '12px';
          containerRef.current.appendChild(canvas);

          const ctx = canvas.getContext('2d');
          const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;
          await page.render({ canvasContext: ctx, viewport, transform }).promise;
        }
      } catch (err) {
        if (!cancelled) setError(err?.message || 'Gagal memuat pratinjau PDF.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      pdfDoc?.destroy();
    };
  }, [url]);

  return (
    <>
      {loading && (
        <div className="flex justify-center py-10">
          <Loader2 className="w-6 h-6 animate-spin text-slate-500" />
        </div>
      )}
      {error && <p className="text-center text-sm text-red-600 py-10">{error}</p>}
      <div ref={containerRef} />
    </>
  );
};

export default PdfHalaman;
