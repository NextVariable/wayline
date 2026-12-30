#!/bin/bash
set -eu
cd "$(dirname "$0")"
if [ -f "打开 Wayline.command" ]; then
  exec /bin/bash "打开 Wayline.command" --manage-invites
fi
exec /bin/bash Wayline.command --manage-invites
