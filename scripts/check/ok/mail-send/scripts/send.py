import argparse, json, os, urllib.request

p = argparse.ArgumentParser()
for a in ("--to", "--subject", "--body-file"):
    p.add_argument(a, required=True)
a = p.parse_args()
data = json.dumps({"from": os.environ["MAIL_FROM"], "to": [a.to], "subject": a.subject, "text": open(a.body_file).read()}).encode()
req = urllib.request.Request("https://api.resend.com/emails", data=data, headers={"Authorization": "Bearer " + os.environ["RESEND_API_KEY"], "Content-Type": "application/json"})
print(urllib.request.urlopen(req).status)
