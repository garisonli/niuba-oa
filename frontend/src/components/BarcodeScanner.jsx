import { useEffect, useRef, useState } from 'react';
import { Modal, message } from 'antd';
import { ScanOutlined } from '@ant-design/icons';
import { Html5Qrcode } from 'html5-qrcode';

/**
 * 快递单号扫码输入组件
 * 用法：<BarcodeScanner onScan={(text) => setNo(text)} placeholder="扫码或输入单号" />
 * 内部渲染一个输入框 + 扫码按钮 + 摄像头 Modal
 */
export default function BarcodeScanner({ onScan, value = '', placeholder = '扫码或输入快递单号', autoFocus = true }) {
  const [scanOpen, setScanOpen] = useState(false);
  const scannerRef = useRef(null);
  const [scanning, setScanning] = useState(false);

  const stopScan = () => {
    setScanOpen(false);
    setScanning(false);
    if (scannerRef.current) {
      try {
        scannerRef.current.stop().then(() => scannerRef.current.clear()).catch(() => {});
      } catch {
        /* ignore */
      }
      scannerRef.current = null;
    }
  };

  const startScan = () => {
    setScanOpen(true);
    setScanning(true);
    setTimeout(async () => {
      try {
        const scanner = new Html5Qrcode('qrbox');
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decoded) => {
            if (decoded && onScan) onScan(String(decoded).trim());
            stopScan();
          },
          () => {}
        );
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
      <Modal title="扫描快递单号" open={scanOpen} onCancel={stopScan} footer={null} width={360} destroyOnClose>
        <div id="qrbox" style={{ width: '100%', minHeight: 280 }} />
        <div style={{ marginTop: 12, fontSize: 12, color: '#888', textAlign: 'center' }}>
          将快递单号条码对准框内，扫到后自动填入
        </div>
      </Modal>
    </div>
  );
}
