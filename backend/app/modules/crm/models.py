from sqlalchemy import Column, Integer, String, Float, Text, Date, ForeignKey, DateTime, Boolean, func
from sqlalchemy.orm import relationship
from app.database import Base
from app.auth.models import User


# ─── 系统配置：下拉选项 ────────────────
class OptionConfig(Base):
    """所有下拉选项共用一张配置表"""
    __tablename__ = "option_configs"

    id = Column(Integer, primary_key=True, index=True)
    category = Column(String(50), index=True, nullable=False, comment="选项分类: cover_type/cover_name/font_type/term_type/class_name/cover_color/customer_category/customer_source/font_position")
    label = Column(String(100), nullable=False, comment="显示名称")
    parent_category = Column(String(50), nullable=True, comment="父级分类（用于班级按学制规格分组）")
    parent_label = Column(String(100), nullable=True, comment="父级选项名称")
    sort_order = Column(Integer, default=0)
    is_active = Column(Integer, default=1)


# ─── 客户 ─────────────────────────────
class Customer(Base):
    __tablename__ = "customers"

    id = Column(Integer, primary_key=True, index=True)
    code = Column(String(50), unique=True, index=True, nullable=False, comment="客户编号")
    name = Column(String(200), index=True, nullable=False, comment="客户名称")
    category = Column(String(50), comment="客户类别")
    source = Column(String(50), comment="客户来源")
    phone = Column(String(50), comment="办公电话")
    address = Column(Text, comment="地址")

    # 财务信息
    tax_id = Column(String(100), comment="纳税人识别号")
    invoice_title = Column(String(200), comment="开票抬头")
    invoice_amount = Column(Float, comment="实际开票金额")
    finance_notes = Column(Text, comment="财务其他说明")

    # 版本说明
    cover_type = Column(String(50), comment="封面类型")
    cover_name = Column(String(100), comment="封面名称")
    font_type = Column(String(50), comment="套字类型")
    custom_notes = Column(Text, comment="定制说明")
    attachments = Column(Text, comment="上传附件(JSON数组)")

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())

    # 关系
    contacts = relationship("CustomerContact", back_populates="customer", cascade="all, delete-orphan")
    orders = relationship("Order", back_populates="customer")


class CustomerContact(Base):
    __tablename__ = "customer_contacts"

    id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=False)
    name = Column(String(100), comment="联系人姓名")
    wangwang = Column(String(100), comment="旺旺号")
    wechat = Column(String(100), comment="微信号")
    phone = Column(String(50), comment="手机")
    address = Column(Text, comment="收件地址")

    customer = relationship("Customer", back_populates="contacts")


# ─── 订单 ─────────────────────────────
class Order(Base):
    __tablename__ = "orders"

    id = Column(Integer, primary_key=True, index=True)
    order_date = Column(Date, comment="下单日期")
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=False, comment="关联客户")
    wangwang = Column(String(100), comment="客户旺旺号")

    cover_type = Column(String(50), comment="封面类型")
    cover_name = Column(String(100), comment="封面名称")
    font_type = Column(String(50), comment="套字类型")
    font_position_special = Column(String(50), default="正常", comment="套字位置是否特殊")

    total_quantity = Column(Integer, default=0, comment="封面张数(自动汇总)")
    extra_notes = Column(Text, comment="其他补充说明(复制客户定制说明，可编辑)")

    cover_design_file = Column(String(500), comment="封面效果图路径")
    expected_delivery_date = Column(Date, comment="预计交货日期")
    delivery_notes = Column(Text, comment="到货验收")
    attachments = Column(Text, comment="附件(JSON数组，新建时从客户带出，可手动增删)")
    status = Column(String(20), default="pending", comment="状态: pending/production/shipped/done")

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())

    customer = relationship("Customer", back_populates="orders")
    items = relationship("OrderItem", back_populates="order", cascade="all, delete-orphan")


