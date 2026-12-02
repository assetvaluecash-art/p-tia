from fastapi import FastAPI
from reconcile import reconcile

app = FastAPI()


@app.get("/reconciliations/{rid}")
def get_reconciliation(rid: str):
    return {"status": reconcile(rid)}
