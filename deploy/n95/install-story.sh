#!/usr/bin/env bash
# Installs the story timers as user services (no sudo; they run without a login while `loginctl` shows Linger=yes).
#   bash /srv/gme/engine/deploy/n95/install-story.sh
# Episodes are made Monday and Thursday and published Tuesday and Friday 19:00 London (docs/growth/STORY_AUTOMATION.md).
set -euo pipefail
ENGINE=/srv/gme/engine
UNITS="$HOME/.config/systemd/user"
mkdir -p "$UNITS"
[ "$(loginctl show-user "$USER" -p Linger --value)" = yes ] || { echo "Run once: sudo loginctl enable-linger $USER"; exit 1; }

# exit code 3 = the run stopped and already told the owner on Telegram; anything else unexpected alerts below
service() { cat > "$UNITS/$1.service" <<UNIT
[Unit]
Description=Growth engine: $2
OnFailure=gme-story-alert@%n.service
[Service]
Type=oneshot
WorkingDirectory=$ENGINE
EnvironmentFile=/etc/gme.env
ExecStart=$ENGINE/.venv/bin/python -m gme $3
SuccessExitStatus=3
TimeoutStartSec=36000
Nice=15
CPUWeight=20
MemoryHigh=6G
UNIT
}
timer() { printf '[Unit]\nDescription=%s\n[Timer]\nOnCalendar=%s\nPersistent=true\n[Install]\nWantedBy=timers.target\n' "$2" "$3" > "$UNITS/$1.timer"; }
service gme-story "make and queue the next story episode" "story auto --jobs 3"
service gme-story-report "weekly story report" "story report"
timer gme-story "Make the next story episode (Mon and Thu 08:00 London, again at 20:00 if it stopped)" "Mon,Thu *-*-* 08,20:00:00 Europe/London"
timer gme-story-report "Weekly story report (Sunday 18:00 London)" "Sun *-*-* 18:00:00 Europe/London"
service gme-metrics "collect results for every post and channel" "metrics collect"
timer gme-metrics "Collect results four times a day, away from posting times" "*-*-* 03,09,15,22:20:00 Europe/London"
cat > "$UNITS/gme-story-alert@.service" <<'UNIT'
[Unit]
Description=Alert: %i failed
[Service]
Type=oneshot
EnvironmentFile=/srv/gme/secrets.env
ExecStart=/bin/sh -c 'curl -s --max-time 20 "https://api.telegram.org/bot$$TELEGRAM_BOT_TOKEN/sendMessage" --data-urlencode "chat_id=$$TELEGRAM_CHAT_ID" --data-urlencode "text=Growth engine: %i failed. Run: journalctl --user -u %i -n 50" >/dev/null'
UNIT
systemctl --user daemon-reload
systemctl --user enable --now gme-story.timer gme-story-report.timer gme-metrics.timer
systemctl --user list-timers 'gme-*' --no-pager
