import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import MainLayout from './layouts/MainLayout';
import CustomerList from './pages/CustomerList';
import CustomerDetail from './pages/CustomerDetail';
import OrderList from './pages/OrderList';
import OrderDetail from './pages/OrderDetail';
import CoverPrintList from './pages/CoverPrintList';
import CoverPrintDetail from './pages/CoverPrintDetail';
import InnerCertList from './pages/InnerCertList';
import InnerCertDetail from './pages/InnerCertDetail';
import NotebookPrintList from './pages/NotebookPrintList';
import NotebookPrintDetail from './pages/NotebookPrintDetail';
import ExpressWeightList from './pages/ExpressWeightList';
import ProblemPieceList from './pages/ProblemPieceList';
import SettingsPage from './pages/SettingsPage';
import CompanyLedger from './pages/CompanyLedger';
import PersonalLedger from './pages/PersonalLedger';
import { ConfigProvider, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';

function App() {
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        // ── 品牌色系: 温暖可靠的靛蓝 + 活力橙 ──
        token: {
          colorPrimary: '#4F46E5',
          colorSuccess: '#10B981',
          colorWarning: '#F59E0B',
          colorError: '#EF4444',
          colorInfo: '#4F46E5',
          borderRadius: 8,
          fontFamily: `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, 'Noto Sans SC', sans-serif`,
          fontSize: 14,
          controlHeight: 36,
          colorBgLayout: '#f0f2f5',
          colorBgContainer: '#ffffff',
          boxShadow: '0 1px 3px 0 rgba(0,0,0,0.04), 0 1px 2px -1px rgba(0,0,0,0.06)',
          colorBorderSecondary: '#e5e7eb',
        },
        components: {
          Card: {
            paddingLG: 20,
            paddingSM: 14,
            borderRadiusLG: 12,
            boxShadowTertiary: '0 1px 3px 0 rgba(0,0,0,0.04)',
          },
          Table: {
            borderRadius: 8,
            headerBg: '#f8fafc',
            headerColor: '#374151',
            rowHoverBg: '#f0f0ff',
          },
          Button: {
            borderRadius: 8,
            controlHeight: 36,
            controlHeightSM: 30,
          },
          Input: {
            borderRadius: 8,
            controlHeight: 36,
          },
          Select: {
            borderRadius: 8,
            controlHeight: 36,
          },
          Modal: {
            borderRadiusLG: 12,
          },
        },
        // ── 浅色模式下微调 ──
        algorithm: theme.defaultAlgorithm,
      }}
    >
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/" element={<MainLayout />}>
            <Route index element={<Navigate to="/orders" replace />} />
            <Route path="customers" element={<CustomerList />} />
            <Route path="customers/:id" element={<CustomerDetail />} />
            <Route path="orders" element={<OrderList />} />
            <Route path="orders/:id" element={<OrderDetail />} />
            <Route path="cover-print" element={<CoverPrintList />} />
            <Route path="cover-print/:id" element={<CoverPrintDetail />} />
            <Route path="inner-cert" element={<InnerCertList />} />
            <Route path="inner-cert/:id" element={<InnerCertDetail />} />
            <Route path="notebook-print" element={<NotebookPrintList />} />
            <Route path="notebook-print/:id" element={<NotebookPrintDetail />} />
            <Route path="express-weight" element={<ExpressWeightList />} />
            <Route path="problem-piece" element={<ProblemPieceList />} />
            <Route path="company-ledger" element={<CompanyLedger />} />
            <Route path="personal-ledger" element={<PersonalLedger />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    </ConfigProvider>
  );
}

export default App;
