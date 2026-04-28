from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy.orm import Session
from . import models, schemas
from .database import engine, get_db
from typing import List

models.base.metadata.create_all(bind=engine)

app = FastAPI()

@app.post("/estimates/", response_model=schemas.Estimate)
def create_estimate(estimate: schemas.EstimateCreate, db: Session = Depends(get_db)):
    db_estimate = models.Estimate(**estimate.model_dump())
    db.add(db_estimate)
    db.commit()
    db.refresh(db_estimate)
    return db_estimate

@app.get("/estimates/", response_model=List[schemas.Estimate])
def read_estimates(skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    estimates = db.query(models.Estimate).offset(skip).limit(limit).all()
    return estimates

@app.get("/estimates/{estimate_id}", response_model=schemas.Estimate)
def read_estimate(estimate_id: int, db: Session = Depends(get_db)):
    db_estimate = db.query(models.Estimate).filter(models.Estimate.id == estimate_id).first()
    if not db_estimate:
        raise HTTPException(status_code=404, detail="Estimate not found")
    return db_estimate

@app.post("/estimates/{estimate_id}/line_items/", response_model=schemas.LineItem)
def create_line_item_for_estimate(estimate_id: int, line_item: schemas.LineItemCreate, db: Session = Depends(get_db)):
    db_estimate = db.query(models.Estimate).filter(models.Estimate.id == estimate_id).first()
    if not db_estimate:
        raise HTTPException(status_code=404, detail="Estimate not found")
    
    db_line_item = models.LineItem(**line_item.model_dump(), estimateID=estimate_id)
    db.add(db_line_item)
    db.commit()
    db.refresh(db_line_item)
    return db_line_item
