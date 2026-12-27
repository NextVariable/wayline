"""Offline checks for the private refresh client staged by npm run test:sites."""
import io
import json
import runpy
from contextlib import redirect_stdout
from unittest.mock import patch

client = runpy.run_path("refresh.py")
origin = "https://wayline.example.com"
payload = {"owner": "owner@example.org", "action": "replace", "observed": 123,
           "rows": [{"title": "private-test-title"}]}
receipt = dict(updated=123, date="2030-01-10", calendar=1, gmail=0, mapped=1)


def check(url, replies, should_pass):
    output = io.StringIO()
    with patch("urllib.request.build_opener") as build, redirect_stdout(output):
        send = build.return_value.open
        send.side_effect = [io.BytesIO(json.dumps(r).encode()) for r in replies]
        try:
            client["update"]("test-only", url, payload)
        except ValueError:
            assert not should_pass and not output.getvalue()
        else:
            assert should_pass and json.loads(output.getvalue()) == receipt
        if url != origin:
            send.assert_not_called()
            return
        first, second = [call.args[0] for call in send.call_args_list]
        for req in (first, second):
            assert req.full_url == origin + "/api/r3/sync"
            assert req.get_header("Oai-sites-authorization") == "Bearer test-only"
        assert json.loads(first.data) == payload
        assert json.loads(second.data) == {"action": "receipt", "owner": payload["owner"]}
        assert build.call_args.args[0]().redirect_request() is None


check(origin + ".invalid", [], False)
check(origin, [receipt, dict(receipt, calendar=0)], False)
check(origin, [dict(receipt, updated=1)] * 2, False)
check(origin, [receipt] * 2, True)
print("Pass: fixed origin, no redirects, matching receipt, minimal output")
