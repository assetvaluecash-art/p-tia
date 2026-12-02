import os
import requests

PAYMENTS_BASE_URL = os.getenv("PAYMENTS_BASE_URL", "http://payments-service")


def fetch_status(payment_id: str):
    r = requests.get(f"{PAYMENTS_BASE_URL}/payments/{payment_id}/status", timeout=3)
    return r.json()
