import os
import requests


def pull_status(pid):
    return requests.get(os.environ["LEDGER_UPSTREAM"] + "/payments/" + pid + "/status").json()
