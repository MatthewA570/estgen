from pydantic import BaseModel
from typing import List

class LineItemBase(BaseModel):
    description: str
    quantity: int
    unitPrice: float
    totalPrice: float

class LineItemCreate(LineItemBase):
    pass

class LineItem(LineItemBase):
    id: int
    estimateID: int

    class Config:
        from_attributes = True

class EstimateBase(BaseModel):
    date: str
    clientId: int
    totalTax: float
    grandTotal: float

class EstimateCreate(EstimateBase):
    pass

class Estimate(EstimateBase):
    id: int
    line_items: List[LineItem] = []

    class Config:
        from_attributes = True
