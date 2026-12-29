#!/usr/bin/env bash
# 一键发布脚本：先自动执行多端真机 UI 验收门禁（360x520 / 390x580 / 844x390 / 1280x720 / 720x1280 + 深色模式）
# 全部通过后再部署到 GCP 虚拟机并做线上健康检查。传 --skip-gate 可跳过本地 UI 门禁。
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

if [[ "${1:-}" != "--skip-gate" ]]; then
  echo ">>> [1/2] 运行发布前多端 UI 自动验收门禁..."
  python3 "$REPO_ROOT/scripts/ui-gate.py"
fi

echo ">>> [2/2] 同步代码到 GCP 服务器并重启服务..."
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
