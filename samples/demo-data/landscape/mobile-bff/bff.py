from payments_client import PaymentsClient

client = PaymentsClient()


def show_payment(pid):
    return client.get_status(pid)
