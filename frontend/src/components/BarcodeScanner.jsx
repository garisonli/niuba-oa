import { useEffect, useRef, useState } from 'react';
import { Modal, message } from 'antd';
import { ScanOutlined } from '@ant-design/icons';

/**
 * 快递单号扫码输入组件
 * 安卓 Chrome：原生 BarcodeDetector（秒识）
 * iOS Safari 等：zxing-wasm（WASM 解码，比 html5-qrcode 快很多）
 */
export default function BarcodeScanner({ onScan, value = '', placeholder = '扫码或输入快递单号', autoFocus = true }) {
  const [scanOpen, setScanOpen] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const [scanning, setScanning] = useState(false);

  const stopScan = () => {
    setScanOpen(false);
    setScanning(false);
    if (rafRef.current) { cancelAnimationFrame(rafRef.current); rafRef.current = null; }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
  };

  const startNative = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    streamRef.current = stream;
    const video = videoRef.current;
    video.srcObject = stream;
    await video.play();
    const detector = new window.BarcodeDetector({
      formats: ['code_128', 'code_39', 'code_93', 'ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf', 'codabar', 'qr_code'],
    });
    const tick = async () => {
      if (!streamRef.current) return;
      try {
        const codes = await detector.detect(video);
        if (codes && codes.length > 0) {
          const text = String(codes[0].rawValue || '').trim();
          if (text && onScan) onScan(text);
          stopScan();
          return;
        }
      } catch { /* frame not ready */ }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const startWasm = async () => {
    const { readBarcodes, prepareZXingModule } = await import('zxing-wasm/reader');
    prepareZXingModule({
      overrides: {
        locateFile: (path, prefix) => path.endsWith('.wasm') ? '/wasm/zxing_reader.wasm' : prefix + path,
      },
      fireImmediately: true,
    });
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
    });
    streamRef.current = stream;
    const video = videoRef.current;
    video.srcObject = stream;
    await video.play();
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let busy = false;
    const tick = async () => {
      if (!streamRef.current) return;
      if (!busy && video.videoWidth > 0) {
        busy = true;
        try {
          canvas.width = video.videoWidth;
          canvas.height = video.videoHeight;
          ctx.drawImage(video, 0, 0);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const results = await readBarcodes(imageData, {
            formats: ['Code128', 'Code39', 'Code93', 'EAN13', 'EAN8', 'UPCA', 'UPCE', 'ITF', 'Codabar', 'QRCode'],
            tryHarder: true,
            tryRotate: true,
            tryInvert: true,
            maxNumberOfSymbols: 1,
          });
          if (results && results.length > 0) {
            const text = String(results[0].text || '').trim();
            if (text && onScan) onScan(text);
            stopScan();
            return;
          }
        } catch { /* frame not ready */ }
        busy = false;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const startScan = () => {
    setScanOpen(true);
    setScanning(true);
    setTimeout(async () => {
      try {
        if ('BarcodeDetector' in window) {
          await startNative();
        } else {
          await startWasm();
        }
      } catch {
        message.warning('无法调用相机，请允许摄像头权限后重试');
        setScanning(false);
      }
    }, 200);
  };

  useEffect(() => () => stopScan(), []);

  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <input
        value={value}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(e) => onScan?.(e.target.value)}
        style={{
          flex: 1,
          height: 36,
          padding: '4px 10px',
          border: '1px solid #d9d9d9',
          borderRadius: 8,
          fontSize: 14,
          outline: 'none',
          background: '#fff',
        }}
      />
      <button
        type="button"
        onClick={scanning ? stopScan : startScan}
        style={{
          height: 36,
          padding: '0 12px',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          border: '1px solid ' + (scanning ? '#4F46E5' : '#d9d9d9'),
          background: scanning ? '#f0f0ff' : '#fff',
          color: scanning ? '#4F46E5' : '#555',
          borderRadius: 8,
          cursor: 'pointer',
          fontSize: 14,
          whiteSpace: 'nowrap',
        }}
      >
        <ScanOutlined style={{ fontSize: 15 }} />
        <span>{scanning ? '停止' : '扫码'}</span>
      </button>
      <Modal title="扫描快递单号" open={scanOpen} onCancel={stopScan} footer={null} width="90%" destroyOnClose>
        <video ref={videoRef} style={{ width: '100%', borderRadius: 8, background: '#000', display: 'block' }} muted playsInline />
        <div style={{ marginTop: 12, fontSize: 12, color: '#888', textAlign: 'center' }}>
          将快递单放入画面即可自动识别，无需对准
        </div>
      </Modal>
    </div>
  );
}
