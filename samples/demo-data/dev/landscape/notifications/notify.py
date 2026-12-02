import requests


def build_url(pid):
    return "https://example.invalid/" + str(pid)


def send(pid):
    url = build_url(pid)
    return requests.post(url)
