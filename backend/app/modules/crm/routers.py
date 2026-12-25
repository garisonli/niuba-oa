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
from app.modules.crm.models import Customer, CustomerContact, Order, OrderItem, OptionConfig, Notification, LedgerRecord, CoverPrint, CoverPrintItem, InnerCert, NotebookPrint, ExpressWeightRecord, ProblemPieceRecord
from app.modules.crm.schemas import (
    CustomerCreate, CustomerUpdate, CustomerResponse, CustomerBrief, CustomerContactResponse,
    OrderCreate, OrderUpdate, OrderResponse, OrderItemResponse,
    OptionConfigCreate, OptionConfigResponse,
    NotificationResponse, NotificationListResponse,
    LedgerRecordCreate, LedgerRecordUpdate, LedgerRecordResponse,
    LedgerCategoryNode, LedgerOptionsResponse,
    YearlyStatsItem, YearlyStatsResponse,
    CategoryStatsItem, CategoryStatsResponse,
    CoverPrintCreate, CoverPrintUpdate, CoverPrintResponse, CoverPrintItemResponse,
    InnerCertCreate, InnerCertUpdate, InnerCertResponse,
    NotebookPrintCreate, NotebookPrintUpdate, NotebookPrintResponse,
    ExpressWeightCreate, ExpressWeightUpdate, ExpressWeightResponse,
    ProblemPieceCreate, ProblemPieceUpdate, ProblemPieceResponse,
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
        attachments=data.attachments or customer.attachments,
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
    status_labels = {"pending": "待收款", "production": "生产中", "shipped": "已发货", "done": "已完成"}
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
#  封面印刷（供应商管理）
# ═══════════════════════════════════════

def _cover_print_to_response(cp: CoverPrint) -> CoverPrintResponse:
    resp = CoverPrintResponse.model_validate(cp)
    resp.items = [CoverPrintItemResponse.model_validate(i) for i in cp.items]
    return resp


@router.get("/cover-print")
def list_cover_prints(
    search: Optional[str] = Query(None),
    cover_type: Optional[str] = Query(None),
    cover_name: Optional[str] = Query(None),
    warehouse: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(CoverPrint)
    if search:
        q = q.filter(or_(CoverPrint.project_name.contains(search), CoverPrint.id.cast(String) == search))
    if cover_type:
        q = q.filter(CoverPrint.cover_type == cover_type)
    if cover_name:
        q = q.filter(CoverPrint.cover_name == cover_name)
    if warehouse:
        q = q.filter(CoverPrint.warehouse == warehouse)
    if status_filter:
        q = q.filter(CoverPrint.status == status_filter)
    if date_from:
        q = q.filter(CoverPrint.order_date >= date_from)
    if date_to:
        q = q.filter(CoverPrint.order_date <= date_to)
    total = q.count()
    cps = q.options(joinedload(CoverPrint.items)).order_by(CoverPrint.order_date.desc().nullslast()).offset(skip).limit(limit).all()
    return {"items": [_cover_print_to_response(c) for c in cps], "total": total}


@router.get("/cover-print/{cp_id}", response_model=CoverPrintResponse)
def get_cover_print(cp_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    cp = db.query(CoverPrint).options(joinedload(CoverPrint.items)).filter(CoverPrint.id == cp_id).first()
    if not cp:
        raise HTTPException(status_code=404, detail="记录不存在")
    return _cover_print_to_response(cp)


@router.post("/cover-print", response_model=CoverPrintResponse, status_code=201)
def create_cover_print(data: CoverPrintCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    cp = CoverPrint(
        project_name=data.project_name,
        order_date=data.order_date or date.today(),
        cover_type=data.cover_type,
        cover_name=data.cover_name,
        paper=data.paper,
        thickness=data.thickness,
        print_side=data.print_side,
        color=data.color,
        finished_size=data.finished_size,
        expected_delivery_date=data.expected_delivery_date,
        qty_desc=data.qty_desc,
        warehouse=data.warehouse,
        file_saved=data.file_saved,
        receive_date=data.receive_date,
        received_qty=data.received_qty,
        quality=data.quality,
        notes=data.notes,
        total_quantity=data.total_quantity,
    )
    db.add(cp)
    db.flush()
    for item_data in data.items:
        db.add(CoverPrintItem(print_id=cp.id, **item_data.model_dump()))
    db.commit()
    db.refresh(cp)
    return _cover_print_to_response(cp)


@router.put("/cover-print/{cp_id}", response_model=CoverPrintResponse)
def update_cover_print(cp_id: int, data: CoverPrintUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    cp = db.query(CoverPrint).filter(CoverPrint.id == cp_id).first()
    if not cp:
        raise HTTPException(status_code=404, detail="记录不存在")
    update_data = data.model_dump(exclude_unset=True, exclude={"items"})
    for key, value in update_data.items():
        setattr(cp, key, value)
    if data.items is not None:
        db.query(CoverPrintItem).filter(CoverPrintItem.print_id == cp_id).delete()
        for item_data in data.items:
            db.add(CoverPrintItem(print_id=cp_id, **item_data.model_dump()))
    db.commit()
    db.refresh(cp)
    return _cover_print_to_response(cp)


@router.delete("/cover-print/{cp_id}")
def delete_cover_print(cp_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    cp = db.query(CoverPrint).filter(CoverPrint.id == cp_id).first()
    if not cp:
        raise HTTPException(status_code=404, detail="记录不存在")
    db.delete(cp)
    db.commit()
    return {"ok": True}


@router.post("/cover-print/batch-delete")
def batch_delete_cover_prints(ids: List[int], db: Session = Depends(get_db), _: User = Depends(require_admin)):
    db.query(CoverPrintItem).filter(CoverPrintItem.print_id.in_(ids)).delete(synchronize_session=False)
    deleted = db.query(CoverPrint).filter(CoverPrint.id.in_(ids)).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "deleted": deleted}


@router.patch("/cover-print/{cp_id}/status")
def update_cover_print_status(cp_id: int, status: str = Body(..., embed=True), db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    cp = db.query(CoverPrint).filter(CoverPrint.id == cp_id).first()
    if not cp:
        raise HTTPException(status_code=404, detail="记录不存在")
    cp.status = status
    db.commit()
    return {"ok": True, "status": status}


# ═══════════════════════════════════════
#  单页奖状/内页（供应商管理）
# ═══════════════════════════════════════

@router.get("/inner-cert")
def list_inner_certs(
    search: Optional[str] = Query(None),
    cert_type: Optional[str] = Query(None),
    paper: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(InnerCert)
    if search:
        q = q.filter(or_(InnerCert.project_name.contains(search), InnerCert.id.cast(String) == search))
    if cert_type:
        q = q.filter(InnerCert.cert_type == cert_type)
    if paper:
        q = q.filter(InnerCert.paper == paper)
    if status_filter:
        q = q.filter(InnerCert.status == status_filter)
    if date_from:
        q = q.filter(InnerCert.order_date >= date_from)
    if date_to:
        q = q.filter(InnerCert.order_date <= date_to)
    total = q.count()
    certs = q.order_by(InnerCert.order_date.desc().nullslast()).offset(skip).limit(limit).all()
    return {"items": [InnerCertResponse.model_validate(c) for c in certs], "total": total}


@router.get("/inner-cert/{cert_id}", response_model=InnerCertResponse)
def get_inner_cert(cert_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    c = db.query(InnerCert).filter(InnerCert.id == cert_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="记录不存在")
    return InnerCertResponse.model_validate(c)


@router.post("/inner-cert", response_model=InnerCertResponse, status_code=201)
def create_inner_cert(data: InnerCertCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    c = InnerCert(
        project_name=data.project_name,
        order_date=data.order_date or date.today(),
        wangwang=data.wangwang,
        cert_type=data.cert_type,
        paper=data.paper,
        thickness=data.thickness,
        print_side=data.print_side,
        color=data.color,
        finished_size=data.finished_size,
        qty_desc=data.qty_desc,
        file_saved=data.file_saved,
        expected_delivery_date=data.expected_delivery_date,
        receive_date=data.receive_date,
        received_qty=data.received_qty,
        quality=data.quality,
        notes=data.notes,
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    return InnerCertResponse.model_validate(c)


@router.put("/inner-cert/{cert_id}", response_model=InnerCertResponse)
def update_inner_cert(cert_id: int, data: InnerCertUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    c = db.query(InnerCert).filter(InnerCert.id == cert_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="记录不存在")
    update_data = data.model_dump(exclude_unset=True)
    for k, v in update_data.items():
        setattr(c, k, v)
    db.commit()
    db.refresh(c)
    return InnerCertResponse.model_validate(c)


@router.delete("/inner-cert/{cert_id}")
def delete_inner_cert(cert_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    c = db.query(InnerCert).filter(InnerCert.id == cert_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="记录不存在")
    db.delete(c)
    db.commit()
    return {"ok": True}


@router.post("/inner-cert/batch-delete")
def batch_delete_inner_certs(ids: List[int], db: Session = Depends(get_db), _: User = Depends(require_admin)):
    deleted = db.query(InnerCert).filter(InnerCert.id.in_(ids)).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "deleted": deleted}


@router.patch("/inner-cert/{cert_id}/status")
def update_inner_cert_status(cert_id: int, status: str = Body(..., embed=True), db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    c = db.query(InnerCert).filter(InnerCert.id == cert_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="记录不存在")
    c.status = status
    db.commit()
    return {"ok": True, "status": status}


IC_STATUS_CN = {"待下印": "pending", "已下单": "ordered", "已到货": "received", "已完成": "done"}
IC_STATUS_EN = {"pending": "待下印", "ordered": "已下单", "received": "已到货", "done": "已完成"}
IC_EXPORT_HEADERS = [
    "项目名称", "下单日期", "客户旺旺号", "类型", "纸质", "纸张厚度", "印刷面",
    "颜色", "成品尺寸(mm)", "品种数量说明", "文件是否已存服务器", "预计交货日期",
    "收货日期", "到货数量", "货物质量", "其他说明", "状态",
]


def _ic_row_values(c: InnerCert) -> list:
    return [
        c.project_name or "",
        str(c.order_date or ""),
        c.wangwang or "",
        c.cert_type or "",
        c.paper or "",
        c.thickness or "",
        c.print_side or "",
        c.color or "",
        c.finished_size or "",
        c.qty_desc or "",
        c.file_saved or "",
        str(c.expected_delivery_date or ""),
        str(c.receive_date or ""),
        c.received_qty if c.received_qty is not None else "",
        c.quality or "",
        c.notes or "",
        IC_STATUS_EN.get(c.status, c.status or ""),
    ]


@router.get("/export/inner-cert")
def export_inner_cert_xlsx(
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """导出单页奖状数据为 xlsx"""
    from openpyxl import Workbook
    from fastapi.responses import StreamingResponse
    import io

    q = db.query(InnerCert)
    if date_from:
        q = q.filter(InnerCert.order_date >= date_from)
    if date_to:
        q = q.filter(InnerCert.order_date <= date_to)
    certs = q.order_by(InnerCert.id).all()

    wb = Workbook()
    ws = wb.active
    ws.title = "单页奖状"
    ws.append(IC_EXPORT_HEADERS)
    for c in certs:
        ws.append(_ic_row_values(c))

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=inner_cert.xlsx"},
    )


@router.post("/import/inner-cert")
async def import_inner_cert(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """导入 xlsx/csv 为单页奖状记录。按表头匹配列。"""
    from openpyxl import load_workbook
    import io
    import csv

    data = await file.read()
    fname = (file.filename or "").lower()

    rows = []
    if fname.endswith((".xlsx", ".xlsm")):
        wb = load_workbook(io.BytesIO(data), data_only=True)
        ws = wb.active
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
    elif fname.endswith(".csv"):
        text = data.decode("utf-8-sig", errors="ignore")
        rows = [list(r) for r in csv.reader(text.splitlines())]
    else:
        raise HTTPException(status_code=400, detail="仅支持 .xlsx / .csv")

    if not rows:
        raise HTTPException(status_code=400, detail="文件为空")

    header = [str(h).strip() if h is not None else "" for h in rows[0]]
    col_idx = {h: i for i, h in enumerate(header)}

    def get(row, key):
        i = col_idx.get(key)
        if i is None or i >= len(row):
            return None
        return row[i]

    def parse_int(v):
        if v is None or str(v).strip() == "":
            return None
        try:
            return int(float(str(v)))
        except ValueError:
            return None

    created = 0
    for row in rows[1:]:
        if not any(c is not None and str(c).strip() != "" for c in row):
            continue
        c = InnerCert(
            project_name=(str(get(row, "项目名称") or "").strip() or None),
            order_date=_cp_parse_date(get(row, "下单日期")),
            wangwang=(str(get(row, "客户旺旺号") or "").strip() or None),
            cert_type=(str(get(row, "类型") or "").strip() or None),
            paper=(str(get(row, "纸质") or "").strip() or None),
            thickness=(str(get(row, "纸张厚度") or "").strip() or None),
            print_side=(str(get(row, "印刷面") or "").strip() or None),
            color=(str(get(row, "颜色") or "").strip() or None),
            finished_size=(str(get(row, "成品尺寸(mm)") or "").strip() or None),
            qty_desc=(str(get(row, "品种数量说明") or "").strip() or None),
            file_saved=(str(get(row, "文件是否已存服务器") or "").strip() or None),
            expected_delivery_date=_cp_parse_date(get(row, "预计交货日期")),
            receive_date=_cp_parse_date(get(row, "收货日期")),
            received_qty=parse_int(get(row, "到货数量")),
            quality=(str(get(row, "货物质量") or "").strip() or None),
            notes=(str(get(row, "其他说明") or "").strip() or None),
        )
        status_cn = (str(get(row, "状态") or "").strip())
        c.status = IC_STATUS_CN.get(status_cn, status_cn or "pending")
        db.add(c)
        db.flush()
        created += 1

    db.commit()
    return {"ok": True, "created": created}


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


# ═══════════════════════════════════════
#  本子印刷（供应商管理）
# ═══════════════════════════════════════

def _notebook_to_response(nb: NotebookPrint) -> NotebookPrintResponse:
    return NotebookPrintResponse.model_validate(nb)


@router.get("/notebook-print")
def list_notebook_prints(
    search: Optional[str] = Query(None),
    project_name: Optional[str] = Query(None),
    binding: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(NotebookPrint)
    if search:
        q = q.filter(or_(NotebookPrint.project_name.contains(search), NotebookPrint.book_name.contains(search), NotebookPrint.id.cast(String) == search))
    if project_name:
        q = q.filter(NotebookPrint.project_name == project_name)
    if binding:
        q = q.filter(NotebookPrint.binding == binding)
    if status_filter:
        q = q.filter(NotebookPrint.status == status_filter)
    if date_from:
        q = q.filter(NotebookPrint.order_date >= date_from)
    if date_to:
        q = q.filter(NotebookPrint.order_date <= date_to)
    total = q.count()
    nbs = q.order_by(NotebookPrint.order_date.desc().nullslast()).offset(skip).limit(limit).all()
    return {"items": [_notebook_to_response(n) for n in nbs], "total": total}


@router.get("/notebook-print/{nb_id}", response_model=NotebookPrintResponse)
def get_notebook_print(nb_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    nb = db.query(NotebookPrint).filter(NotebookPrint.id == nb_id).first()
    if not nb:
        raise HTTPException(status_code=404, detail="记录不存在")
    return _notebook_to_response(nb)


@router.post("/notebook-print", response_model=NotebookPrintResponse, status_code=201)
def create_notebook_print(data: NotebookPrintCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    nb = NotebookPrint(
        order_date=data.order_date or date.today(),
        wangwang=data.wangwang,
        project_name=data.project_name,
        book_name=data.book_name,
        finished_size=data.finished_size,
        finished_qty=data.finished_qty,
        cover_paper=data.cover_paper,
        cover_weight=data.cover_weight,
        cover_print_side=data.cover_print_side,
        cover_color=data.cover_color,
        laminated=data.laminated,
        binding=data.binding,
        expected_arrival_date=data.expected_arrival_date,
        file_location=data.file_location,
        page_paper=data.page_paper,
        page_weight=data.page_weight,
        page_print_side=data.page_print_side,
        page_color=data.page_color,
        page_count=data.page_count,
        notes=data.notes,
        arrival_date=data.arrival_date,
        qty_check=data.qty_check,
        quality_check=data.quality_check,
        arrival_notes=data.arrival_notes,
    )
    db.add(nb)
    db.commit()
    db.refresh(nb)
    return _notebook_to_response(nb)


@router.put("/notebook-print/{nb_id}", response_model=NotebookPrintResponse)
def update_notebook_print(nb_id: int, data: NotebookPrintUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    nb = db.query(NotebookPrint).filter(NotebookPrint.id == nb_id).first()
    if not nb:
        raise HTTPException(status_code=404, detail="记录不存在")
    update_data = data.model_dump(exclude_unset=True)
    for k, v in update_data.items():
        setattr(nb, k, v)
    db.commit()
    db.refresh(nb)
    return _notebook_to_response(nb)


@router.delete("/notebook-print/{nb_id}")
def delete_notebook_print(nb_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    nb = db.query(NotebookPrint).filter(NotebookPrint.id == nb_id).first()
    if not nb:
        raise HTTPException(status_code=404, detail="记录不存在")
    db.delete(nb)
    db.commit()
    return {"ok": True}


@router.post("/notebook-print/batch-delete")
def batch_delete_notebook_prints(ids: List[int], db: Session = Depends(get_db), _: User = Depends(require_admin)):
    deleted = db.query(NotebookPrint).filter(NotebookPrint.id.in_(ids)).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "deleted": deleted}


@router.patch("/notebook-print/{nb_id}/status")
def update_notebook_print_status(nb_id: int, status: str = Body(..., embed=True), db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    nb = db.query(NotebookPrint).filter(NotebookPrint.id == nb_id).first()
    if not nb:
        raise HTTPException(status_code=404, detail="记录不存在")
    nb.status = status
    db.commit()
    return {"ok": True, "status": status}


NB_EXPORT_HEADERS = [
    "下单日期", "客户旺旺名", "项目名称", "本册名称", "成品尺寸(mm)", "成品数量",
    "封面纸张材质", "封面纸张克重", "封面印刷面", "封面印刷颜色", "是否覆膜", "装订方式",
    "预计到货日期", "文件位置", "内页纸张材质", "内页纸张克重", "内页印刷面", "内页印刷颜色", "内页张数",
    "其他补充说明", "到货日期", "数量验收", "质量验收", "其他补充说明(到货)", "状态",
]

NB_STATUS_CN = {"待下印": "pending", "已下单": "ordered", "已到货": "received", "已完成": "done"}
NB_STATUS_EN = {"pending": "待下印", "ordered": "已下单", "received": "已到货", "done": "已完成"}


def _nb_row_values(nb: NotebookPrint) -> list:
    return [
        str(nb.order_date or ""),
        nb.wangwang or "",
        nb.project_name or "",
        nb.book_name or "",
        nb.finished_size or "",
        nb.finished_qty if nb.finished_qty is not None else "",
        nb.cover_paper or "",
        nb.cover_weight or "",
        nb.cover_print_side or "",
        nb.cover_color or "",
        nb.laminated or "",
        nb.binding or "",
        str(nb.expected_arrival_date or ""),
        nb.file_location or "",
        nb.page_paper or "",
        nb.page_weight or "",
        nb.page_print_side or "",
        nb.page_color or "",
        nb.page_count if nb.page_count is not None else "",
        nb.notes or "",
        str(nb.arrival_date or ""),
        nb.qty_check or "",
        nb.quality_check or "",
        nb.arrival_notes or "",
        NB_STATUS_EN.get(nb.status, nb.status or ""),
    ]


@router.get("/export/notebook-print")
def export_notebook_print_xlsx(
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """导出本子印刷数据为 xlsx"""
    from openpyxl import Workbook
    from fastapi.responses import StreamingResponse
    import io

    q = db.query(NotebookPrint)
    if date_from:
        q = q.filter(NotebookPrint.order_date >= date_from)
    if date_to:
        q = q.filter(NotebookPrint.order_date <= date_to)
    nbs = q.order_by(NotebookPrint.id).all()

    wb = Workbook()
    ws = wb.active
    ws.title = "本子印刷"
    ws.append(NB_EXPORT_HEADERS)
    for nb in nbs:
        ws.append(_nb_row_values(nb))

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=notebook_print.xlsx"},
    )


@router.post("/import/notebook-print")
async def import_notebook_print(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """导入 xlsx/csv 为本子印刷记录。主档非空开新记录，内页明细挂到当前主档。"""
    from openpyxl import load_workbook
    import io
    import csv

    data = await file.read()
    fname = (file.filename or "").lower()

    rows = []
    if fname.endswith((".xlsx", ".xlsm")):
        wb = load_workbook(io.BytesIO(data), data_only=True)
        ws = wb.active
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
    elif fname.endswith(".csv"):
        text = data.decode("utf-8-sig", errors="ignore")
        rows = [list(r) for r in csv.reader(text.splitlines())]
    else:
        raise HTTPException(status_code=400, detail="仅支持 .xlsx / .csv")

    if not rows:
        raise HTTPException(status_code=400, detail="文件为空")

    header = [str(h).strip() if h is not None else "" for h in rows[0]]
    col_idx = {h: i for i, h in enumerate(header)}

    def get(row, key):
        i = col_idx.get(key)
        if i is None or i >= len(row):
            return None
        return row[i]

    def parse_int(v):
        if v is None or str(v).strip() == "":
            return None
        try:
            return int(float(str(v)))
        except ValueError:
            return None

    created = 0
    current: Optional[NotebookPrint] = None
    for row in rows[1:]:
        if not any(c is not None and str(c).strip() != "" for c in row):
            continue

        # 主档关键字段：项目名称 / 本册名称 / 下单日期 / 成品数量
        main_fields = [get(row, "项目名称"), get(row, "本册名称"), get(row, "下单日期"), get(row, "成品数量")]
        has_main = any(v is not None and str(v).strip() != "" for v in main_fields)

        if has_main:
            total_qty = parse_int(get(row, "成品数量")) or 0
            current = NotebookPrint(
                order_date=_cp_parse_date(get(row, "下单日期")),
                wangwang=(str(get(row, "客户旺旺名") or "").strip() or None),
                project_name=(str(get(row, "项目名称") or "").strip() or None),
                book_name=(str(get(row, "本册名称") or "").strip() or None),
                finished_size=(str(get(row, "成品尺寸(mm)") or "").strip() or None),
                finished_qty=total_qty,
                cover_paper=(str(get(row, "封面纸张材质") or "").strip() or None),
                cover_weight=(str(get(row, "封面纸张克重") or "").strip() or None),
                cover_print_side=(str(get(row, "封面印刷面") or "").strip() or None),
                cover_color=(str(get(row, "封面印刷颜色") or "").strip() or None),
                laminated=(str(get(row, "是否覆膜") or "").strip() or None),
                binding=(str(get(row, "装订方式") or "").strip() or None),
                expected_arrival_date=_cp_parse_date(get(row, "预计到货日期")),
                file_location=(str(get(row, "文件位置") or "").strip() or None),
                page_paper=(str(get(row, "内页纸张材质") or "").strip() or None),
                page_weight=(str(get(row, "内页纸张克重") or "").strip() or None),
                page_print_side=(str(get(row, "内页印刷面") or "").strip() or None),
                page_color=(str(get(row, "内页印刷颜色") or "").strip() or None),
                page_count=parse_int(get(row, "内页张数")),
                notes=(str(get(row, "其他补充说明") or "").strip() or None),
                arrival_date=_cp_parse_date(get(row, "到货日期")),
                qty_check=(str(get(row, "数量验收") or "").strip() or None),
                quality_check=(str(get(row, "质量验收") or "").strip() or None),
                arrival_notes=(str(get(row, "其他补充说明(到货)") or "").strip() or None),
            )
            status_cn = (str(get(row, "状态") or "").strip())
            current.status = NB_STATUS_CN.get(status_cn, status_cn or "pending")
            db.add(current)
            created += 1

    db.commit()
    return {"ok": True, "created": created}


# ═══════════════════════════════════════
#  快递发货
# ═══════════════════════════════════════

EXPR_WEIGHT_HEADERS = ["日期", "快递单号", "重量(kg)"]


@router.get("/express-weight", response_model=dict)
def list_express_weight(
    search: Optional[str] = Query(None),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(ExpressWeightRecord)
    if search:
        q = q.filter(ExpressWeightRecord.express_no.contains(search))
    if date_from:
        q = q.filter(ExpressWeightRecord.record_date >= date_from)
    if date_to:
        q = q.filter(ExpressWeightRecord.record_date <= date_to)
    total = q.count()
    items = q.order_by(ExpressWeightRecord.record_date.desc().nullslast(), ExpressWeightRecord.id.desc()).offset(skip).limit(limit).all()
    return {"items": [ExpressWeightResponse.model_validate(i) for i in items], "total": total}


@router.get("/express-weight/{ew_id}", response_model=ExpressWeightResponse)
def get_express_weight(ew_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    ew = db.query(ExpressWeightRecord).filter(ExpressWeightRecord.id == ew_id).first()
    if not ew:
        raise HTTPException(status_code=404, detail="记录不存在")
    return ExpressWeightResponse.model_validate(ew)


@router.post("/express-weight", response_model=ExpressWeightResponse, status_code=201)
def create_express_weight(data: ExpressWeightCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    ew = ExpressWeightRecord(
        record_date=data.record_date or date.today(),
        express_no=(data.express_no or "").strip() or None,
        weight=data.weight,
    )
    db.add(ew)
    db.commit()
    db.refresh(ew)
    return ExpressWeightResponse.model_validate(ew)


@router.put("/express-weight/{ew_id}", response_model=ExpressWeightResponse)
def update_express_weight(ew_id: int, data: ExpressWeightUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    ew = db.query(ExpressWeightRecord).filter(ExpressWeightRecord.id == ew_id).first()
    if not ew:
        raise HTTPException(status_code=404, detail="记录不存在")
    update_data = data.model_dump(exclude_unset=True)
    for k, v in update_data.items():
        setattr(ew, k, v)
    db.commit()
    db.refresh(ew)
    return ExpressWeightResponse.model_validate(ew)


@router.delete("/express-weight/{ew_id}")
def delete_express_weight(ew_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    ew = db.query(ExpressWeightRecord).filter(ExpressWeightRecord.id == ew_id).first()
    if not ew:
        raise HTTPException(status_code=404, detail="记录不存在")
    db.delete(ew)
    db.commit()
    return {"ok": True}


@router.post("/express-weight/batch-delete")
def batch_delete_express_weight(ids: List[int], db: Session = Depends(get_db), _: User = Depends(require_admin)):
    deleted = db.query(ExpressWeightRecord).filter(ExpressWeightRecord.id.in_(ids)).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "deleted": deleted}


@router.get("/export/express-weight")
def export_express_weight_xlsx(
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """按时间段导出快递重量记录为 xlsx"""
    from openpyxl import Workbook
    from fastapi.responses import StreamingResponse
    import io

    q = db.query(ExpressWeightRecord)
    if date_from:
        q = q.filter(ExpressWeightRecord.record_date >= date_from)
    if date_to:
        q = q.filter(ExpressWeightRecord.record_date <= date_to)
    rows = q.order_by(ExpressWeightRecord.record_date.desc().nullslast(), ExpressWeightRecord.id.desc()).all()

    wb = Workbook()
    ws = wb.active
    ws.title = "快递重量记录"
    ws.append(EXPR_WEIGHT_HEADERS)
    for ew in rows:
        ws.append([str(ew.record_date or ""), ew.express_no or "", ew.weight if ew.weight is not None else ""])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=express_weight.xlsx"},
    )


# ─── 问题件登记 ─────────────────────

PROBLEM_PIECE_HEADERS = ["日期", "快递公司", "快递单号", "问题说明", "损失金额(元)"]


@router.get("/problem-piece", response_model=dict)
def list_problem_piece(
    search: Optional[str] = Query(None),
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    q = db.query(ProblemPieceRecord)
    if search:
        q = q.filter(or_(
            ProblemPieceRecord.problem_desc.contains(search),
            ProblemPieceRecord.express_no.contains(search),
        ))
    if date_from:
        q = q.filter(ProblemPieceRecord.record_date >= date_from)
    if date_to:
        q = q.filter(ProblemPieceRecord.record_date <= date_to)
    total = q.count()
    items = q.order_by(ProblemPieceRecord.record_date.desc().nullslast(), ProblemPieceRecord.id.desc()).offset(skip).limit(limit).all()
    return {"items": [ProblemPieceResponse.model_validate(i) for i in items], "total": total}


@router.get("/problem-piece/{pp_id}", response_model=ProblemPieceResponse)
def get_problem_piece(pp_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    pp = db.query(ProblemPieceRecord).filter(ProblemPieceRecord.id == pp_id).first()
    if not pp:
        raise HTTPException(status_code=404, detail="记录不存在")
    return ProblemPieceResponse.model_validate(pp)


@router.post("/problem-piece", response_model=ProblemPieceResponse, status_code=201)
def create_problem_piece(data: ProblemPieceCreate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    pp = ProblemPieceRecord(
        record_date=data.record_date or date.today(),
        carrier=data.carrier,
        express_no=(data.express_no or "").strip() or None,
        problem_desc=data.problem_desc,
        loss_amount=data.loss_amount,
    )
    db.add(pp)
    db.commit()
    db.refresh(pp)
    return ProblemPieceResponse.model_validate(pp)


@router.put("/problem-piece/{pp_id}", response_model=ProblemPieceResponse)
def update_problem_piece(pp_id: int, data: ProblemPieceUpdate, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    pp = db.query(ProblemPieceRecord).filter(ProblemPieceRecord.id == pp_id).first()
    if not pp:
        raise HTTPException(status_code=404, detail="记录不存在")
    update_data = data.model_dump(exclude_unset=True)
    for k, v in update_data.items():
        setattr(pp, k, v)
    db.commit()
    db.refresh(pp)
    return ProblemPieceResponse.model_validate(pp)


@router.delete("/problem-piece/{pp_id}")
def delete_problem_piece(pp_id: int, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    pp = db.query(ProblemPieceRecord).filter(ProblemPieceRecord.id == pp_id).first()
    if not pp:
        raise HTTPException(status_code=404, detail="记录不存在")
    db.delete(pp)
    db.commit()
    return {"ok": True}


@router.post("/problem-piece/batch-delete")
def batch_delete_problem_piece(ids: List[int], db: Session = Depends(get_db), _: User = Depends(require_admin)):
    deleted = db.query(ProblemPieceRecord).filter(ProblemPieceRecord.id.in_(ids)).delete(synchronize_session=False)
    db.commit()
    return {"ok": True, "deleted": deleted}


@router.get("/export/problem-piece")
def export_problem_piece_xlsx(
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """按时间段导出问题件登记为 xlsx"""
    from openpyxl import Workbook
    from fastapi.responses import StreamingResponse
    import io

    q = db.query(ProblemPieceRecord)
    if date_from:
        q = q.filter(ProblemPieceRecord.record_date >= date_from)
    if date_to:
        q = q.filter(ProblemPieceRecord.record_date <= date_to)
    rows = q.order_by(ProblemPieceRecord.record_date.desc().nullslast(), ProblemPieceRecord.id.desc()).all()

    wb = Workbook()
    ws = wb.active
    ws.title = "问题件登记"
    ws.append(PROBLEM_PIECE_HEADERS)
    for pp in rows:
        ws.append([str(pp.record_date or ""), pp.carrier or "", pp.express_no or "", pp.problem_desc or "", pp.loss_amount if pp.loss_amount is not None else ""])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=problem_piece.xlsx"},
    )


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


CP_EXPORT_HEADERS = [
    "项目名称", "下单日期", "封面类型", "封面名称", "纸质", "纸张厚度", "印刷面",
    "颜色", "成品尺寸(mm)", "预计交货日期", "品种数量说明", "仓库位置",
    "文件是否已存服务器", "收货日期", "到货数量", "货物质量", "其他说明", "状态",
]

CP_STATUS_CN = {"待下印": "pending", "已下单": "ordered", "已到货": "received", "已完成": "done"}
CP_STATUS_EN = {"pending": "待下印", "ordered": "已下单", "received": "已到货", "done": "已完成"}


def _cp_row_values(cp: CoverPrint) -> list:
    return [
        cp.project_name or "",
        str(cp.order_date or ""),
        cp.cover_type or "",
        cp.cover_name or "",
        cp.paper or "",
        cp.thickness or "",
        cp.print_side or "",
        cp.color or "",
        cp.finished_size or "",
        str(cp.expected_delivery_date or ""),
        cp.qty_desc or "",
        cp.warehouse or "",
        cp.file_saved or "",
        str(cp.receive_date or ""),
        cp.received_qty if cp.received_qty is not None else "",
        cp.quality or "",
        cp.notes or "",
        CP_STATUS_EN.get(cp.status, cp.status or ""),
    ]


def _cp_parse_date(s: Optional[str]):
    if not s:
        return None
    s = str(s).strip()[:10]
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%Y.%m.%d", "%Y年%m月%d日"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


@router.get("/export/cover-print")
def export_cover_print_xlsx(
    date_from: Optional[date] = Query(None),
    date_to: Optional[date] = Query(None),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """导出封面印刷数据为 xlsx"""
    from openpyxl import Workbook
    from fastapi.responses import StreamingResponse
    import io

    q = db.query(CoverPrint)
    if date_from:
        q = q.filter(CoverPrint.order_date >= date_from)
    if date_to:
        q = q.filter(CoverPrint.order_date <= date_to)
    cps = q.options(joinedload(CoverPrint.items)).order_by(CoverPrint.id).all()

    wb = Workbook()
    ws = wb.active
    ws.title = "封面印刷"
    ws.append(CP_EXPORT_HEADERS)
    for cp in cps:
        row = _cp_row_values(cp)
        # 追加明细列
        items_str = "; ".join(
            f"{i.term_type or ''}/{i.class_name or ''}/{i.cover_color or ''}x{i.quantity or 0}"
            for i in cp.items
        )
        row.append(items_str)
        ws.append(row)
    ws.append([])
    ws.append(["明细表.学制规格", "明细表.班级", "明细表.封面颜色", "明细表.数量"])
    for cp in cps:
        for i in cp.items:
            ws.append([i.term_type or "", i.class_name or "", i.cover_color or "", i.quantity or 0])

    buf = io.BytesIO()
    wb.save(buf)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=cover_print.xlsx"},
    )


@router.post("/import/cover-print")
async def import_cover_print(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """导入 xlsx/csv 为封面印刷记录。按表头匹配列，明细行用 明细表.* 列。"""
    from openpyxl import load_workbook
    import io
    import csv

    data = await file.read()
    fname = (file.filename or "").lower()

    rows = []
    if fname.endswith((".xlsx", ".xlsm")):
        wb = load_workbook(io.BytesIO(data), data_only=True)
        ws = wb.active
        all_rows = [list(r) for r in ws.iter_rows(values_only=True)]
        rows = all_rows
    elif fname.endswith(".csv"):
        text = data.decode("utf-8-sig", errors="ignore")
        rows = [list(r) for r in csv.reader(text.splitlines())]
    else:
        raise HTTPException(status_code=400, detail="仅支持 .xlsx / .csv")

    if not rows:
        raise HTTPException(status_code=400, detail="文件为空")

    header = [str(h).strip() if h is not None else "" for h in rows[0]]
    col_idx = {h: i for i, h in enumerate(header)}

    def get(row, key):
        i = col_idx.get(key)
        if i is None or i >= len(row):
            return None
        v = row[i]
        return v

    def parse_int(v):
        if v is None or str(v).strip() == "":
            return None
        try:
            return int(float(str(v)))
        except ValueError:
            return None

    created = 0
    current: Optional[CoverPrint] = None
    for row in rows[1:]:
        if not any(c is not None and str(c).strip() != "" for c in row):
            continue  # 整行全空：跳过

        # 主档关键字段：项目名称 / 下单日期 / 封面类型 / 封面名称 / 纸质
        main_fields = [get(row, "项目名称"), get(row, "下单日期"), get(row, "封面类型"), get(row, "封面名称"), get(row, "纸质")]
        has_main = any(v is not None and str(v).strip() != "" for v in main_fields)

        # 明细行：学制规格 / 班级 / 封面颜色 / 数量（任意一个非空就算明细）
        detail_fields = [get(row, "明细表.学制规格") or get(row, "学制规格"),
                         get(row, "明细表.班级") or get(row, "班级"),
                         get(row, "明细表.封面颜色") or get(row, "封面颜色"),
                         get(row, "明细表.数量") or get(row, "数量")]
        has_detail = any(v is not None and str(v).strip() != "" for v in detail_fields)

        if has_main:
            # 开一条新记录（主档非空）
            total_qty = parse_int(get(row, "到货数量")) or 0
            current = CoverPrint(
                project_name=(str(get(row, "项目名称") or "").strip() or None),
                order_date=_cp_parse_date(get(row, "下单日期")),
                cover_type=(str(get(row, "封面类型") or "").strip() or None),
                cover_name=(str(get(row, "封面名称") or "").strip() or None),
                paper=(str(get(row, "纸质") or "").strip() or None),
                thickness=(str(get(row, "纸张厚度") or "").strip() or None),
                print_side=(str(get(row, "印刷面") or "").strip() or None),
                color=(str(get(row, "颜色") or "").strip() or None),
                finished_size=(str(get(row, "成品尺寸(mm)") or "").strip() or None),
                expected_delivery_date=_cp_parse_date(get(row, "预计交货日期")),
                qty_desc=(str(get(row, "品种数量说明") or "").strip() or None),
                warehouse=(str(get(row, "仓库位置") or "").strip() or None),
                file_saved=(str(get(row, "文件是否已存服务器") or "").strip() or None),
                receive_date=_cp_parse_date(get(row, "收货日期")),
                received_qty=parse_int(get(row, "到货数量")),
                quality=(str(get(row, "货物质量") or "").strip() or None),
                notes=(str(get(row, "其他说明") or "").strip() or None),
                total_quantity=total_qty,
            )
            status_cn = (str(get(row, "状态") or "").strip())
            current.status = CP_STATUS_CN.get(status_cn, status_cn or "pending")
            db.add(current)
            db.flush()
            created += 1

        # 明细行：只挂到当前主档；若尚无主档（孤行）则跳过，不造空记录
        if has_detail and current is not None:
            term_type = (str(detail_fields[0] or "").strip() or None)
            class_name = (str(detail_fields[1] or "").strip() or None)
            cover_color = (str(detail_fields[2] or "").strip() or None)
            quantity = parse_int(detail_fields[3]) or 0
            item = CoverPrintItem(term_type=term_type, class_name=class_name, cover_color=cover_color, quantity=quantity)
            current.items.append(item)
            db.add(item)

    db.commit()
    return {"ok": True, "created": created}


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


# ═══════════════════════════════════════
#  全量数据备份 / 恢复（管理员）
# ═══════════════════════════════════════

BACKUP_TABLES = [
    "option_configs", "users", "customer_contacts", "customers",
    "order_items", "orders", "notifications",
    "ledger_records", "cover_print_items", "cover_prints",
    "inner_certs", "notebook_print_items", "notebook_prints",
    "express_weight_records", "problem_piece_records",
]


def _cell_serializable(v):
    if isinstance(v, (bytes, bytearray)):
        return v.hex()
    if isinstance(v, (datetime, date)):
        return v.isoformat()
    return v


@router.get("/backup")
def export_full_backup(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    """导出全量数据库为 JSON 文件（所有业务表）"""
    from fastapi.responses import StreamingResponse
    from sqlalchemy import text as sql_text
    import io

    data = {}
    for table in BACKUP_TABLES:
        exists = db.execute(sql_text(f"SELECT name FROM sqlite_master WHERE type='table' AND name='{table}'")).fetchone()
        if not exists:
            continue
        cols = [r[1] for r in db.execute(sql_text(f"PRAGMA table_info({table})")).fetchall()]
        rows = db.execute(sql_text(f"SELECT * FROM {table}")).fetchall()
        data[table] = {
            "columns": cols,
            "rows": [[_cell_serializable(c) for c in row] for row in rows],
        }

    payload = {
        "app": "niuba-oa",
        "version": 1,
        "exported_at": datetime.now().isoformat(),
        "tables": data,
    }
    json_str = json.dumps(payload, ensure_ascii=False, default=str).encode("utf-8")
    buf = io.BytesIO(json_str)
    buf.seek(0)
    fname = f"niuba_oa_backup_{date.today().isoformat()}.json"
    return StreamingResponse(
        buf,
        media_type="application/json",
        headers={"Content-Disposition": f"attachment; filename={fname}"},
    )


@router.post("/restore")
async def import_full_backup(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    """从 JSON 备份文件恢复全量数据（清空并重写所有业务表）"""
    from sqlalchemy import text as sql_text

    raw = await file.read()
    try:
        payload = json.loads(raw.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="备份文件格式无效")

    tables = payload.get("tables", {})
    if not tables:
        raise HTTPException(status_code=400, detail="备份文件为空")

    # 先删子表再删主表，避免外键约束
    order = [
        "order_items", "orders", "customer_contacts", "customers", "notifications",
        "cover_print_items", "cover_prints", "inner_certs",
        "notebook_print_items", "notebook_prints",
        "express_weight_records", "problem_piece_records",
        "option_configs", "users", "ledger_records",
    ]
    counts = {}
    for table in order:
        tdata = tables.get(table)
        if not tdata:
            continue
        cols = tdata["columns"]
        rows = tdata["rows"]
        db.execute(sql_text(f"DELETE FROM {table}"))
        if rows and cols:
            col_str = ", ".join(cols)
            placeholders = ", ".join([f":{c}" for c in cols])
            insert_sql = sql_text(f"INSERT INTO {table} ({col_str}) VALUES ({placeholders})")
            for row in rows:
                rec = dict(zip(cols, row))
                db.execute(insert_sql, rec)
            counts[table] = len(rows)
        else:
            counts[table] = 0

    db.commit()
    return {"ok": True, "restored": counts}
