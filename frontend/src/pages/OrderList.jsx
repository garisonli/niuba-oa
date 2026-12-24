import { useState, useEffect, useRef, useCallback } from 'react';
import { Table, Button, Input, Space, Card, Tag, message, DatePicker, Select, Modal, Popconfirm } from 'antd';
import { PlusOutlined, DeleteOutlined, ExportOutlined, SearchOutlined, FilterOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { orderAPI, optionsAPI } from '../services/api';
import { useMobile } from '../hooks/useMobile';
import InfiniteScroll from '../components/InfiniteScroll';
import MobileOrderCard from '../components/MobileOrderCard';
import dayjs from 'dayjs';

const { RangePicker } = DatePicker;

export default function OrderList() {
  const { isMobile } = useMobile();
  const navigate = useNavigate();

  // ─── 公用状态 ───
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(undefined);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [dateRange, setDateRange] = useState(null);
  const [coverTypeFilter, setCoverTypeFilter] = useState(undefined);
  const [fontTypeFilter, setFontTypeFilter] = useState(undefined);
  const [selectedOrderKeys, setSelectedOrderKeys] = useState([]);
  const [batchDeletingOrders, setBatchDeletingOrders] = useState(false);
  const [optionsData, setOptionsData] = useState({});
  const [hasMore, setHasMore] = useState(true);
  const searchDebounceRef = useRef(null);
  const [immediateSearch, setImmediateSearch] = useState('');

  // ─── 移动端筛选面板 ───
  const [filterOpen, setFilterOpen] = useState(false);

  const user = (() => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } })();
  const isAdmin = user.role === 'admin';

  // 加载下拉选项
  useEffect(() => {
    const load = async () => {
      const cats = ['cover_type', 'font_type'];
      const result = {};
      for (const cat of cats) {
        try { result[cat] = await optionsAPI.list(cat); } catch { result[cat] = []; }
      }
      setOptionsData(result);
    };
    load();
  }, []);

  // ─── 加载数据 ───
  const loadData = useCallback(async (p = 1, ps = 50, append = false) => {
    if (loading) return;
    setLoading(true);
    try {
      const params = {
        skip: (p - 1) * ps,
        limit: ps,
        search: immediateSearch || undefined,
        status: statusFilter || undefined,
        cover_type: coverTypeFilter || undefined,
        font_type: fontTypeFilter || undefined,
      };
      if (dateRange?.[0]) params.date_from = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.date_to = dateRange[1].format('YYYY-MM-DD');

      const res = await orderAPI.list(params);
      const items = res.items || res;
      if (append) {
        setOrders(prev => [...prev, ...items]);
      } else {
        setOrders(items);
      }
      const totalCount = res.total || 0;
      setTotal(totalCount);
      setHasMore((p * ps) < totalCount);
    } catch { message.error('加载订单列表失败'); }
    finally { setLoading(false); }
  }, [immediateSearch, statusFilter, coverTypeFilter, fontTypeFilter, dateRange, loading]);

  // ─── 初始加载 ───
  useEffect(() => {
    loadData(1, pageSize);
    setPage(1);
  }, [immediateSearch, statusFilter, coverTypeFilter, fontTypeFilter, dateRange]);

  // ─── 搜索防抖 ───
  const handleSearchChange = (value) => {
    setSearch(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setImmediateSearch(value);
      setPage(1);
    }, 400);
  };

  // ─── 无限滚动 ───
  const handleLoadMore = useCallback(() => {
    if (!hasMore || loading) return;
    const nextPage = page + 1;
    setPage(nextPage);
    loadData(nextPage, pageSize, true);
  }, [hasMore, loading, page, pageSize, loadData]);

  // ─── 桌面端翻页 ───
  const handleTableChange = (pagination) => {
    const p = pagination.current || 1;
    const ps = pagination.pageSize || 50;
    setPage(p);
    setPageSize(ps);
    loadData(p, ps);
  };

  // ─── 操作 ───
  const handleDeleteOrder = async (id) => {
    try {
      await orderAPI.delete(id);
      message.success('订单已删除');
      loadData(page, pageSize);
    } catch { message.error('删除失败'); }
  };

  const handleBatchDeleteOrders = () => {
    if (selectedOrderKeys.length === 0) return;
    Modal.confirm({
      title: '批量删除',
      content: `确定删除选中的 ${selectedOrderKeys.length} 个订单吗？`,
      onOk: async () => {
        setBatchDeletingOrders(true);
        try {
          const res = await orderAPI.batchDelete(selectedOrderKeys);
          message.success(`成功删除 ${res.deleted} 个订单`);
          setSelectedOrderKeys([]);
          loadData(page, pageSize);
        } catch { message.error('批量删除失败'); }
        finally { setBatchDeletingOrders(false); }
      },
    });
  };

  const handleExport = async () => {
    try {
      const params = {};
      if (dateRange?.[0]) params.date_from = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.date_to = dateRange[1].format('YYYY-MM-DD');
      const data = await orderAPI.export(params);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `订单导出_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      message.success('导出成功');
    } catch { message.error('导出失败'); }
  };

  // ─── 移动端筛选内容 ───
  const mobileFilters = (
    <div style={{ padding: '12px 16px', background: '#fff', borderBottom: '1px solid #f0f0f0' }}>
      <Space direction="vertical" style={{ width: '100%' }}>
        <RangePicker
          value={dateRange}
          onChange={(dates) => setDateRange(dates)}
          placeholder={['开始日期', '结束日期']}
          style={{ width: '100%' }}
          size="small"
        />
        <div style={{ display: 'flex', gap: 8 }}>
          <Select
            placeholder="封面类型"
            value={coverTypeFilter}
            onChange={(v) => { setCoverTypeFilter(v); setPage(1); }}
            allowClear
            size="small"
            style={{ flex: 1 }}
            options={(optionsData.cover_type || []).map(o => ({ label: o.label, value: o.label }))}
          />
          <Select
            placeholder="套字类型"
            value={fontTypeFilter}
            onChange={(v) => { setFontTypeFilter(v); setPage(1); }}
            allowClear
            size="small"
            style={{ flex: 1 }}
            options={(optionsData.font_type || []).map(o => ({ label: o.label, value: o.label }))}
          />
        </div>
        <Select
          placeholder="订单状态"
          value={statusFilter}
          onChange={(v) => { setStatusFilter(v); setPage(1); }}
          allowClear
          size="small"
          style={{ width: '100%' }}
          options={[
            { label: '待备货', value: 'pending' },
            { label: '生产中', value: 'production' },
            { label: '已发货', value: 'shipped' },
            { label: '已完成', value: 'done' },
          ]}
        />
      </Space>
    </div>
  );

  // ─── 桌面端列定义 ───
  const allColumns = [
    { title: '订单ID', dataIndex: 'id', width: 80 },
    { title: '下单日期', dataIndex: 'order_date', width: 110, render: (v) => v || '-' },
    {
      title: '客户名称', dataIndex: 'customer_name', width: 160, ellipsis: true,
      render: (text, record) => (
        <a onClick={() => navigate(`/orders/${record.id}`)}>{text}</a>
      ),
    },
    { title: '旺旺号', dataIndex: 'wangwang', width: 130, ellipsis: true },
    { title: '封面类型', dataIndex: 'cover_type', width: 100 },
    { title: '封面名称', dataIndex: 'cover_name', width: 100, ellipsis: true },
    { title: '套字类型', dataIndex: 'font_type', width: 100 },
    { title: '封面张数', dataIndex: 'total_quantity', width: 70, render: (v) => v || 0 },
    { title: '预计交货', dataIndex: 'expected_delivery_date', width: 110, render: (v) => v || '-' },
    {
      title: '状态', dataIndex: 'status', width: 100,
      render: (v, record) => (
        <Select
          value={v || 'pending'}
          size="small"
          style={{ width: 100 }}
          onChange={async (newStatus) => {
            try {
              await orderAPI.updateStatus(record.id, newStatus);
              message.success('状态已更新');
              loadData(page, pageSize);
            } catch { message.error('更新失败'); }
          }}
          options={[
            { label: '待备货', value: 'pending' },
            { label: '生产中', value: 'production' },
            { label: '已发货', value: 'shipped' },
            { label: '已完成', value: 'done' },
          ]}
        />
      ),
    },
    ...(isAdmin ? [{
      title: '操作', width: 80,
      render: (_, record) => (
        <Popconfirm title="确定删除此订单?" onConfirm={() => handleDeleteOrder(record.id)}>
          <Button size="small" type="link" danger icon={<DeleteOutlined />}>删除</Button>
        </Popconfirm>
      ),
    }] : []),
  ];

  // ─── 移动端 ───
  if (isMobile) {
    return (
      <div className="page-container">
        {/* 搜索栏 */}
        <div style={{ background: '#fff', padding: '12px 16px', borderBottom: '1px solid #f0f0f0' }}>
          <Input.Search
            placeholder="🔍 搜客户名 / 旺旺号"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            onSearch={(v) => { handleSearchChange(v); }}
            enterButton={false}
            size="large"
            style={{ width: '100%' }}
          />
        </div>

        {/* 筛选快捷按钮 */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 16px',
          background: '#fff',
          borderBottom: '1px solid #f0f0f0',
          fontSize: 13,
          color: '#666',
        }}>
          <span>{total > 0 ? `共 ${total} 条` : ''}</span>
          <Button
            size="small"
            icon={<FilterOutlined />}
            onClick={() => setFilterOpen(!filterOpen)}
            type={filterOpen ? 'primary' : 'default'}
          >
            筛选
          </Button>
        </div>

        {filterOpen && mobileFilters}

        {/* 批量删除 */}
        {selectedOrderKeys.length > 0 && (
          <div style={{ padding: '8px 16px', background: '#f0f0ff', borderBottom: '1px solid #e0e0ff' }}>
            <Button size="small" danger icon={<DeleteOutlined />} onClick={handleBatchDeleteOrders} loading={batchDeletingOrders}>
              批量删除 ({selectedOrderKeys.length})
            </Button>
          </div>
        )}

        {/* 卡片列表 */}
        {orders.length === 0 && !loading ? (
          <div className="empty-state">
            <div className="empty-state-icon">📋</div>
            <div className="empty-state-text">{immediateSearch ? '未找到匹配订单' : '暂无订单'}</div>
          </div>
        ) : (
          <InfiniteScroll
            onLoadMore={handleLoadMore}
            hasMore={hasMore}
            loading={loading}
            endMessage={<div />}
          >
            {orders.map(o => (
              <MobileOrderCard
                key={o.id}
                order={o}
                onClick={(id) => navigate(`/orders/${id}`)}

              />
            ))}
          </InfiniteScroll>
        )}

        {/* 浮动新增 */}
        {isAdmin && (
          <div style={{ position: 'fixed', right: 16, bottom: 20, zIndex: 100 }}>
            <Button
              type="primary"
              shape="circle"
              size="large"
              icon={<PlusOutlined />}
              onClick={() => navigate('/orders/new')}
              style={{ width: 56, height: 56, boxShadow: '0 4px 12px rgba(79,70,229,0.4)', fontSize: 22 }}
            />
          </div>
        )}
      </div>
    );
  }

  // ─── 桌面端 ───
  return (
    <div className="page-container">
      <Card
        title="订单记录"
        extra={
          <Space wrap>
            <Input.Search
              placeholder="搜索客户名/旺旺号"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onSearch={(v) => { setImmediateSearch(v); setPage(1); }}
              style={{ width: 220 }}
              enterButton
            />
            <RangePicker
              value={dateRange}
              onChange={(dates) => setDateRange(dates)}
              placeholder={['开始日期', '结束日期']}
            />
            <Select
              placeholder="封面类型"
              value={coverTypeFilter}
              onChange={(v) => { setCoverTypeFilter(v); setPage(1); loadData(1, pageSize); }}
              allowClear
              style={{ width: 120 }}
              options={(optionsData.cover_type || []).map(o => ({ label: o.label, value: o.label }))}
            />
            <Select
              placeholder="套字类型"
              value={fontTypeFilter}
              onChange={(v) => { setFontTypeFilter(v); setPage(1); loadData(1, pageSize); }}
              allowClear
              style={{ width: 130 }}
              options={(optionsData.font_type || []).map(o => ({ label: o.label, value: o.label }))}
            />
            {selectedOrderKeys.length > 0 && (
              <Button danger icon={<DeleteOutlined />} onClick={handleBatchDeleteOrders} loading={batchDeletingOrders}>
                批量删除 ({selectedOrderKeys.length})
              </Button>
            )}
            <Button icon={<ExportOutlined />} onClick={handleExport}>导出</Button>
            {isAdmin && (
              <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/orders/new')}>
                新增订单
              </Button>
            )}
          </Space>
        }
      >
        <Table
          rowSelection={isAdmin ? { selectedRowKeys: selectedOrderKeys, onChange: setSelectedOrderKeys } : undefined}
          dataSource={orders}
          columns={allColumns}
          rowKey="id"
          loading={loading}
          onChange={handleTableChange}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: ['20', '50', '100', '200'],
            showTotal: (t) => `共 ${t} 条`,
          }}
          size="small"
          scroll={{ x: 1300 }}
        />
      </Card>
    </div>
  );
}
