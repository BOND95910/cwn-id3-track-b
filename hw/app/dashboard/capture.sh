#!/usr/bin/env bash
# Evidence capture on OUR machine (README ขั้นที่ 4 และขั้นที่ 7 ลำดับ 4) with playwright-cli.
#
#   capture.sh login                open a headed browser at cloud.vast.ai · sign in by hand
#   capture.sh login-save           save the signed-in storage state to $VAST_STATE and close
#   capture.sh probe                one blurred shot of Instances and of Billing -> probe-instances.png · probe-billing.png
#   capture.sh run <train|eval> [dir]   every $INTERVAL s: Vast Instances shot (blurred) -> vast.jpg -> scp to
#                                   $SSH_TARGET:~/hw/dashboard/vast.jpg (dashboard panel 1), then a dashboard shot
#                                   -> <prefix>_NNNN.jpg (JPEG q70 · 1280 px · <= 150 KB) -> scp to
#                                   $SSH_TARGET:~/evidence/evidence/live/timelapse/frames/ right away
#   capture.sh video <train|eval> [dir] merge frames into <prefix>.mp4 (1 fps, README command)
#   capture.sh backcheck [out.mp4]  one continuous video: Billing -> Instances, blurred, UTC clock + nonce burned in
#
# Env: VAST_STATE (C:/src/cwn-secrets/vast-state.json · must be outside every git repository · never commit it)
#      DASH_URL (http://127.0.0.1:3431/ through the SSH tunnel) · INTERVAL (20) · MAX_FRAMES (180)
#      SSH_TARGET (root@host · empty = no copy) · SSH_PORT (22) · NONCE (x8waladvy29q)
#      VAST_REMOTE (~/hw/dashboard/vast.jpg · where dashboard/server.py reads VAST_IMAGE on the rented machine)
#      VAST_INSTANCES_URL · VAST_BILLING_URL · BLUR_SELECTORS (extra CSS selectors, comma separated)
#      BACKCHECK_BILLING_S (25) · BACKCHECK_INSTANCES_S (15)
set -u
VAST_STATE="${VAST_STATE:-C:/src/cwn-secrets/vast-state.json}"
DASH_URL="${DASH_URL:-http://127.0.0.1:3431/}"; IV="${INTERVAL:-20}"; MAX="${MAX_FRAMES:-180}"
NONCE="${NONCE:-x8waladvy29q}"; SSH_PORT="${SSH_PORT:-22}"; VAST_REMOTE="${VAST_REMOTE:-~/hw/dashboard/vast.jpg}"
INST_URL="${VAST_INSTANCES_URL:-https://cloud.vast.ai/instances/}"
BILL_URL="${VAST_BILLING_URL:-https://cloud.vast.ai/billing/}"
# playwright-cli writes raw page text (no blur) to ./.playwright-cli/ of its working directory:
# run it from a private temp dir so Vast page snapshots never land in a repository, and delete it on exit.
case "$VAST_STATE" in /*|[A-Za-z]:*) ;; *) VAST_STATE="$PWD/$VAST_STATE" ;; esac
PW_HOME="$(mktemp -d)"; pw() { (cd "$PW_HOME" && playwright-cli "$@"); }; PW=(pw)
trap 'rm -rf "$PW_HOME"' EXIT
die() { echo "capture.sh: $*" >&2; exit 1; }

# Blur e-mail, API keys and the balance; keep prices per hour and billing rows readable.
# Re-applied before every shot because the pages are single-page apps that re-render.
BLUR_JS="async page => { await page.evaluate((extra) => {
  const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i, KEY = /[A-Za-z0-9_-]{32,}/, MONEY = /\\\$\s?-?[\d,]+(\.\d+)?/, BAL = /balance|credit/i;
  const blur = el => { el.style.filter = 'blur(8px)'; };
  const leaves = [...document.querySelectorAll('body *')].filter(e => !e.children.length);
  for (const el of leaves) {
    const t = el.textContent || '';
    if (EMAIL.test(t) || KEY.test(t)) { blur(el); continue; }
    if (!MONEY.test(t) || /\/\s*h(r|our)?\b/i.test(t)) continue;
    for (let a = el, i = 0; a && i < 3; a = a.parentElement, i++) {
      const at = a.textContent || '';
      if (BAL.test(at) && at.length < 80) { blur(el); break; }
    }
  }
  for (const el of document.querySelectorAll('input')) if (EMAIL.test(el.value) || KEY.test(el.value)) blur(el);
  for (const s of extra) if (s) document.querySelectorAll(s).forEach(blur);
}, '${BLUR_SELECTORS:-}'.split(',')); }"

OVERLAY_JS="async page => { await page.evaluate((nonce) => {
  let d = document.getElementById('__cwn_clock');
  if (!d) { d = document.createElement('div'); d.id = '__cwn_clock';
    d.style.cssText = 'position:fixed;top:8px;right:8px;z-index:2147483647;background:#000c;color:#7ee787;font:bold 18px monospace;padding:6px 10px;border-radius:4px;pointer-events:none';
    document.body.appendChild(d);
    setInterval(() => { const s = new Date().toISOString(); d.textContent = s.slice(0, 10) + ' ' + s.slice(11, 19) + ' UTC · nonce ' + nonce; }, 200); }
}, '$NONCE'); }"

need_state() {
  [ -s "$VAST_STATE" ] || die "no storage state at $VAST_STATE (run: capture.sh login, sign in, capture.sh login-save)"
}
state_outside_git() {
  git -C "$(dirname "$VAST_STATE")" rev-parse --is-inside-work-tree >/dev/null 2>&1 \
    && die "$VAST_STATE is inside a git repository; keep the storage state outside every repository"
  return 0
}
vast_open() { # $1 session
  "${PW[@]}" -s="$1" open >/dev/null && "${PW[@]}" -s="$1" resize 1280 720 >/dev/null \
    && "${PW[@]}" -s="$1" state-load "$VAST_STATE" >/dev/null || die "cannot open browser session $1"
}
vast_shot() { # $1 session · $2 url · $3 out.png
  "${PW[@]}" -s="$1" goto "$2" >/dev/null || return 1
  sleep 4
  "${PW[@]}" -s="$1" run-code "$BLUR_JS" >/dev/null || return 1
  "${PW[@]}" -s="$1" screenshot --filename="$3" >/dev/null && [ -s "$3" ]
}
to_jpg() { # $1 in.png · $2 out.jpg · JPEG 1280 px, quality 70 or lower until <= 150 KB
  local q=70
  while :; do
    ffmpeg -y -loglevel error -i "$1" -vf scale=1280:-2 -q:v $(( (100-q)/3+2 )) "$2" || return 1
    [ "$(stat -c %s "$2")" -le 153600 ] || [ $q -le 40 ] && break
    q=$((q-10))
  done
}
copy_up() { # $1 local file · $2 remote path
  [ -n "${SSH_TARGET:-}" ] || return 0
  scp -q -P "$SSH_PORT" -o ConnectTimeout=10 "$1" "$SSH_TARGET:$2" || echo "scp failed: $1 -> $2" >&2
}

case "${1:-}" in
login)
  state_outside_git; mkdir -p "$(dirname "$VAST_STATE")"
  "${PW[@]}" -s=vastlogin open --headed https://cloud.vast.ai/ >/dev/null
  echo "sign in to cloud.vast.ai in the opened window, then run: capture.sh login-save" ;;
login-save)
  state_outside_git
  "${PW[@]}" -s=vastlogin state-save "$VAST_STATE" >/dev/null && "${PW[@]}" -s=vastlogin close >/dev/null
  need_state; echo "saved storage state -> $VAST_STATE (outside the repository; never commit it)" ;;
probe)
  need_state; state_outside_git; vast_open vastprobe
  vast_shot vastprobe "$INST_URL" "$PWD/probe-instances.png" && vast_shot vastprobe "$BILL_URL" "$PWD/probe-billing.png"
  rc=$?; "${PW[@]}" -s=vastprobe close >/dev/null
  [ $rc = 0 ] && echo "check the blur by eye: $PWD/probe-instances.png $PWD/probe-billing.png" || die "probe failed" ;;
run)
  P="${2:-train}"; D="${3:-frames}"; mkdir -p "$D"
  need_state; state_outside_git
  trap '"${PW[@]}" -s=vastrun close >/dev/null 2>&1; "${PW[@]}" -s=dashrun close >/dev/null 2>&1; rm -rf "$PW_HOME"' EXIT
  vast_open vastrun
  "${PW[@]}" -s=dashrun open >/dev/null && "${PW[@]}" -s=dashrun resize 1280 720 >/dev/null || die "cannot open dashboard session"
  tmp="$(mktemp -d)"; n=$(ls "$D"/${P}_*.jpg 2>/dev/null | wc -l)
  while [ "$n" -lt "$MAX" ]; do
    t0=$(date +%s)
    if vast_shot vastrun "$INST_URL" "$tmp/vast.png" && to_jpg "$tmp/vast.png" "$tmp/vast.jpg"; then
      copy_up "$tmp/vast.jpg" "$VAST_REMOTE"
    else echo "vast capture failed (dashboard keeps the previous vast.jpg)" >&2; fi
    out="$(printf '%s/%s_%04d.jpg' "$D" "$P" $((n+1)))"
    if "${PW[@]}" -s=dashrun goto "$DASH_URL" >/dev/null && sleep 1.5 \
       && "${PW[@]}" -s=dashrun screenshot --filename="$tmp/dash.png" >/dev/null && to_jpg "$tmp/dash.png" "$out"; then
      n=$((n+1)); copy_up "$out" "~/evidence/evidence/live/timelapse/frames/"
      echo "$(date -u +%H:%M:%S) frame $out $(stat -c %s "$out") B"
    else echo "dashboard capture failed" >&2; fi
    s=$(( IV - ($(date +%s) - t0) )); [ $s -le 0 ] || sleep $s
  done ;;
video)
  P="${2:-train}"; D="${3:-frames}"
  exec ffmpeg -y -framerate 1 -i "$D/${P}_%04d.jpg" -vf scale=1280:-2 -c:v libx264 -crf 28 -preset slow -pix_fmt yuv420p "$D/../$P.mp4" ;;
backcheck)
  OUT="${2:-vast_backcheck.mp4}"; need_state; state_outside_git
  tmp="$(mktemp -d)"; vast_open vastback
  "${PW[@]}" -s=vastback goto "$BILL_URL" >/dev/null; sleep 4
  "${PW[@]}" -s=vastback run-code "$BLUR_JS" >/dev/null; "${PW[@]}" -s=vastback run-code "$OVERLAY_JS" >/dev/null
  "${PW[@]}" -s=vastback video-start "$tmp/back.webm" --size 1280x720 >/dev/null || die "video-start failed"
  hold() { local end=$(( $(date +%s) + $1 )); while [ "$(date +%s)" -lt $end ]; do "${PW[@]}" -s=vastback run-code "$BLUR_JS" >/dev/null; sleep 1; done; }
  hold "${BACKCHECK_BILLING_S:-25}"   # wall-clock seconds, so Billing + Instances stay under the 60 s cut below
  "${PW[@]}" -s=vastback goto "$INST_URL" >/dev/null
  "${PW[@]}" -s=vastback run-code "$BLUR_JS" >/dev/null; "${PW[@]}" -s=vastback run-code "$OVERLAY_JS" >/dev/null
  hold "${BACKCHECK_INSTANCES_S:-15}"
  "${PW[@]}" -s=vastback video-stop >/dev/null; "${PW[@]}" -s=vastback close >/dev/null
  ffmpeg -y -loglevel error -i "$tmp/back.webm" -t 60 -vf "scale=1280:720" -c:v libx264 -crf 28 -preset slow -pix_fmt yuv420p "$OUT" \
    || die "ffmpeg failed"
  echo "$OUT $(stat -c %s "$OUT") B · $(ffprobe -v error -show_entries format=duration -of csv=p=0 "$OUT") s" ;;
*) sed -n '2,20p' "$0"; exit 2 ;;
esac
