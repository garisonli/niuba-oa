import os
import json
import uuid
from datetime import date, datetime
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException, Query, UploadFile, File, status, Body
from sqlalchemy.orm import Session, joinedload, contains_eager
from sqlalchemy import func, or_, String

from app.database import get_db
from app.auth.models import User
from app.core.security import get_current_user, require_admin
from app.config import settings
from app.modules.crm.models import Customer, CustomerContact, Order, OrderItem, OptionConfig, Notification, LedgerRecord
from app.modules.crm.schemas import (
    CustomerCreate, CustomerUpdate, CustomerResponse, CustomerBrief, CustomerContactResponse,
    OrderCreate, OrderUpdate, OrderResponse, OrderItemResponse,
    OptionConfigCreate, OptionConfigResponse,
    NotificationResponse, NotificationListResponse,
    LedgerRecordCreate, LedgerRecordUpdate, LedgerRecordResponse,
    LedgerCategoryNode, LedgerOptionsResponse,
    YearlyStatsItem, YearlyStatsResponse,
    CategoryStatsItem, CategoryStatsResponse,
)


# ─── 工具函数 ─────────────────────────

def _clean_phone(phone: Optional[str]) -> Optional[str]:
    """清理手机号：去掉 Excel 导入时遗留的 .0 后缀"""
    if phone and phone.endswith('.0'):
        return phone[:-2]
    return phone


def _notify_all_except(
    db: Session,
    order: Order,
    sender: User,
    title: str,
    message: str,
):
    """给所有其他活跃用户（除发送者外）发送通知"""
    receivers = db.query(User).filter(
        User.is_active == True,
        User.id != sender.id,
    ).all()
    for r in receivers:
        notif = Notification(
            type="order_status",
            title=title,
            message=message,
            order_id=order.id,
            sender_id=sender.id,
            receiver_id=r.id,
        )
        db.add(notif)
    db.flush()


router = APIRouter(prefix="/api/crm", tags=["CRM"])


# ═══════════════════════════════════════
#  选项配置
# ═══════════════════════════════════════

