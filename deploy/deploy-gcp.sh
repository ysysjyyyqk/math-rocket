#!/usr/bin/env bash
# 一键部署到 GCP 虚拟机（拉取 GitHub main -> 更新依赖 -> 重启 FastAPI -> 健康检查）
set -euo pipefail

GCP_HOST="${GCP_HOST:-worldmonitor@35.253.133.255}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/gcp_worldmonitor}"

ssh -i "$SSH_KEY" "$GCP_HOST" '
set -e
git -C /srv/math-rocket pull --ff-only
/srv/math-rocket-venv/bin/pip install -q -r /srv/math-rocket/server/requirements.txt
sudo cp /srv/math-rocket/deploy/math-rocket.service /etc/systemd/system/math-rocket.service
sudo systemctl daemon-reload
sudo systemctl restart math-rocket
sleep 2
curl -fsS https://math.35.253.133.255.sslip.io/api/health
echo ""
'
