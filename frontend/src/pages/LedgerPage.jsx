import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Card, Table, Button, Input, Space, Tag, message, DatePicker, Select, Modal, Form,
  Popconfirm, Statistic, Row, Col, Tabs, Empty, Spin,
} from 'antd';
import {
  PlusOutlined, DeleteOutlined, SearchOutlined, FilterOutlined,
  ArrowUpOutlined, ArrowDownOutlined, PieChartOutlined, BarChartOutlined,
} from '@ant-design/icons';
import { useMobile } from '../hooks/useMobile';
import InfiniteScroll from '../components/InfiniteScroll';
import MobileLedgerCard from '../components/MobileLedgerCard';
import { ledgerAPI } from '../services/api';
import dayjs from 'dayjs';
import locale from 'antd/es/date-picker/locale/zh_CN';

const { RangePicker } = DatePicker;

const RECORD_TYPE_MAP = {
  income: { label: '收入', color: 'green' },
  expense: { label: '支出', color: 'red' },
};

// 简单的饼图组件（纯 CSS + inline SVG）
function SimplePieChart({ data, width = 320, height = 240 }) {
  if (!data || data.length === 0) return <Empty description="暂无数据" />;

  const total = data.reduce((s, d) => s + d.total, 0);
  if (total === 0) return <Empty description="暂无数据" />;

  // SVG pie chart
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(cx, cy) - 30;
  const colors = [
    '#4F46E5', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6',
    '#06B6D4', '#F97316', '#EC4899', '#14B8A6', '#6366F1',
  ];

  let cumulativePercent = 0;
  const slices = data.map((d, i) => {
    const percent = d.total / total;
    const percentDisplay = percent * 100;
    const startAngle = cumulativePercent * 360;
    cumulativePercent += percent;
    const endAngle = cumulativePercent * 360;

    const startRad = ((startAngle - 90) * Math.PI) / 180;
    const endRad = ((endAngle - 90) * Math.PI) / 180;

    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy + r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy + r * Math.sin(endRad);

    const largeArc = percent > 0.5 ? 1 : 0;

    const pathData = percent >= 1
      ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.001} ${cy - r} A ${r} ${r} 0 1 1 ${cx} ${cy - r}`
      : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;

    return { pathData, color: colors[i % colors.length], label: d.category, percent: percentDisplay, total: d.total };
  });

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 24, flexWrap: 'wrap' }}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        {slices.map((slice, i) => (
          <g key={i}>
            <path d={slice.pathData} fill={slice.color} stroke="#fff" strokeWidth="2" />
            <title>{slice.label}: {slice.total.toFixed(2)} ({slice.percent.toFixed(1)}%)</title>
          </g>
        ))}
      </svg>
      <div>
        {slices.map((slice, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, fontSize: 12 }}>
            <div style={{ width: 10, height: 10, borderRadius: 2, background: slice.color }} />
            <span style={{ minWidth: 60 }}>{slice.label}</span>
            <span style={{ color: '#666' }}>{slice.percent.toFixed(1)}%</span>
            <span style={{ fontWeight: 500 }}>¥{slice.total.toFixed(2)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function SummaryBar({ records, ledgerType }) {
  const thisYear = new Date().getFullYear();
  const thisMonth = new Date().getMonth() + 1;

  // 公司：从当前筛选结果计算
  if (ledgerType === 'company') {
    const inc = records.filter(r => r.record_type === 'income').reduce((s, r) => s + (r.amount || 0), 0);
    const exp = records.filter(r => r.record_type === 'expense').reduce((s, r) => s + (r.amount || 0), 0);
    const net = inc - exp;
    return (
      <Row gutter={[8, 8]} style={{ marginBottom: 12 }}>
        <Col xs={24} sm={8}>
          <Card size="small" styles={{ body: { background: '#f0fdf4', borderRadius: 8, padding: '10px 16px' } }}>
            <Statistic
              title={<span style={{ fontSize:12,color:'#666' }}>📆 {thisYear}年收入</span>}
              value={inc} precision={2}
              prefix={<span style={{ fontSize:18,fontWeight:700,color:'#10B981' }}>¥</span>}
              valueStyle={{ fontSize:22,fontWeight:800,color:'#059669' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" styles={{ body: { background: '#fef2f2', borderRadius: 8, padding: '10px 16px' } }}>
            <Statistic
              title={<span style={{ fontSize:12,color:'#666' }}>📆 {thisYear}年支出</span>}
              value={exp} precision={2}
              prefix={<span style={{ fontSize:18,fontWeight:700,color:'#EF4444' }}>¥</span>}
              valueStyle={{ fontSize:22,fontWeight:800,color:'#DC2626' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" styles={{ body: { background: net >= 0 ? '#f0fdf4' : '#fef2f2', borderRadius: 8, padding: '10px 16px' } }}>
            <Statistic
              title={<span style={{ fontSize:12,color:'#666' }}>📆 {thisYear}年盈亏</span>}
              value={net} precision={2}
              prefix={<span style={{ fontSize:18,fontWeight:700,color: net >= 0 ? '#10B981' : '#EF4444' }}>¥</span>}
              valueStyle={{ fontSize:22,fontWeight:800,color: net >= 0 ? '#059669' : '#DC2626' }}
            />
          </Card>
        </Col>
      </Row>
    );
  }

  // 个人：从当前筛选结果计算当月/当年/筛选总计
  const monthExp = records
    .filter(r => { const d = new Date(r.record_date); return d.getFullYear() === thisYear && (d.getMonth() + 1) === thisMonth; })
    .reduce((s, r) => s + (r.amount || 0), 0);
  const yearExp = records
    .filter(r => { const d = new Date(r.record_date); return d.getFullYear() === thisYear; })
    .reduce((s, r) => s + (r.amount || 0), 0);
  const filteredTotal = records.reduce((s, r) => s + (r.amount || 0), 0);

  return (
    <Row gutter={[8, 8]} style={{ marginBottom: 12 }}>
      <Col xs={24} sm={8}>
        <Card size="small" styles={{ body: { background: '#fef2f2', borderRadius: 8, padding: '10px 16px' } }}>
          <Statistic
            title={<span style={{ fontSize:12,color:'#666' }}>📅 {thisMonth}月支出</span>}
            value={monthExp} precision={2}
            prefix={<ArrowDownOutlined style={{ fontSize:16,color:'#EF4444' }} />}
            suffix={<span style={{ fontSize:14,color:'#EF4444',fontWeight:600 }}>¥</span>}
            valueStyle={{ fontSize:22,fontWeight:800,color:'#DC2626' }}
          />
        </Card>
      </Col>
      <Col xs={24} sm={8}>
        <Card size="small" styles={{ body: { background: '#fef2f2', borderRadius: 8, padding: '10px 16px' } }}>
          <Statistic
            title={<span style={{ fontSize:12,color:'#666' }}>📆 {thisYear}年支出</span>}
            value={yearExp} precision={2}
            prefix={<ArrowDownOutlined style={{ fontSize:16,color:'#EF4444' }} />}
            suffix={<span style={{ fontSize:14,color:'#EF4444',fontWeight:600 }}>¥</span>}
            valueStyle={{ fontSize:22,fontWeight:800,color:'#DC2626' }}
          />
        </Card>
      </Col>
      <Col xs={24} sm={8}>
        <Card size="small" styles={{ body: { background: '#eff6ff', borderRadius: 8, padding: '10px 16px' } }}>
          <Statistic
            title={<span style={{ fontSize:12,color:'#666' }}>🔍 筛选总计</span>}
            value={filteredTotal} precision={2}
            prefix={<span style={{ fontSize:18,fontWeight:700,color:'#2563EB' }}>¥</span>}
            valueStyle={{ fontSize:22,fontWeight:800,color:'#2563EB' }}
          />
        </Card>
      </Col>
    </Row>
  );
}

export default function LedgerPage({ ledgerType, title, ledgerLabel }) {
  const { isMobile } = useMobile();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState(null);
  const [categoryFilter, setCategoryFilter] = useState(undefined);
  const [typeFilter, setTypeFilter] = useState(undefined);
  const [selectedKeys, setSelectedKeys] = useState([]);

  // 移动端无限滚动
  const [hasMore, setHasMore] = useState(true);
  const searchDebounceRef = useRef(null);

  // 选项数据
  const [optionsData, setOptionsData] = useState({ income_categories: [], expense_categories: [] });

  // 弹窗
  const [modalOpen, setModalOpen] = useState(false);
  const [editRecord, setEditRecord] = useState(null);
  const [form] = Form.useForm();

  // 统计数据
  const [statsTab, setStatsTab] = useState('records');
  const [yearlyStats, setYearlyStats] = useState(null);
  const [catStatsIncome, setCatStatsIncome] = useState(null);
  const [catStatsExpense, setCatStatsExpense] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);
  const [statsYear, setStatsYear] = useState(dayjs().year());

  // 分类联动数据
  const [availableCategories, setAvailableCategories] = useState([]);
  const [availableItems, setAvailableItems] = useState([]);
  const [selectedRecordType, setSelectedRecordType] = useState('expense');

  // 加载选项数据
  const loadOptions = useCallback(async () => {
    try {
      const data = await ledgerAPI.options(ledgerType);
      setOptionsData(data);
    } catch (_e) {
      message.error('加载分类选项失败');
    }
  }, [ledgerType]);

  const loadRecords = useCallback(async (p = 1, ps = 50, append = false) => {
    setLoading(true);
    try {
      const params = {
        ledger_type: ledgerType,
        skip: (p - 1) * ps,
        limit: ps,
        search: search || undefined,
        record_type: typeFilter || undefined,
        category: categoryFilter || undefined,
      };
      if (dateRange?.[0]) params.date_from = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.date_to = dateRange[1].format('YYYY-MM-DD');

      const res = await ledgerAPI.list(params);
      const items = res.items || [];
      if (append) {
        setRecords(prev => [...prev, ...items]);
      } else {
        setRecords(items);
      }
      setTotal(res.total || 0);
      setHasMore((p * ps) < (res.total || 0));
    } catch (_e) {
      message.error('加载记录失败');
    } finally {
      setLoading(false);
    }
  }, [ledgerType, search, typeFilter, categoryFilter, dateRange]);

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const promises = [ledgerAPI.yearlyStats(ledgerType, statsYear)];
      if (ledgerType !== 'personal') {
        promises.push(ledgerAPI.categoryStats(ledgerType, 'income', statsYear));
      }
      promises.push(ledgerAPI.categoryStats(ledgerType, 'expense', statsYear));

      const [yearly, ...rest] = await Promise.all(promises);
      setYearlyStats(yearly);
      if (ledgerType !== 'personal') {
        setCatStatsIncome(rest[0]);
        setCatStatsExpense(rest[1]);
      } else {
        setCatStatsIncome(null);
        setCatStatsExpense(rest[0]);
      }
    } catch (_e) {
      // silent
    } finally {
      setStatsLoading(false);
    }
  }, [ledgerType, statsYear]);

  useEffect(() => { loadOptions(); }, [loadOptions]);

  // 切换 tab 时加载对应数据
  useEffect(() => {
    if (statsTab === 'records') {
      loadRecords(page, pageSize);
    } else {
      loadStats();
    }
  }, [statsTab, page, pageSize, loadRecords, loadStats]);

  // 搜索时重置页数
  useEffect(() => {
    if (statsTab === 'records') {
      setPage(1);
      loadRecords(1, pageSize);
    }
  }, [search, typeFilter, categoryFilter, dateRange]);

  // ─── 分类联动 ───
  const handleRecordTypeChange = (value) => {
    setSelectedRecordType(value);
    const cats = value === 'income' ? optionsData.income_categories : optionsData.expense_categories;
    setAvailableCategories(cats);
    setAvailableItems([]);
    form.setFieldsValue({ category: undefined, item: undefined });
  };

  const handleCategoryChange = (value) => {
    form.setFieldsValue({ item: undefined });
    const cat = availableCategories.find(c => c.category === value);
    setAvailableItems(cat?.items || []);
  };

  // ─── 弹窗 ───
  const openAddModal = () => {
    setEditRecord(null);
    form.resetFields();
    form.setFieldsValue({ record_type: 'expense', amount: 0, record_date: dayjs() });
    setSelectedRecordType('expense');
    setAvailableCategories(optionsData.expense_categories);
    setAvailableItems([]);
    setModalOpen(true);
  };

  const openEditModal = (record) => {
    setEditRecord(record);
    setSelectedRecordType(record.record_type);
    const cats = record.record_type === 'income' ? optionsData.income_categories : optionsData.expense_categories;
    setAvailableCategories(cats);
    const cat = cats.find(c => c.category === record.category);
    setAvailableItems(cat?.items || []);

    form.setFieldsValue({
      record_date: dayjs(record.record_date),
      record_type: record.record_type,
      category: record.category,
      item: record.item,
      amount: record.amount,
      payer: record.payer,
      notes: record.notes,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      const data = {
        ledger_type: ledgerType,
        record_date: values.record_date.format('YYYY-MM-DD'),
        record_type: values.record_type,
        category: values.category,
        item: values.item || null,
        amount: values.amount || 0,
        payer: values.payer || null,
        notes: values.notes || null,
      };

      if (editRecord) {
        await ledgerAPI.update(editRecord.id, data);
        message.success('更新成功');
      } else {
        await ledgerAPI.create(data);
        message.success('添加成功');
      }

      setModalOpen(false);
      loadRecords(page, pageSize);
    } catch (err) {
      if (err.errorFields) return; // validation error
      message.error(err.response?.data?.detail || '操作失败');
    }
  };

  const handleDelete = async (id) => {
    try {
      await ledgerAPI.delete(id);
      message.success('删除成功');
      loadRecords(page, pageSize);
    } catch (_e) {
      message.error('删除失败');
    }
  };

  const handleBatchDelete = async () => {
    try {
      await ledgerAPI.batchDelete(selectedKeys);
      message.success('批量删除成功');
      setSelectedKeys([]);
      loadRecords(page, pageSize);
    } catch (_e) {
      message.error('批量删除失败');
    }
  };

  // ─── 获取所有分类选项（用于筛选下拉） ───
  const allCategoryOptions = useCallback(() => {
    const cats = [];
    if (ledgerType !== 'personal') {
      optionsData.income_categories.forEach(c => cats.push({ label: `收入 - ${c.category}`, value: c.category, type: 'income' }));
    }
    optionsData.expense_categories.forEach(c => cats.push({ label: `支出 - ${c.category}`, value: c.category, type: 'expense' }));
    return cats;
  }, [optionsData, ledgerType]);

  // ─── 移动端无限滚动 ───
  const handleLoadMore = useCallback(() => {
    if (!hasMore || loading) return;
    const nextPage = page + 1;
    setPage(nextPage);
    loadRecords(nextPage, pageSize, true);
  }, [hasMore, loading, page, pageSize, loadRecords]);

  // ─── 搜索防抖（移动端用） ───
  const handleSearchChange = (value) => {
    if (isMobile) {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      searchDebounceRef.current = setTimeout(() => {
        setSearch(value);
        setPage(1);
      }, 400);
    } else {
      setSearch(value);
    }
  };

  // ─── 表格列 ───
  const payerColumn = ledgerType === 'personal' ? [
    {
      title: '支出人',
      dataIndex: 'payer',
      key: 'payer',
      width: 100,
      render: (v) => v || '-',
    },
  ] : [];

  const columns = [
    {
      title: '发生日期',
      dataIndex: 'record_date',
      key: 'record_date',
      width: 110,
      render: (v) => v || '-',
    },
    {
      title: '类型',
      dataIndex: 'record_type',
      key: 'record_type',
      width: 70,
      render: (v) => {
        const cfg = RECORD_TYPE_MAP[v] || {};
        return <Tag color={cfg.color}>{cfg.label}</Tag>;
      },
    },
    {
      title: '分类',
      dataIndex: 'category',
      key: 'category',
      width: 120,
    },
    {
      title: '项目',
      dataIndex: 'item',
      key: 'item',
      width: 120,
      render: (v) => v || '-',
    },
    ...payerColumn,
    {
      title: '金额',
      dataIndex: 'amount',
      key: 'amount',
      width: 120,
      align: 'right',
      render: (v, record) => (
        <span style={{ color: record.record_type === 'income' ? '#10B981' : '#EF4444', fontWeight: 600 }}>
          ¥{Number(v || 0).toFixed(2)}
        </span>
      ),
    },
    {
      title: '备注',
      dataIndex: 'notes',
      key: 'notes',
      ellipsis: true,
      render: (v) => v || '-',
    },
    {
      title: '操作',
      key: 'action',
      width: 120,
      render: (_, record) => (
        <Space>
          <Button type="link" size="small" onClick={() => openEditModal(record)}>编辑</Button>
          <Popconfirm title="确定删除？" onConfirm={() => handleDelete(record.id)}>
            <Button type="link" size="small" danger>删除</Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  // ─── 统计视图 ───
  const renderStats = () => {
    if (statsLoading) return <Spin style={{ display: 'block', margin: '60px auto' }} />;
    if (!yearlyStats) return <Empty description="暂无统计" />;

    const months = Array.from({ length: 12 }, (_, i) => i + 1);
    const maxVal = Math.max(
      ...yearlyStats.monthly.map(m => Math.max(m.income_total, m.expense_total)),
      1,
    );

    return (
      <div>
        {/* 年度概况卡片 */}
        <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
          {ledgerType !== 'personal' && (
            <Col xs={12} sm={6}>
              <Card size="small">
                <Statistic
                  title="年度收入"
                  value={yearlyStats.income_total}
                  precision={2}
                  prefix="¥"
                  valueStyle={{ color: '#10B981' }}
                />
              </Card>
            </Col>
          )}
          <Col xs={12} sm={ledgerType === 'personal' ? 8 : 6}>
            <Card size="small">
              <Statistic
                title="年度支出"
                value={yearlyStats.expense_total}
                precision={2}
                prefix="¥"
                valueStyle={{ color: '#EF4444' }}
              />
            </Card>
          </Col>
          {ledgerType !== 'personal' && (
            <Col xs={12} sm={6}>
              <Card size="small">
                <Statistic
                  title="结余"
                  value={yearlyStats.net}
                  precision={2}
                  prefix="¥"
                  valueStyle={{ color: yearlyStats.net >= 0 ? '#10B981' : '#EF4444' }}
                />
              </Card>
            </Col>
          )}
          <Col xs={12} sm={ledgerType === 'personal' ? 8 : 6}>
            <Card size="small">
              <Statistic
                title="选择年份"
                valueRender={() => (
                  <Select
                    value={statsYear}
                    onChange={(v) => setStatsYear(v)}
                    style={{ width: 100 }}
                    options={Array.from({ length: 10 }, (_, i) => ({
                      label: `${dayjs().year() - 5 + i}年`,
                      value: dayjs().year() - 5 + i,
                    }))}
                  />
                )}
              />
            </Card>
          </Col>
        </Row>

        {/* 月度柱状图 */}
        <Card title="月度收支走势" size="small" style={{ marginBottom: 24 }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, height: 200, padding: '16px 0', overflowX: 'auto', minWidth: 480 }}>
            {months.map(m => {
              const monthData = yearlyStats.monthly.find(d => d.month === m) || { month: m, income_total: 0, expense_total: 0 };
              const incomeH = maxVal > 0 ? (monthData.income_total / maxVal) * 160 : 0;
              const expenseH = maxVal > 0 ? (monthData.expense_total / maxVal) * 160 : 0;
              return (
                <div key={m} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 36 }}>
                  <div style={{ display: 'flex', gap: 2, alignItems: 'flex-end', height: 170 }}>
                    {ledgerType !== 'personal' && (
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                        {monthData.income_total > 0 && (
                          <span style={{ fontSize: 9, color: '#059669', fontWeight: 600, lineHeight: 1.1, whiteSpace: 'nowrap' }}>
                            ¥{monthData.income_total.toFixed(0)}
                          </span>
                        )}
                        <div
                          title={`收入 ¥${monthData.income_total.toFixed(2)}`}
                          style={{
                            width: 14, height: Math.max(incomeH, 2), background: '#10B981',
                            borderRadius: '3px 3px 0 0', opacity: 0.85, transition: 'height 0.3s',
                          }}
                        />
                      </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 1 }}>
                      {monthData.expense_total > 0 && (
                        <span style={{ fontSize: 9, color: '#DC2626', fontWeight: 600, lineHeight: 1.1, whiteSpace: 'nowrap' }}>
                          ¥{monthData.expense_total.toFixed(0)}
                        </span>
                      )}
                      <div
                        title={`支出 ¥${monthData.expense_total.toFixed(2)}`}
                        style={{
                          width: 14, height: Math.max(expenseH, 2), background: '#EF4444',
                          borderRadius: '3px 3px 0 0', opacity: 0.85, transition: 'height 0.3s',
                        }}
                      />
                    </div>
                  </div>
                  <span style={{ fontSize: 11, color: '#999', marginTop: 4 }}>{m}月</span>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginTop: 8 }}>
            {ledgerType !== 'personal' && (
              <span><span style={{ display: 'inline-block', width: 12, height: 12, background: '#10B981', borderRadius: 2, marginRight: 4 }} /> 收入</span>
            )}
            <span><span style={{ display: 'inline-block', width: 12, height: 12, background: '#EF4444', borderRadius: 2, marginRight: 4 }} /> 支出</span>
          </div>
        </Card>

        {/* 分类占比 */}
        <Row gutter={[16, 16]}>
          {ledgerType !== 'personal' && (
            <Col xs={24} md={12}>
              <Card title="收入分类占比" size="small">
                {catStatsIncome?.items?.length > 0 ? (
                  <>
                    <SimplePieChart data={catStatsIncome.items} />
                    <div style={{ marginTop: 12 }}>
                      <Table
                        dataSource={catStatsIncome.items}
                        rowKey="category"
                        pagination={false}
                        size="small"
                        columns={[
                          { title: '分类', dataIndex: 'category', key: 'category' },
                          { title: '金额', dataIndex: 'total', key: 'total', align: 'right', render: v => `¥${v.toFixed(2)}` },
                          { title: '占比', dataIndex: 'percentage', key: 'percentage', align: 'right', render: v => `${v}%` },
                        ]}
                      />
                    </div>
                  </>
                ) : <Empty description="暂无收入数据" />}
              </Card>
            </Col>
          )}
          <Col xs={24} md={ledgerType === 'personal' ? 24 : 12}>
            <Card title="支出分类占比" size="small">
              {catStatsExpense?.items?.length > 0 ? (
                <>
                  <SimplePieChart data={catStatsExpense.items} />
                  <div style={{ marginTop: 12 }}>
                    <Table
                      dataSource={catStatsExpense.items}
                      rowKey="category"
                      pagination={false}
                      size="small"
                      columns={[
                        { title: '分类', dataIndex: 'category', key: 'category' },
                        { title: '金额', dataIndex: 'total', key: 'total', align: 'right', render: v => `¥${v.toFixed(2)}` },
                        { title: '占比', dataIndex: 'percentage', key: 'percentage', align: 'right', render: v => `${v}%` },
                      ]}
                    />
                  </div>
                </>
              ) : <Empty description="暂无支出数据" />}
            </Card>
          </Col>
        </Row>
      </div>
    );
  };

  // ─── 主渲染 ───
  return (
    <div>
      {/* 标题和操作按钮 */}
      <Card
        title={
          <span style={{ fontSize: isMobile ? 16 : 18, fontWeight: 600 }}>{title}</span>
        }
        extra={
          isMobile ? null : (
            <Button type="primary" icon={<PlusOutlined />} onClick={openAddModal}>
              新增记录
            </Button>
          )
        }
        styles={isMobile ? { body: { padding: '12px 8px' } } : undefined}
        style={{ marginBottom: 16 }}
      >
        <Tabs
          activeKey={statsTab}
          onChange={setStatsTab}
          items={[
            {
              key: 'records',
              label: <span><FilterOutlined /> 记账记录</span>,
              children: isMobile ? (
                <>
                  {/* 移动端筛选栏 */}
                  <div style={{ marginBottom: 12 }}>
                    <Input
                      placeholder="搜索分类/项目/备注"
                      prefix={<SearchOutlined />}
                      value={search}
                      onChange={(e) => handleSearchChange(e.target.value)}
                      allowClear
                      size="large"
                    />
                    <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                      <Select
                        placeholder="类型"
                        value={typeFilter}
                        onChange={setTypeFilter}
                        allowClear
                        style={{ flex: 1 }}
                        options={ledgerType === 'personal'
                          ? [{ label: '支出', value: 'expense' }]
                          : [{ label: '收入', value: 'income' }, { label: '支出', value: 'expense' }]
                        }
                      />
                      <Select
                        placeholder="分类"
                        value={categoryFilter}
                        onChange={setCategoryFilter}
                        allowClear
                        showSearch
                        style={{ flex: 1 }}
                        options={allCategoryOptions()}
                        filterOption={(input, option) => (option?.label ?? '').includes(input)}
                      />
                    </div>
                    <div style={{ marginTop: 8 }}>
                      <RangePicker
                        locale={locale}
                        value={dateRange}
                        onChange={setDateRange}
                        style={{ width: '100%' }}
                        placeholder={['开始日期', '结束日期']}
                        size="large"
                      />
                    </div>
                  </div>

                  {/* 统计摘要 */}
                  {records.length > 0 && (
                    <SummaryBar records={records} ledgerType={ledgerType} />
                  )}

                  {/* 移动端卡片列表 */}
                  {records.length === 0 && !loading ? (
                    <Empty description={search ? '未找到匹配记录' : '暂无记录'} />
                  ) : (
                    <InfiniteScroll
                      onLoadMore={handleLoadMore}
                      hasMore={hasMore}
                      loading={loading}
                      endMessage={<div />}
                    >
                      {records.map(r => (
                        <MobileLedgerCard
                          key={r.id}
                          record={r}
                          onEdit={openEditModal}
                          onDelete={handleDelete}
                        />
                      ))}
                    </InfiniteScroll>
                  )}

                  {/* 移动端浮动新增按钮 */}
                  <div style={{
                    position: 'fixed',
                    right: 16,
                    bottom: 20,
                    zIndex: 100,
                  }}>
                    <Button
                      type="primary"
                      shape="circle"
                      size="large"
                      icon={<PlusOutlined />}
                      onClick={openAddModal}
                      style={{
                        width: 56,
                        height: 56,
                        boxShadow: '0 4px 12px rgba(79,70,229,0.4)',
                        fontSize: 22,
                      }}
                    />
                  </div>
                </>
              ) : (
                <>
                  {/* 桌面端筛选栏 */}
                  <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
                    <Col xs={24} sm={6}>
                      <Input
                        placeholder="搜索分类/项目/备注"
                        prefix={<SearchOutlined />}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        allowClear
                      />
                    </Col>
                    <Col xs={12} sm={5}>
                      <Select
                        placeholder="收支类型"
                        value={typeFilter}
                        onChange={setTypeFilter}
                        allowClear
                        style={{ width: '100%' }}
                        options={ledgerType === 'personal'
                          ? [{ label: '支出', value: 'expense' }]
                          : [{ label: '收入', value: 'income' }, { label: '支出', value: 'expense' }]
                        }
                      />
                    </Col>
                    <Col xs={12} sm={6}>
                      <Select
                        placeholder="收支分类"
                        value={categoryFilter}
                        onChange={setCategoryFilter}
                        allowClear
                        showSearch
                        style={{ width: '100%' }}
                        options={allCategoryOptions()}
                        filterOption={(input, option) => (option?.label ?? '').includes(input)}
                      />
                    </Col>
                    <Col xs={16} sm={5}>
                      <RangePicker
                        locale={locale}
                        value={dateRange}
                        onChange={setDateRange}
                        style={{ width: '100%' }}
                        placeholder={['开始日期', '结束日期']}
                      />
                    </Col>
                    <Col xs={8} sm={2}>
                      {selectedKeys.length > 0 && (
                        <Popconfirm title={`确定删除选中的 ${selectedKeys.length} 条记录？`} onConfirm={handleBatchDelete}>
                          <Button danger icon={<DeleteOutlined />} />
                        </Popconfirm>
                      )}
                    </Col>
                  </Row>

                  {/* 统计摘要 */}
                  {records.length > 0 && (
                    <SummaryBar records={records} ledgerType={ledgerType} />
                  )}

                  <Table
                    dataSource={records}
                    columns={columns}
                    rowKey="id"
                    loading={loading}
                    pagination={{
                      current: page,
                      pageSize,
                      total,
                      showSizeChanger: true,
                      showTotal: (t) => `共 ${t} 条`,
                      onChange: (p, ps) => { setPage(p); setPageSize(ps); },
                    }}
                    rowSelection={{
                      selectedRowKeys: selectedKeys,
                      onChange: setSelectedKeys,
                    }}
                    scroll={{ x: 680 }}
                    size="middle"
                  />
                </>
              ),
            },
            {
              key: 'stats',
              label: <span><BarChartOutlined /> 年度统计</span>,
              children: renderStats(),
            },
          ]}
        />
      </Card>

      {/* 新增/编辑弹窗 */}
      <Modal
        title={editRecord ? '编辑记录' : '新增记录'}
        open={modalOpen}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        cancelText="取消"
        width={520}
        destroyOnClose
      >
        <Form form={form} layout="vertical" initialValues={{ record_type: 'expense', amount: 0 }}>
          <Form.Item
            name="record_date"
            label="发生日期"
            rules={[{ required: true, message: '请选择日期' }]}
          >
            <DatePicker locale={locale} style={{ width: '100%' }} />
          </Form.Item>

          <Form.Item
            name="record_type"
            label="收支类型"
            rules={[{ required: true, message: '请选择类型' }]}
          >
            <Select
              onChange={handleRecordTypeChange}
              options={(() => {
                const opts = [];
                if (ledgerType !== 'personal') opts.push({ label: <span style={{ color: '#10B981' }}>收入</span>, value: 'income' });
                opts.push({ label: <span style={{ color: '#EF4444' }}>支出</span>, value: 'expense' });
                return opts;
              })()}
            />
          </Form.Item>

          <Form.Item
            name="category"
            label="收支分类"
            rules={[{ required: true, message: '请选择分类' }]}
          >
            <Select
              placeholder="选择分类"
              onChange={handleCategoryChange}
              options={availableCategories.map(c => ({ label: c.category, value: c.category }))}
            />
          </Form.Item>

          <Form.Item
            name="item"
            label="收支项目"
          >
            <Select
              placeholder="选择项目（可选）"
              allowClear
              options={availableItems.map(i => ({ label: i, value: i }))}
            />
          </Form.Item>

          <Form.Item
            name="amount"
            label="金额"
            rules={[{ required: true, message: '请输入金额' }]}
          >
            <Input
              type="number"
              min={0}
              step={0.01}
              prefix="¥"
              placeholder="0.00"
              style={{ width: '100%' }}
            />
          </Form.Item>

          {ledgerType === 'personal' && (
            <Form.Item
              name="payer"
              label="支出人"
            >
              <Input placeholder="谁支出的" maxLength={50} />
            </Form.Item>
          )}

          <Form.Item
            name="notes"
            label="备注"
          >
            <Input.TextArea rows={2} placeholder="可选备注" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