class OrderItem(Base):
    __tablename__ = "order_items"

    id = Column(Integer, primary_key=True, index=True)
    order_id = Column(Integer, ForeignKey("orders.id"), nullable=False)

    term_type = Column(String(50), comment="学制规格(一学期/一年/...)")
    class_name = Column(String(50), comment="班级")
    cover_color = Column(String(50), comment="封面颜色")
    quantity = Column(Integer, default=0, comment="数量")

    order = relationship("Order", back_populates="items")


# ─── 封面印刷（供应商管理）────────────
class CoverPrint(Base):
    """封面印刷任务：外包印刷供应商对接"""
    __tablename__ = "cover_prints"

    id = Column(Integer, primary_key=True, index=True)
    project_name = Column(String(200), index=True, comment="项目名称")
    order_date = Column(Date, comment="下单日期")

    # 封面信息
    cover_type = Column(String(50), comment="封面类型")
    cover_name = Column(String(100), comment="封面名称")

    # 印刷参数
    paper = Column(String(50), comment="纸质(哑粉纸等)")
    thickness = Column(String(20), comment="纸张厚度(157/250等)")
    print_side = Column(String(20), comment="印刷面(单面/双面)")
    color = Column(String(50), comment="颜色(四色/黑色等)")
    finished_size = Column(String(50), comment="成品尺寸(mm)，如 210*290")

    expected_delivery_date = Column(Date, comment="预计交货日期")
    qty_desc = Column(Text, comment="品种数量说明")

    warehouse = Column(String(50), comment="仓库位置(公司车间/印刷厂备用等)")
    file_saved = Column(String(20), comment="文件是否已存服务器(是/否)")

    # 到货验收
    receive_date = Column(Date, comment="收货日期")
    received_qty = Column(Integer, comment="到货数量")
    quality = Column(String(50), comment="货物质量(没问题/有问题/未验收)")
    notes = Column(Text, comment="其他说明")

    total_quantity = Column(Integer, default=0, comment="明细数量合计")
    status = Column(String(20), default="pending", comment="状态: pending/ordered/received/done")

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())

    items = relationship("CoverPrintItem", back_populates="print", cascade="all, delete-orphan")


class CoverPrintItem(Base):
    """封面印刷明细行"""
    __tablename__ = "cover_print_items"

    id = Column(Integer, primary_key=True, index=True)
    print_id = Column(Integer, ForeignKey("cover_prints.id"), nullable=False)

    term_type = Column(String(50), comment="学制规格")
    class_name = Column(String(50), comment="班级")
    cover_color = Column(String(50), comment="封面颜色")
    quantity = Column(Integer, default=0, comment="数量")

    print = relationship("CoverPrint", back_populates="items")


