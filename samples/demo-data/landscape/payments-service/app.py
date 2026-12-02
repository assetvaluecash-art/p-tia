from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()


class PaymentStatus(BaseModel):
    payment_id: str
    status: str
    amount: float


class PaymentRequest(BaseModel):
    account: str
    amount: float


def lookup(payment_id: str):
    return {"payment_id": payment_id, "status": "SETTLED", "amount": 10.0}


@app.get("/payments/{payment_id}/status", response_model=PaymentStatus)
def get_status(payment_id: str):
    return lookup(payment_id)


@app.post("/payments")
def create_payment(req: PaymentRequest):
    return {"ok": True}
