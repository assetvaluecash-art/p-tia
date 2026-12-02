from client import fetch_status


def reconcile(payment_id):
    s = fetch_status(payment_id)
    return s["status"]