class InnerCert(Base):
    """单页奖状/内页（单页记录，无明细）"""
    __tablename__ = "inner_certs"

    id = Column(Integer, primary_key=True, index=True)
    project_name = Column(String(200), index=True, comment="项目名称")
    order_date = Column(Date, comment="下单日期")
    wangwang = Column(String(100), comment="客户旺旺号")

    cert_type = Column(String(50), comment="类型(内页/奖状证书/录取通知书/不干胶)")
    paper = Column(String(50), comment="纸质")
    thickness = Column(String(50), comment="纸张厚度")
    print_side = Column(String(20), comment="印刷面(单面/双面)")
    color = Column(String(50), comment="颜色(四色/黑色)")
    finished_size = Column(String(50), comment="成品尺寸(mm)")

    qty_desc = Column(Text, comment="品种数量说明")
    file_saved = Column(String(20), comment="文件是否已存服务器")

    expected_delivery_date = Column(Date, comment="预计交货日期")
    receive_date = Column(Date, comment="收货日期")
    received_qty = Column(Integer, comment="到货数量")
    quality = Column(String(50), comment="货物质量(没问题/有问题/未验收)")
    notes = Column(Text, comment="其他说明")

    status = Column(String(20), default="pending", comment="状态: pending/ordered/received/done")

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class NotebookPrint(Base):
    """本子印刷任务（主档 + 内页明细）"""
    __tablename__ = "notebook_prints"

    id = Column(Integer, primary_key=True, index=True)
    order_date = Column(Date, comment="下单日期")
    wangwang = Column(String(100), comment="客户旺旺名")
    project_name = Column(String(200), index=True, comment="项目名称")
    book_name = Column(String(100), comment="本册名称")
    finished_size = Column(String(50), comment="成品尺寸(mm)")
    finished_qty = Column(Integer, comment="成品数量")

    # 封面印刷参数
    cover_paper = Column(String(50), comment="封面纸张材质")
    cover_weight = Column(String(50), comment="封面纸张克重")
    cover_print_side = Column(String(20), comment="封面印刷面(单面/双面)")
    cover_color = Column(String(50), comment="封面印刷颜色")
    laminated = Column(String(20), comment="是否覆膜(覆膜/不覆膜/覆亚膜)")
    binding = Column(String(50), comment="装订方式(胶装/骑马钉/锁线)")

    expected_arrival_date = Column(Date, comment="预计到货日期")
    file_location = Column(String(200), comment="文件位置")

    # 内页明细（固定 5 字段）
    page_paper = Column(String(50), comment="内页纸张材质")
    page_weight = Column(String(50), comment="内页纸张克重")
    page_print_side = Column(String(20), comment="内页印刷面(单面/双面)")
    page_color = Column(String(50), comment="内页印刷颜色")
    page_count = Column(Integer, comment="内页张数")

    notes = Column(Text, comment="其他补充说明")

    # 到货验收
    arrival_date = Column(Date, comment="到货日期")
    qty_check = Column(String(50), comment="数量验收")
    quality_check = Column(String(50), comment="质量验收")
    arrival_notes = Column(Text, comment="其他补充说明(到货)")

    status = Column(String(20), default="pending", comment="状态: pending/ordered/received/done")

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class ExpressWeightRecord(Base):
    """快递重量记录：日期 + 快递单号 + 重量"""
    __tablename__ = "express_weight_records"

    id = Column(Integer, primary_key=True, index=True)
    record_date = Column(Date, comment="日期(默认当日)")
    express_no = Column(String(100), index=True, comment="快递单号")
    weight = Column(Float, comment="重量(kg)")

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class ProblemPieceRecord(Base):
    """问题件登记：日期 + 快递公司 + 问题说明 + 损失金额"""
    __tablename__ = "problem_piece_records"

    id = Column(Integer, primary_key=True, index=True)
    record_date = Column(Date, comment="日期(默认当日)")
    carrier = Column(String(50), comment="快递公司(中通/顺丰/顺心/其它)")
    express_no = Column(String(100), index=True, comment="快递单号")
    problem_desc = Column(Text, comment="问题说明")
    loss_amount = Column(Float, comment="损失金额(元)")

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


# ─── 财务记账 ─────────────────────────
class LedgerRecord(Base):
    """记账记录（公司/个人两套账本）"""
    __tablename__ = "ledger_records"

    id = Column(Integer, primary_key=True, index=True)
    ledger_type = Column(String(20), nullable=False, index=True, comment="账本类型: company/personal")
    record_date = Column(Date, nullable=False, comment="发生日期")
    category = Column(String(100), nullable=False, comment="收支分类")
    item = Column(String(100), nullable=True, comment="收支项目")
    record_type = Column(String(10), nullable=False, comment="收支类型: income/expense")
    amount = Column(Float, nullable=False, default=0, comment="金额")
    payer = Column(String(100), nullable=True, comment="支出人（个人账本专用）")
    notes = Column(Text, nullable=True, comment="备注")
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


# ─── 通知 ─────────────────────────────
class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True)
    type = Column(String(50), default="order_status", comment="通知类型")
    title = Column(String(200), nullable=False, comment="标题")
    message = Column(Text, comment="内容")
    order_id = Column(Integer, ForeignKey("orders.id", ondelete="SET NULL"), nullable=True, comment="关联订单")
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False, comment="触发人")
    receiver_id = Column(Integer, ForeignKey("users.id"), nullable=False, comment="接收人")
    is_read = Column(Boolean, default=False, comment="已读/未读")
    created_at = Column(DateTime, server_default=func.now())

    order = relationship("Order")
    sender = relationship(User, foreign_keys=[sender_id])
    receiver = relationship(User, foreign_keys=[receiver_id])
