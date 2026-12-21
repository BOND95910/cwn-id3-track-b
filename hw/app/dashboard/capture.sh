#!/usr/bin/env bash
# Evidence capture on OUR machine (README ขั้นที่ 4 และขั้นที่ 7 ลำดับ 4) with playwright-cli.
#
#   capture.sh login                open a headed browser at cloud.vast.ai · sign in by hand
#   capture.sh login-save           save the signed-in storage state to $VAST_STATE and close
#   capture.sh probe                one blurred shot of Instances and of Billing -> probe-instances.png · probe-billing.png
#   capture.sh run <train|eval> [dir]   while the live phase is <train|eval>: a dashboard shot every $INTERVAL s
#                                   -> <prefix>_NNNN.jpg (JPEG q70 · 1280 px · <= 150 KB). Two background loops:
#                                   uploads every frame not yet sent to $SSH_TARGET:~/evidence/evidence/live/timelapse/frames/
#                                   (a failed copy is retried on the next pass) and refreshes the blurred Vast Instances
#                                   shot at $SSH_TARGET:~/hw/dashboard/vast.jpg (dashboard panel 1), so neither can delay
#                                   a frame. Waits while the phase is earlier, stops when the phase has moved on.
#   capture.sh video <train|eval> [dir] merge frames into <prefix>.mp4 (1 fps, README command) ON THE RENTED MACHINE
#                                   when $SSH_TARGET is set (README step 4.5; needs ffmpeg there), else locally
#   capture.sh backcheck [out.mp4]  one continuous video: Billing -> Instances, blurred, UTC clock + nonce burned in
#
# Env: VAST_STATE (C:/src/cwn-secrets/vast-state.json · must be outside every git repository · never commit it)
#      DASH_URL (http://127.0.0.1:3431/ through the SSH tunnel) · PHASE_URL (page that shows the live phase)
#      INTERVAL (20) · MAX_FRAMES (180) · SSH_TARGET (root@host · empty = no copy) · SSH_PORT (22) · NONCE (x8waladvy29q)
#      VAST_REMOTE (~/hw/dashboard/vast.jpg · where dashboard/server.py reads VAST_IMAGE on the rented machine)
#      VAST_INSTANCES_URL · VAST_BILLING_URL · BLUR_SELECTORS (extra CSS selectors, comma separated)
#      BACKCHECK_BILLING_S (25) · BACKCHECK_INSTANCES_S (15) · needs python with Pillow (JPEG quality 70)
set -u
VAST_STATE="${VAST_STATE:-C:/src/cwn-secrets/vast-state.json}"
DASH_URL="${DASH_URL:-http://127.0.0.1:3431/}"; PHASE_URL="${PHASE_URL:-$DASH_URL}"
IV="${INTERVAL:-20}"; MAX="${MAX_FRAMES:-180}"
NONCE="${NONCE:-x8waladvy29q}"; SSH_PORT="${SSH_PORT:-22}"; VAST_REMOTE="${VAST_REMOTE:-~/hw/dashboard/vast.jpg}"
INST_URL="${VAST_INSTANCES_URL:-https://cloud.vast.ai/instances/}"
BILL_URL="${VAST_BILLING_URL:-https://cloud.vast.ai/billing/}"
REMOTE_TL="~/evidence/evidence/live/timelapse"   # expanded by the remote shell
# playwright-cli writes raw page text (no blur) to ./.playwright-cli/ of its working directory:
# run it from a private temp dir so Vast page snapshots never land in a repository, and delete it on exit.
case "$VAST_STATE" in /*|[A-Za-z]:*) ;; *) VAST_STATE="$PWD/$VAST_STATE" ;; esac
PW_HOME="$(mktemp -d)"; pw() { (cd "$PW_HOME" && playwright-cli "$@"); }; PW=(pw)
trap 'rm -rf "$PW_HOME"' EXIT
die() { echo "capture.sh: $*" >&2; exit 1; }

# Blur e-mail, API keys and the remaining balance (README ขั้นที่ 7 ลำดับ 4); keep prices per hour and billing rows
# readable. Text nodes, not leaf elements, so "<button><img>me@x.com</button>" is caught too. A MutationObserver
# re-applies it before the next paint when the single-page app re-renders; installed as an init script as well so a
# page that loads while the back-check video records is blurred from its first paint.
BLUR_FN="(extra) => {
  const EMAIL = /[^\s@]+@[^\s@]+\.[a-z]{2,}/i, KEY = /[A-Za-z0-9_-]{32,}/, MONEY = /\\\$\s?-?[\d,]+(\.\d+)?/,
        BAL = /balance|credit/i, RATE = /\/\s*h(r|our)?\b/i, RUNWAY = /balance will reach|will reach \\\$/i;
  const blur = el => { if (el && el.style && el.style.filter !== 'blur(8px)') el.style.filter = 'blur(8px)'; };
  const sweep = () => {
    if (!document.body) return;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      const t = n.nodeValue || '', el = n.parentElement;
      if (!el || !t.trim()) continue;
      if (EMAIL.test(t) || KEY.test(t)) { blur(el); continue; }
      if (RUNWAY.test(t) || RUNWAY.test(el.textContent || '')) { blur(el); continue; }  // banner text is over 80 chars
      if (!MONEY.test(t) || RATE.test(t)) continue;
      for (let a = el, i = 0; a && i < 4; a = a.parentElement, i++) {
        const at = a.textContent || '';
        if (BAL.test(at) && at.length < 80) { blur(el); break; }
      }
    }
    for (const el of document.querySelectorAll('input')) if (EMAIL.test(el.value) || KEY.test(el.value)) blur(el);
    for (const s of extra) if (s) document.querySelectorAll(s).forEach(blur);
  };
  sweep();
  if (!window.__cwnBlur) {
    let q = 0;
    window.__cwnBlur = new MutationObserver(() => { if (!q) q = requestAnimationFrame(() => { q = 0; sweep(); }); });
    window.__cwnBlur.observe(document, { subtree: true, childList: true, characterData: true });
  }
}"
BLUR_SEL="'${BLUR_SELECTORS:-}'.split(',')"
BLUR_JS="async page => { await page.evaluate($BLUR_FN, $BLUR_SEL); }"
BLUR_INIT_JS="async page => { await page.addInitScript($BLUR_FN, $BLUR_SEL); }"
# README:683 needs the instance row (start, end, amount): at 1280x720 the Transaction History table sits below
# the fold of the Billing page's inner scroll box, so bring its heading to the top before recording.
ROWS_JS="async page => { await page.getByText('Transaction History', { exact: true }).first()
  .evaluate(e => e.scrollIntoView({ block: 'start' }), null, { timeout: 5000 }); }"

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
# Signed out, Vast sends /instances/ to /create/ (the GPU search page) with a Login button and a cookie banner
# (checked 2026-12-21 with an empty storage state). On the item 10 run panel 1 showed that page for 15 frames and the
# cookie banner for 3 more, so both are refused: the dashboard keeps its last good image and the log says what to do.
# (The banner cannot be dismissed from here: its overlay swallows clicks and a dispatched click does not close it.)
AUTH_JS="async page => {
  if (await page.getByRole('button', { name: /reject non-essential/i }).first().isVisible().catch(() => false))
    throw new Error('Vast cookie banner is open');
  const login = page.getByRole('button', { name: /^log ?in\$/i }).or(page.getByRole('link', { name: /^log ?in\$/i }));
  const path = new URL(page.url()).pathname;
  if (!/^\\/(instances|billing)\\//.test(path) || await login.first().isVisible().catch(() => false))
    throw new Error('Vast is signed out (page ' + path + ')');
}"
vast_open() { # $1 session
  "${PW[@]}" -s="$1" open >/dev/null && "${PW[@]}" -s="$1" resize 1280 720 >/dev/null \
    && "${PW[@]}" -s="$1" state-load "$VAST_STATE" >/dev/null \
    && "${PW[@]}" -s="$1" run-code "$BLUR_INIT_JS" >/dev/null || die "cannot open browser session $1"
}
vast_shot() { # $1 session · $2 url · $3 out.png · returns 2 when Vast is signed out
  "${PW[@]}" -s="$1" goto "$2" >/dev/null || return 1
  sleep 4
  if "${PW[@]}" -s="$1" run-code "$AUTH_JS" | grep -q "^### Error"; then
    echo "capture.sh: Vast is signed out or its cookie banner is open: run capture.sh login, sign in, reject the" \
         "cookies, capture.sh login-save, then restart this" >&2
    return 2
  fi
  "${PW[@]}" -s="$1" run-code "$BLUR_JS" >/dev/null || return 1
  "${PW[@]}" -s="$1" screenshot --filename="$3" >/dev/null && [ -s "$3" ]
}
to_jpg() { # $1 in.png · $2 out.jpg · 1280 px, JPEG quality 70 (lower only if > 150 KB) · written atomically
  python -X utf8 - "$1" "$2" <<'PY'
import io, os, sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGB")
if im.width != 1280:
    im = im.resize((1280, round(im.height * 1280 / im.width / 2) * 2), Image.LANCZOS)
for q in (70, 60, 50, 40):
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=q)
    if buf.tell() <= 153600:
        break
with open(sys.argv[2] + ".part", "wb") as f:
    f.write(buf.getvalue())
os.replace(sys.argv[2] + ".part", sys.argv[2])
PY
}
ssh_do() { ssh -p "$SSH_PORT" -o ConnectTimeout=10 -o BatchMode=yes "$SSH_TARGET" "$@"; }
copy_up() { # $1 local file · $2 remote path · returns the scp status
  [ -n "${SSH_TARGET:-}" ] || return 0
  scp -q -P "$SSH_PORT" -o ConnectTimeout=10 -o BatchMode=yes "$1" "$SSH_TARGET:$2" && return 0
  echo "scp failed: $1 -> $2 (retried on the next pass)" >&2; return 1
}
upload_pending() { # $1 dir · $2 prefix · send every frame not listed in $1/.sent
  local f
  for f in "$1/$2"_*.jpg; do
    [ -e "$f" ] || continue
    grep -qxF "${f##*/}" "$1/.sent" 2>/dev/null && continue
    copy_up "$f" "$REMOTE_TL/frames/" && echo "${f##*/}" >> "$1/.sent"
  done
}
phase_now() { # live phase from the dashboard (JSON "phase": "x" or HTML "phase <b>x</b>"); empty if unreachable
  curl -s -m 5 "$PHASE_URL" | grep -oE 'phase"?:? *(<b[^>]*>)?"?[a-z]+' | head -1 | grep -oE '[a-z]+$'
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
  if [ -n "${SSH_TARGET:-}" ]; then  # scp does not create folders: without this every frame would fail
    ssh_do "mkdir -p $REMOTE_TL/frames \$(dirname $VAST_REMOTE)" || die "cannot create the remote folders on $SSH_TARGET"
  fi
  tmp="$(mktemp -d)"; VPID=; UPID=
  trap 'kill $VPID $UPID 2>/dev/null; "${PW[@]}" -s=vastrun close >/dev/null 2>&1; "${PW[@]}" -s=dashrun close >/dev/null 2>&1; rm -rf "$PW_HOME" "$tmp"' EXIT
  vast_open vastrun
  vast_shot vastrun "$INST_URL" "$tmp/vast.png" || die "panel 1 cannot show Vast Instances (signed out?): no frame taken"
  "${PW[@]}" -s=dashrun open >/dev/null && "${PW[@]}" -s=dashrun resize 1280 720 >/dev/null || die "cannot open dashboard session"
  while :; do  # panel 1: its own pace, never in the frame's path
    t=$(date +%s)
    if vast_shot vastrun "$INST_URL" "$tmp/vast.png" && to_jpg "$tmp/vast.png" "$tmp/vast.jpg"; then
      copy_up "$tmp/vast.jpg" "$VAST_REMOTE"
    else echo "vast capture failed (dashboard keeps the previous vast.jpg)" >&2; fi
    s=$(( IV - ($(date +%s) - t) )); [ $s -le 0 ] || sleep $s
  done & VPID=$!
  while :; do upload_pending "$D" "$P"; sleep 3; done & UPID=$!
  n=$(ls "$D"/${P}_*.jpg 2>/dev/null | wc -l); took=0
  while [ "$n" -lt "$MAX" ]; do
    t0=$(date +%s); ph="$(phase_now)"
    if [ -n "$ph" ] && [ "$ph" != "$P" ]; then
      [ $took -gt 0 ] && { echo "phase is now $ph: $P capture done"; break; }
      echo "$(date -u +%H:%M:%S) waiting for phase $P (now $ph)"; sleep 5; continue
    fi
    [ -n "$ph" ] || echo "phase unknown ($PHASE_URL unreachable): capturing anyway" >&2
    out="$(printf '%s/%s_%04d.jpg' "$D" "$P" $((n+1)))"
    if "${PW[@]}" -s=dashrun goto "$DASH_URL" >/dev/null && sleep 1.5 \
       && "${PW[@]}" -s=dashrun screenshot --filename="$tmp/dash.png" >/dev/null && to_jpg "$tmp/dash.png" "$tmp/frame.jpg"; then
      ph="$(phase_now)"  # checked again after the shot: the frame must fall inside the phase (K15)
      if [ -n "$ph" ] && [ "$ph" != "$P" ]; then echo "phase became $ph during the shot: frame dropped, $P capture done"; break; fi
      mv "$tmp/frame.jpg" "$out"
      n=$((n+1)); took=$((took+1)); echo "$(date -u +%H:%M:%S) frame $out $(stat -c %s "$out") B"
    else echo "dashboard capture failed" >&2; fi
    s=$(( IV - ($(date +%s) - t0) )); [ $s -le 0 ] || sleep $s
  done
  kill $VPID $UPID 2>/dev/null; wait $VPID $UPID 2>/dev/null; VPID=; UPID=
  upload_pending "$D" "$P"
  left=0; for f in "$D/$P"_*.jpg; do [ -e "$f" ] && ! grep -qxF "${f##*/}" "$D/.sent" 2>/dev/null && left=$((left+1)); done
  echo "$took frames this run · not uploaded: $left" ;;
video)
  P="${2:-train}"; D="${3:-frames}"
  if [ -n "${SSH_TARGET:-}" ]; then
    exec ssh -p "$SSH_PORT" -o BatchMode=yes "$SSH_TARGET" "cd $REMOTE_TL && ffmpeg -y -loglevel error -framerate 1 -i frames/${P}_%04d.jpg -vf scale=1280:-2 -c:v libx264 -crf 28 -preset slow -pix_fmt yuv420p $P.mp4 && ls -l $P.mp4 && ls frames/${P}_*.jpg | wc -l"
  fi
  exec ffmpeg -y -framerate 1 -i "$D/${P}_%04d.jpg" -vf scale=1280:-2 -c:v libx264 -crf 28 -preset slow -pix_fmt yuv420p "$D/../$P.mp4" ;;
backcheck)
  OUT="${2:-vast_backcheck.mp4}"; need_state; state_outside_git
  tmp="$(mktemp -d)"; vast_open vastback
  "${PW[@]}" -s=vastback goto "$BILL_URL" >/dev/null; sleep 4
  if "${PW[@]}" -s=vastback run-code "$AUTH_JS" | grep -q "^### Error"; then
    "${PW[@]}" -s=vastback close >/dev/null
    die "Vast is signed out or its cookie banner is open: nothing recorded (login, reject cookies, login-save, rerun)"
  fi
  "${PW[@]}" -s=vastback run-code "$ROWS_JS" | grep -q "^### Error" \
    && echo "Transaction History not found: the video may miss the instance row" >&2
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
*) sed -n '2,22p' "$0"; exit 2 ;;
esac
