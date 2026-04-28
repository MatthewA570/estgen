from sqlalchemy import Column, Integer, String, Float, ForeignKey
from sqlalchemy.orm import declarative_base, relationship

base = declarative_base()

class Client(base):
    __tablename__ = 'client'
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    email = Column(String)
    phone = Column(String)

    estimates = relationship("Estimate", back_populates="client")

class Estimate(base):
    __tablename__ = 'estimate'
    id = Column(Integer, primary_key=True, index=True)
    date = Column(String)
    clientId = Column(Integer, ForeignKey('client.id'))
    totalTax = Column(Float)
    grandTotal = Column(Float)

    client = relationship("Client", back_populates="estimates")
    line_items = relationship("LineItem", back_populates="estimate")

class LineItem(base):
    __tablename__ = 'lineItem'
    id = Column(Integer, primary_key=True, index=True)
    estimateID = Column(Integer, ForeignKey('estimate.id'))
    description = Column(String)
    quantity = Column(Integer)
    unitPrice = Column(Float)
    totalPrice = Column(Float)

    estimate = relationship("Estimate", back_populates="line_items")