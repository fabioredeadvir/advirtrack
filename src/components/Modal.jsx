import { useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import { Camera, X } from 'lucide-react';

export function Modal({ title, subtitle, onClose, children, wide = false }) {
  useEffect(() => {
    const closeOnEscape = event => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><section className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}><div className="modal-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={20} /></button></div>{children}</section></div>;
}

export function Scanner({ onScan, onClose, prefix = 'ADV' }) {
  const videoRef = useRef(null);
  const [error, setError] = useState('');
  const [tag, setTag] = useState('');
  useEffect(() => {
    let stream;
    let frame;
    let stopped = false;
    async function start() {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError('A câmera precisa de HTTPS ou localhost. Digite a tag abaixo.');
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        if (stopped) { stream.getTracks().forEach(track => track.stop()); return; }
        const video = videoRef.current;
        video.srcObject = stream;
        await video.play();
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', { willReadFrequently: true });
        const tick = () => {
          if (stopped) return;
          if (video.readyState >= 2 && video.videoWidth) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const image = context.getImageData(0, 0, canvas.width, canvas.height);
            const code = jsQR(image.data, image.width, image.height);
            const match = code?.data.trim().match(/^[A-Z][A-Z0-9]{0,11}-\d+$/i);
            if (match) { onScan(match[0].toUpperCase()); return; }
          }
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      } catch {
        if (!stopped) setError('Não foi possível acessar a câmera. Verifique a permissão ou digite a tag abaixo.');
      }
    }
    start();
    return () => { stopped = true; cancelAnimationFrame(frame); stream?.getTracks().forEach(track => track.stop()); };
  }, [onScan]);
  return <Modal title="Ler QR code" subtitle="Aponte a câmera para a etiqueta do equipamento." onClose={onClose}>
    <div className="scanner-video"><video ref={videoRef} playsInline muted /><div className="scanner-frame" />{error && <div className="scanner-error"><Camera size={24} /><span>{error}</span></div>}</div>
    <form onSubmit={event => { event.preventDefault(); onScan(tag.trim().toUpperCase()); }}><label>Ou digite a tag manualmente<input value={tag} onChange={event => setTag(event.target.value)} placeholder={`Ex.: ${prefix}-001`} pattern="[A-Za-z][A-Za-z0-9]{0,11}-[0-9]+" required /></label><button className="button primary full">Buscar equipamento</button></form>
  </Modal>;
}