@router.get("/options/{category}", response_model=list[OptionConfigResponse])
def get_options(
    category: str,
    parent_label: Optional[str] = Query(None),
    parent_category: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(OptionConfig).filter(
        OptionConfig.category == category,
        OptionConfig.is_active == 1,
    )
    if parent_label:
        q = q.filter(OptionConfig.parent_label == parent_label)
    if parent_category:
        q = q.filter(OptionConfig.parent_category == parent_category)
    options = q.order_by(OptionConfig.sort_order).all()
    return [OptionConfigResponse.model_validate(o) for o in options]


@router.post("/options", response_model=OptionConfigResponse)
def create_option(opt: OptionConfigCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    existing = db.query(OptionConfig).filter(
        OptionConfig.category == opt.category,
        OptionConfig.label == opt.label,
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="选项已存在")
    new_opt = OptionConfig(**opt.model_dump())
    db.add(new_opt)
    db.commit()
    db.refresh(new_opt)
    return OptionConfigResponse.model_validate(new_opt)


@router.delete("/options/{option_id}")
def delete_option(option_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    opt = db.query(OptionConfig).filter(OptionConfig.id == option_id).first()
    if not opt:
        raise HTTPException(status_code=404, detail="选项不存在")
    db.delete(opt)
    db.commit()
    return {"ok": True}


# ═══════════════════════════════════════
#  客户
# ═══════════════════════════════════════

def generate_customer_code(db: Session) -> str:
    today = date.today()
    prefix = today.strftime("%Y%m%d")
    last = db.query(func.max(Customer.code)).filter(Customer.code.like(f"{prefix}%")).scalar()
    if last:
        seq = int(last[-5:]) + 1
    else:
        seq = 1
    return f"{prefix}{seq:05d}"


@router.get("/customers")
def list_customers(
    search: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    q = db.query(Customer)
    if search:
        q = q.filter(
            or_(
                Customer.name.contains(search),
                Customer.code.contains(search),
                Customer.phone.contains(search),
            )
        )
    if category:
        q = q.filter(Customer.category == category)
    
    total = q.count()
    customers = q.options(joinedload(Customer.contacts)).order_by(Customer.id.desc()).offset(skip).limit(limit).all()
    
    items = []
    for c in customers:
        d = CustomerResponse.model_validate(c)
        d.contacts = list({cc.id: CustomerContactResponse.model_validate(cc) for cc in c.contacts}.values())
        items.append(d)
    
    return {"items": items, "total": total}


@router.get("/customers/brief", response_model=list[CustomerBrief])
def list_customers_brief(
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = db.query(Customer)
    if search:
        q = q.filter(Customer.name.contains(search))
    customers = q.order_by(Customer.name).limit(200).all()
    return [CustomerBrief.model_validate(c) for c in customers]


@router.get("/customers/{customer_id}", response_model=CustomerResponse)
def get_customer(
    customer_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    customer = db.query(Customer).options(joinedload(Customer.contacts)).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="客户不存在")
    return CustomerResponse.model_validate(customer)


@router.post("/customers", response_model=CustomerResponse, status_code=201)
def create_customer(
    data: CustomerCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    customer = Customer(
        code=generate_customer_code(db),
        name=data.name,
        category=data.category,
        source=data.source,
        phone=data.phone,
        address=data.address,
        tax_id=data.tax_id,
        invoice_title=data.invoice_title,
        invoice_amount=data.invoice_amount,
        finance_notes=data.finance_notes,
        cover_type=data.cover_type,
        cover_name=data.cover_name,
        font_type=data.font_type,
        custom_notes=data.custom_notes,
        attachments=data.attachments,
    )
    db.add(customer)
    db.flush()

    for c in data.contacts:
        cd = c.model_dump()
        cd['phone'] = _clean_phone(cd.get('phone'))
        contact = CustomerContact(customer_id=customer.id, **cd)
        db.add(contact)

    db.commit()
    db.refresh(customer)
    return get_customer(customer.id, db, _)


@router.put("/customers/{customer_id}", response_model=CustomerResponse)
def update_customer(
    customer_id: int,
    data: CustomerUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="客户不存在")

    update_data = data.model_dump(exclude_unset=True, exclude={"contacts"})
    for key, value in update_data.items():
        setattr(customer, key, value)

    if data.contacts is not None:
        db.query(CustomerContact).filter(CustomerContact.customer_id == customer_id).delete()
        for c in data.contacts:
            cd = c.model_dump()
            cd['phone'] = _clean_phone(cd.get('phone'))
            contact = CustomerContact(customer_id=customer_id, **cd)
            db.add(contact)

    db.commit()
    db.refresh(customer)
    return get_customer(customer.id, db, _)


@router.delete("/customers/{customer_id}")
def delete_customer(customer_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="客户不存在")
    # 订单保留只解除关联
    db.query(Order).filter(Order.customer_id == customer_id).update({"customer_id": None}, synchronize_session=False)
    db.delete(customer)
    db.commit()
    return {"ok": True}


@router.post("/customers/batch-delete")
def batch_delete_customers(ids: List[int], db: Session = Depends(get_db), _: User = Depends(require_admin)):
    # 订单保留只解除关联
    db.query(Order).filter(Order.customer_id.in_(ids)).update({"customer_id": None}, synchronize_session=False)
    # Delete contacts
    db.query(CustomerContact).filter(CustomerContact.customer_id.in_(ids)).delete(synchronize_session=False)
    # Delete customers
    deleted = db.query(Customer).filter(Customer.id.in_(ids)).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "deleted": deleted}


# ═══════════════════════════════════════
#  订单
# ═══════════════════════════════════════

def order_to_response(order: Order) -> OrderResponse:
    resp = OrderResponse.model_validate(order)
    resp.customer_name = order.customer.name if order.customer else None
    resp.items = [OrderItemResponse.model_validate(item) for item in order.items]
    return resp


@router.get("/orders")
def list_orders(
    search: Optional[str] = Query(None),
    customer_id: Optional[int] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    cover_type: Optional[str] = Query(None),
    font_type: Optional[str] = Query(None),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Order)

    if search:
        q = q.outerjoin(Order.customer).filter(
            or_(
                Customer.name.contains(search),
                Order.wangwang.contains(search),
                Order.id.cast(String) == search,
            )
        )
    if customer_id:
        q = q.filter(Order.customer_id == customer_id)
    if status_filter:
        q = q.filter(Order.status == status_filter)
    if date_from:
        q = q.filter(Order.order_date >= date_from)
    if cover_type:
        q = q.filter(Order.cover_type == cover_type)
    if font_type:
        q = q.filter(Order.font_type == font_type)
    if date_to:
        q = q.filter(Order.order_date <= date_to)

    # Apply eager loading — use contains_eager when Customer join is already present
    if search:
        q = q.options(contains_eager(Order.customer), joinedload(Order.items))
    else:
        q = q.options(joinedload(Order.customer), joinedload(Order.items))

    total = q.count()
    orders = q.order_by(Order.order_date.desc().nullslast()).offset(skip).limit(limit).all()
    return {"items": [order_to_response(o) for o in orders], "total": total}


@router.get("/orders/{order_id}", response_model=OrderResponse)
def get_order(order_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    order = db.query(Order).options(joinedload(Order.items), joinedload(Order.customer)).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")
    return order_to_response(order)


@router.post("/orders", response_model=OrderResponse, status_code=201)
def create_order(data: OrderCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    customer = db.query(Customer).filter(Customer.id == data.customer_id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="客户不存在")

    # Auto-fill wangwang from customer contacts if not provided
    wangwang = data.wangwang
    if not wangwang and customer.contacts:
        for c in customer.contacts:
            if c.wangwang:
                wangwang = c.wangwang
                break

    order = Order(
        order_date=data.order_date or date.today(),
        customer_id=data.customer_id,
        wangwang=wangwang,
        cover_type=data.cover_type or customer.cover_type,
        cover_name=data.cover_name or customer.cover_name,
        font_type=data.font_type or customer.font_type,
        font_position_special=data.font_position_special,
        total_quantity=data.total_quantity,
        extra_notes=data.extra_notes or customer.custom_notes,
        cover_design_file=data.cover_design_file,
        expected_delivery_date=data.expected_delivery_date,
    )
    db.add(order)
    db.flush()

    for item_data in data.items:
        item = OrderItem(order_id=order.id, **item_data.model_dump())
        db.add(item)

    # ── 通知所有人（除自己外） ──
    _notify_all_except(
        db, order, _,
        f"新订单 #{order.id}",
        f"{customer.name} 的订单已创建，请及时处理",
    )

    db.commit()
    db.refresh(order)
    return order_to_response(order)


@router.put("/orders/{order_id}", response_model=OrderResponse)
def update_order(
    order_id: int,
    data: OrderUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    order = db.query(Order).options(joinedload(Order.customer)).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")

    update_data = data.model_dump(exclude_unset=True, exclude={"items"})
    for key, value in update_data.items():
        setattr(order, key, value)

    if data.items is not None:
        db.query(OrderItem).filter(OrderItem.order_id == order_id).delete()
        for item_data in data.items:
            item = OrderItem(order_id=order_id, **item_data.model_dump())
            db.add(item)

    db.commit()
    db.refresh(order)
    return order_to_response(order)


@router.delete("/orders/{order_id}")
def delete_order(order_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")
    db.delete(order)
    db.commit()
    return {"ok": True}


@router.post("/orders/batch-delete")
def batch_delete_orders(ids: List[int], db: Session = Depends(get_db), _: User = Depends(require_admin)):
    from app.modules.crm.models import OrderItem
    db.query(OrderItem).filter(OrderItem.order_id.in_(ids)).delete(synchronize_session=False)
    deleted = db.query(Order).filter(Order.id.in_(ids)).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "deleted": deleted}


@router.patch("/orders/{order_id}/status")
def update_order_status(
    order_id: int,
    status: str = Body(..., embed=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = db.query(Order).options(joinedload(Order.customer)).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")
    valid_statuses = ["pending", "production", "shipped", "done"]
    if status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"无效状态, 可选: {', '.join(valid_statuses)}")
    
    old_status = order.status
    order.status = status
    
    # ── 通知联动 ──
    customer_name = order.customer.name if order.customer else "未知客户"
    status_labels = {"pending": "待备货", "production": "生产中", "shipped": "已发货", "done": "已完成"}
    old_label = status_labels.get(old_status, old_status)
    new_label = status_labels.get(status, status)
    
    if old_status != status:
        _notify_all_except(
            db, order, current_user,
            f"订单 #{order.id} 状态更新",
            f"{customer_name} 的订单 #{order.id} 状态由「{old_label}」变为「{new_label}」",
        )
    
    db.commit()
    return {"ok": True, "status": status}


@router.patch("/orders/{order_id}/delivery-notes")
def update_delivery_notes(
    order_id: int,
    delivery_notes: str = Body(..., embed=True),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="订单不存在")
    order.delivery_notes = delivery_notes
    db.commit()
    return {"ok": True, "delivery_notes": delivery_notes}


# ═══════════════════════════════════════
#  财务记账
# ═══════════════════════════════════════

@router.get("/ledger/options/{ledger_type}")
def get_ledger_options(
    ledger_type: str,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    """获取指定账本的分类和项目树"""

    # 查询收入和支出分类
    income_cats = db.query(OptionConfig).filter(
        OptionConfig.category == f"{ledger_type}_income_category",
        OptionConfig.is_active == 1,
    ).order_by(OptionConfig.sort_order).all()

    expense_cats = db.query(OptionConfig).filter(
        OptionConfig.category == f"{ledger_type}_expense_category",
        OptionConfig.is_active == 1,
    ).order_by(OptionConfig.sort_order).all()

    def build_tree(cats, item_cat_key):
        result = []
        for cat in cats:
            items = db.query(OptionConfig).filter(
                OptionConfig.category == item_cat_key,
                OptionConfig.parent_label == cat.label,
                OptionConfig.is_active == 1,
            ).order_by(OptionConfig.sort_order).all()
            result.append(LedgerCategoryNode(
                category=cat.label,
                items=[i.label for i in items],
            ))
        return result

    return LedgerOptionsResponse(
        income_categories=build_tree(income_cats, f"{ledger_type}_income_item"),
        expense_categories=build_tree(expense_cats, f"{ledger_type}_expense_item"),
    )


@router.get("/ledger/records")
def list_ledger_records(
    ledger_type: Optional[str] = Query(None),
    record_type: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    search: Optional[str] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    q = db.query(LedgerRecord)
    if ledger_type:
        q = q.filter(LedgerRecord.ledger_type == ledger_type)
    if record_type:
        q = q.filter(LedgerRecord.record_type == record_type)
    if category:
        q = q.filter(LedgerRecord.category == category)
    if date_from:
        q = q.filter(LedgerRecord.record_date >= date_from)
    if date_to:
        q = q.filter(LedgerRecord.record_date <= date_to)
    if search:
        q = q.filter(
            or_(
                LedgerRecord.category.contains(search),
                LedgerRecord.item.contains(search),
                LedgerRecord.notes.contains(search),
            )
        )

    total = q.count()
    records = q.order_by(LedgerRecord.record_date.desc().nullslast(), LedgerRecord.id.desc()).offset(skip).limit(limit).all()
    return {"items": [LedgerRecordResponse.model_validate(r) for r in records], "total": total}


@router.post("/ledger/records", status_code=201)
def create_ledger_record(
    data: LedgerRecordCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    if data.ledger_type not in ("company", "personal"):
        raise HTTPException(status_code=400, detail="账本类型无效")
    if data.record_type not in ("income", "expense"):
        raise HTTPException(status_code=400, detail="收支类型无效")
    if data.amount < 0:
        raise HTTPException(status_code=400, detail="金额不能为负数")

    record = LedgerRecord(**data.model_dump())
    db.add(record)
    db.commit()
    db.refresh(record)
    return LedgerRecordResponse.model_validate(record)


@router.put("/ledger/records/{record_id}")
def update_ledger_record(
    record_id: int,
    data: LedgerRecordUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    record = db.query(LedgerRecord).filter(LedgerRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="记录不存在")

    update_data = data.model_dump(exclude_unset=True)
    if "amount" in update_data and update_data["amount"] < 0:
        raise HTTPException(status_code=400, detail="金额不能为负数")

    for key, value in update_data.items():
        setattr(record, key, value)

    db.commit()
    db.refresh(record)
    return LedgerRecordResponse.model_validate(record)


@router.delete("/ledger/records/{record_id}")
def delete_ledger_record(
    record_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    record = db.query(LedgerRecord).filter(LedgerRecord.id == record_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="记录不存在")
    db.delete(record)
    db.commit()
    return {"ok": True}


@router.post("/ledger/records/batch-delete")
def batch_delete_ledger_records(
    ids: list[int],
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    deleted = db.query(LedgerRecord).filter(LedgerRecord.id.in_(ids)).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "deleted": deleted}


@router.get("/ledger/stats/{ledger_type}/yearly")
def get_yearly_stats(
    ledger_type: str,
    year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    year = year or date.today().year
    q = db.query(
        func.extract('month', LedgerRecord.record_date).label('month'),
        func.sum(LedgerRecord.amount).filter(LedgerRecord.record_type == 'income').label('income'),
        func.sum(LedgerRecord.amount).filter(LedgerRecord.record_type == 'expense').label('expense'),
    ).filter(
        LedgerRecord.ledger_type == ledger_type,
        func.extract('year', LedgerRecord.record_date) == year,
    ).group_by('month').order_by('month').all()

    monthly = []
    total_income = 0.0
    total_expense = 0.0
    for row in q:
        inc = round(float(row.income or 0), 2)
        exp = round(float(row.expense or 0), 2)
        monthly.append(YearlyStatsItem(month=int(row.month), income_total=inc, expense_total=exp))
        total_income += inc
        total_expense += exp

    # 填充缺失月份
    filled = []
    for m in range(1, 13):
        found = next((item for item in monthly if item.month == m), None)
        filled.append(found or YearlyStatsItem(month=m))

    return YearlyStatsResponse(
        year=year,
        income_total=round(total_income, 2),
        expense_total=round(total_expense, 2),
        net=round(total_income - total_expense, 2),
        monthly=filled,
    )


@router.get("/ledger/stats/{ledger_type}/category")
def get_category_stats(
    ledger_type: str,
    record_type: str = Query(...),
    year: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    year = year or date.today().year
    q = db.query(
        LedgerRecord.category,
        func.sum(LedgerRecord.amount).label('total'),
    ).filter(
        LedgerRecord.ledger_type == ledger_type,
        LedgerRecord.record_type == record_type,
        func.extract('year', LedgerRecord.record_date) == year,
    ).group_by(LedgerRecord.category).order_by(func.sum(LedgerRecord.amount).desc()).all()

    items = []
    grand_total = sum(float(row.total or 0) for row in q)
    for row in q:
        total = round(float(row.total or 0), 2)
        pct = round((total / grand_total * 100) if grand_total > 0 else 0, 1)
        items.append(CategoryStatsItem(category=row.category, total=total, percentage=pct))

    return CategoryStatsResponse(record_type=record_type, items=items)


# ═══════════════════════════════════════
#  通知
# ═══════════════════════════════════════

@router.get("/notifications", response_model=NotificationListResponse)
def list_notifications(
    unread_only: Optional[bool] = Query(False),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(Notification).filter(Notification.receiver_id == current_user.id)
    if unread_only:
        q = q.filter(Notification.is_read == False)
    
    total = q.count()
    unread_count = db.query(Notification).filter(
        Notification.receiver_id == current_user.id,
        Notification.is_read == False,
    ).count()
    
    notifs = q.order_by(Notification.created_at.desc()).offset(skip).limit(limit).all()
    
    # 批量查询发送者名称
    sender_ids = list(set(n.sender_id for n in notifs))
    senders = {u.id: u.display_name or u.username for u in
               db.query(User).filter(User.id.in_(sender_ids)).all()} if sender_ids else {}
    
    items = []
    for n in notifs:
        resp = NotificationResponse.model_validate(n)
        resp.sender_name = senders.get(n.sender_id, "系统")
        items.append(resp)
    
    return NotificationListResponse(items=items, total=total, unread_count=unread_count)


@router.patch("/notifications/read/{notification_id}")
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    notif = db.query(Notification).filter(
        Notification.id == notification_id,
        Notification.receiver_id == current_user.id,
    ).first()
    if not notif:
        raise HTTPException(status_code=404, detail="通知不存在")
    notif.is_read = True
    db.commit()
    return {"ok": True}


@router.post("/notifications/read-all")
def mark_all_notifications_read(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    db.query(Notification).filter(
        Notification.receiver_id == current_user.id,
        Notification.is_read == False,
    ).update({"is_read": True}, synchronize_session=False)
    db.commit()
    return {"ok": True}


# ═══════════════════════════════════════
#  文件上传
# ═══════════════════════════════════════

@router.post("/upload")
async def upload_file(file: UploadFile = File(...), _: User = Depends(require_admin)):
    ext = os.path.splitext(file.filename or "file")[1].lower()
    if ext not in (".jpg", ".jpeg", ".png", ".gif", ".webp", ".pdf"):
        raise HTTPException(status_code=400, detail="仅支持 JPG/PNG/GIF/WebP/PDF 格式")

    filename = f"{uuid.uuid4().hex}{ext}"
    upload_dir = settings.UPLOAD_DIR
    os.makedirs(upload_dir, exist_ok=True)
    filepath = os.path.join(upload_dir, filename)

    content = await file.read()
    with open(filepath, "wb") as f:
        f.write(content)

    return {"filename": filename, "url": f"/uploads/{filename}"}


# ═══════════════════════════════════════
#  数据导出（管理员）
# ═══════════════════════════════════════

@router.get("/export/customers")
def export_customers(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    """导出客户数据为 JSON"""
    customers = db.query(Customer).options(joinedload(Customer.contacts)).order_by(Customer.id).all()
    result = []
    for c in customers:
        result.append({
            "编号": c.code,
            "客户名称": c.name,
            "客户类别": c.category,
            "客户来源": c.source,
            "办公电话": c.phone,
            "地址": c.address,
            "纳税人识别号": c.tax_id,
            "开票抬头": c.invoice_title,
            "实际开票金额": c.invoice_amount,
            "财务说明": c.finance_notes,
            "封面类型": c.cover_type,
            "封面名称": c.cover_name,
            "套字类型": c.font_type,
            "定制说明": c.custom_notes,
            "联系人": ", ".join([f"{cc.name}({cc.wangwang})" for cc in c.contacts if cc.name or cc.wangwang]),
        })
    return result


@router.get("/export/orders")
def export_orders(
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """导出订单数据为 JSON"""
    q = db.query(Order).options(joinedload(Order.items), joinedload(Order.customer))
    if date_from:
        q = q.filter(Order.order_date >= date_from)
    if date_to:
        q = q.filter(Order.order_date <= date_to)
    orders = q.order_by(Order.id).all()

    result = []
    for o in orders:
        items_str = "; ".join([
            f"{i.term_type}/{i.class_name}/{i.cover_color}x{i.quantity}"
            for i in o.items
        ])
        result.append({
            "订单ID": o.id,
            "下单日期": str(o.order_date or ""),
            "客户名称": o.customer.name if o.customer else "",
            "旺旺号": o.wangwang,
            "封面类型": o.cover_type,
            "封面名称": o.cover_name,
            "套字类型": o.font_type,
            "套字位置": o.font_position_special,
            "封面张数": o.total_quantity,
            "明细": items_str,
            "补充说明": o.extra_notes,
            "预计交货": str(o.expected_delivery_date or ""),
            "到货验收": o.delivery_notes,
            "状态": o.status,
        })
    return result
