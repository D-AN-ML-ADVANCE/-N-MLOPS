import json
import os
import unittest
from unittest.mock import patch

import resend_mail

EMAIL = "recipient@example.com"
SENDER = "QueueLess <verify@example.com>"


class ResendTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, RESEND_API_KEY="re_test", RESEND_FROM=SENDER)
        env.start()
        self.addCleanup(env.stop)
        transport = patch("resend_mail.http.client.HTTPSConnection")
        self.https = transport.start()
        self.addCleanup(transport.stop)
        self.conn = self.https.return_value
        self.response = self.conn.getresponse.return_value
        self.response.status = 200
        self.response.read.return_value = b'{"id":"message-id"}'

    def test_disabled_without_configuration(self):
        for key in ("RESEND_API_KEY", "RESEND_FROM"):
            with patch.dict(os.environ, {key: " "}):
                self.assertFalse(resend_mail.enabled())
                self.assertFalse(resend_mail.send(EMAIL, "012345"))
        self.https.assert_not_called()

    def test_invalid_input_never_sent(self):
        for email, code in [("bad", "123456"), (EMAIL + "," + EMAIL, "123456"), (EMAIL, "details")]:
            self.assertFalse(resend_mail.send(email, code))
        self.https.assert_not_called()

    def test_reject_malformed_recipient_before_transport(self):
        for address in ('a@', '@b', 'a@b@c', 'a@b\r\nX: test', 'a@b\x00', 'a@b\x7f',
                        'a b@c', '<a@b>', 'a@b;c@d', 'a' * 253 + '@b'):
            self.assertFalse(resend_mail.send(address, '123456'))
        self.https.assert_not_called()

    def test_minimal_request(self):
        self.assertTrue(resend_mail.enabled())
        self.assertTrue(resend_mail.send(EMAIL, "012345"))
        self.https.assert_called_once_with("api.resend.com", timeout=6)
        method, path, body, headers = self.conn.request.call_args.args
        self.assertEqual((method, path), ("POST", "/emails"))
        self.assertEqual(headers["Authorization"], "Bearer re_test")
        self.assertEqual(headers["Content-Type"], "application/json")
        payload = json.loads(body)
        self.assertEqual(set(payload), {"from", "to", "subject", "text"})
        self.assertEqual(payload["from"], SENDER)
        self.assertEqual(payload["to"], [EMAIL])
        self.assertIn("012345", payload["text"])
        self.assertNotIn("012345", payload["subject"])
        self.assertNotIn(EMAIL, payload["text"])
        self.conn.close.assert_called_once()

    def test_rejection_and_redirect(self):
        for status in (307, 401, 429, 500):
            self.response.status = status
            self.assertFalse(resend_mail.send(EMAIL, "012345"))
        self.assertEqual(self.conn.request.call_count, 4)

    def test_invalid_response(self):
        for body in (b"bad", b"[]", b"{}", b'{"id":1}', b'{"id":" "}'):
            self.response.read.return_value = body
            self.assertFalse(resend_mail.send(EMAIL, "012345"))

    def test_timeout(self):
        self.conn.request.side_effect = TimeoutError()
        self.assertFalse(resend_mail.send(EMAIL, "012345"))
        self.conn.request.assert_called_once()
        self.conn.close.assert_called_once()
