"""Owner-only Sites job. Never print user data or credentials."""
import json
import sys
import urllib.request as http

class NoRedirect(http.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None

def update(token, url, payload):
    if url != "https://wayline.example.com" or not token:
        raise ValueError()
    def send(data):
        req = http.Request(url + "/api/r3/sync", data=json.dumps(data).encode(),
            headers={"Content-Type": "application/json", "OAI-Sites-Authorization": "Bearer " + token})
        with http.build_opener(NoRedirect).open(req,timeout=30) as res:
            return json.load(res)
    result = send(payload)
    receipt = send({"action": "receipt", "owner":payload["owner"]})
    if receipt != result or receipt.get("updated") != payload["observed"]:
        raise ValueError()
    print(json.dumps({k:receipt[k] for k in ("calendar","gmail","mapped","date","updated")}))

if __name__ == "__main__":
    try:
        update(*json.loads(input()))
    except Exception as e:
        print(type(e).__name__,getattr(e,"code","incomplete"))
        sys.exit(1)
