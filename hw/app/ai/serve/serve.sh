#!/usr/bin/env bash
# ReceiptRush · GPU Serving on the rented node (1 node x 2 GPU) · DESIGN.md 2.5-2.6
#
#   serve.sh up <baseline|c1|c2|c3>   (re)start vLLM for that layout + start/reload NGINX :8080
#        baseline : 2 replicas, base model only (no adapter)          · nginx.conf
#        c1       : 1 replica GPU 0 · LoRA · --max-num-seqs 1          · nginx_c1.conf
#        c2       : 1 replica GPU 0 · LoRA · --max-num-seqs $MAX_NUM_SEQS (>=2, default 256) · nginx_c2.conf
#        c3       : 2 replicas (8001 GPU 0 · 8002 GPU 1) · LoRA        · nginx.conf
#   serve.sh stop                     stop NGINX and every vLLM replica, wait until the GPUs are free
#   serve.sh status                   mode, replicas, /v1/models, NGINX (with key 200 / without 401), GPUs
#   serve.sh kill-port <8001|8002> [--at EPOCH]
#                                     sudden failure (failover test): SIGKILL that replica and its
#                                     EngineCore; NGINX keeps running. Prints the kill time (UTC).
#   serve.sh key-path                 print the path of the API key file (never the key itself)
#
# vLLM: `vllm serve Qwen/Qwen3-VL-2B-Instruct` on 127.0.0.1 only · port 8001 = CUDA_VISIBLE_DEVICES=0 ·
# port 8002 = CUDA_VISIBLE_DEVICES=1 · `--enable-lora --lora-modules receiptrush-vlm=$ADAPTER_DIR` ·
# logprobs on (`--max-logprobs`). Requests with model `receiptrush-vlm` use the adapter; model
# `Qwen/Qwen3-VL-2B-Instruct` is the Baseline (no adapter) in every mode.
# Before any layout starts, the script checks (nvidia-smi + ps) that no `VLLM::EngineCore` is left.
#
# Environment (all optional):
#   HW_DIR=~/hw                RESULTS_DIR=$HW_DIR/results (logs -> $RESULTS_DIR/serving/)
#   SECRET_DIR=~/.receiptrush  API key file, NGINX include map, pid files, vLLM logs (outside the repo)
#   AI_API_KEY                 use this key (else reuse $SECRET_DIR/api_key, else generate one)
#   ADAPTER_DIR=$HW_DIR/results/train/adapter   LoRA adapter dir (adapter_config.json)
#   VLLM_BIN                   default $HW_DIR/venv/bin/vllm if present, else `vllm` in PATH
#   NGINX_BIN=nginx            MODEL=Qwen/Qwen3-VL-2B-Instruct   LORA_NAME=receiptrush-vlm
#   MAX_NUM_SEQS=256 (c2/c3/baseline)   GPU_MEM_UTIL=0.90   MAX_MODEL_LEN=8192   MAX_LOGPROBS=20
#   MAX_LORA_RANK              default: adapter r from adapter_config.json (rounded up to a vLLM size)
#   MAX_PIXELS=1048576 MIN_PIXELS=65536   vLLM processor limits (B02 decision, ai/train/DECISION.md; same as training)
#   MM_PROCESSOR_KWARGS        raw JSON for --mm-processor-kwargs (overrides MAX_PIXELS/MIN_PIXELS)
#   SEED=1507384246            VLLM_EXTRA_ARGS="..."       READY_TIMEOUT=1200 (s)
#   GPU_IDLE_MIB=1500          a GPU counts as free when memory.used <= this
#   DRY_RUN=1                  print what would run, start nothing (works without GPU / nginx)
set -u -o pipefail

HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
HW_DIR=${HW_DIR:-$HOME/hw}
RESULTS_DIR=${RESULTS_DIR:-$HW_DIR/results}
SERVING_DIR=$RESULTS_DIR/serving
SECRET_DIR=${SECRET_DIR:-$HOME/.receiptrush}
RUN_DIR=$SECRET_DIR/serve
KEYFILE=$SECRET_DIR/api_key
KEYMAP=$SECRET_DIR/nginx_apikey.map
AUTH_HDR=$SECRET_DIR/auth_header
NGINX_ACTIVE=$SECRET_DIR/nginx.active.conf
NGINX_PID=$SECRET_DIR/nginx.pid
MODEL=${MODEL:-Qwen/Qwen3-VL-2B-Instruct}
LORA_NAME=${LORA_NAME:-receiptrush-vlm}
ADAPTER_DIR=${ADAPTER_DIR:-$HW_DIR/results/train/adapter}
if [ -z "${VLLM_BIN:-}" ]; then
  if [ -x "$HW_DIR/venv/bin/vllm" ]; then VLLM_BIN=$HW_DIR/venv/bin/vllm; else VLLM_BIN=vllm; fi
fi
NGINX_BIN=${NGINX_BIN:-nginx}
MAX_NUM_SEQS=${MAX_NUM_SEQS:-256}
GPU_MEM_UTIL=${GPU_MEM_UTIL:-0.90}
MAX_MODEL_LEN=${MAX_MODEL_LEN:-8192}
MAX_PIXELS=${MAX_PIXELS:-1048576}   # B02: image_size 1024 / max_pixels 1048576 (min 65536)
MIN_PIXELS=${MIN_PIXELS:-65536}
MAX_LOGPROBS=${MAX_LOGPROBS:-20}
SEED=${SEED:-1507384246}
READY_TIMEOUT=${READY_TIMEOUT:-1200}
GPU_IDLE_MIB=${GPU_IDLE_MIB:-1500}
DRY_RUN=${DRY_RUN:-0}
PORTS=(8001 8002)

log()  { echo "[serve $(date -u +%H:%M:%S)] $*"; }
die()  { echo "[serve] ERROR: $*" >&2; exit 1; }
gpu_of() { [ "$1" = 8001 ] && echo 0 || echo 1; }
have() { command -v "$1" >/dev/null 2>&1; }
now_utc() { date -u +%Y-%m-%dT%H:%M:%S.%3NZ; }

# ---------------------------------------------------------------- API key (never printed)
ensure_key() {
  mkdir -p "$SECRET_DIR" "$RUN_DIR"; chmod 700 "$SECRET_DIR"
  if [ -n "${AI_API_KEY:-}" ]; then
    ( umask 077; printf '%s\n' "$AI_API_KEY" > "$KEYFILE" )
  elif [ ! -s "$KEYFILE" ]; then
    have openssl || die "openssl not found (needed to generate the API key)"
    ( umask 077; echo "rr-$(openssl rand -hex 24)" > "$KEYFILE" )
    log "API key generated -> $KEYFILE (copy it into AI_API_KEY of the web .env)"
  fi
  local k; k=$(head -n1 "$KEYFILE" | tr -d '\r\n')
  [ -n "$k" ] || die "empty API key in $KEYFILE"
  case "$k" in *'"'*|*' '*|*'\'*) die "API key must not contain quotes, spaces or backslashes";; esac
  ( umask 077
    printf '"Bearer %s" 1;\n' "$k" > "$KEYMAP"
    printf 'Authorization: Bearer %s\n' "$k" > "$AUTH_HDR" )
}

# ---------------------------------------------------------------- process helpers
descendants() { local c; for c in $(pgrep -P "$1" 2>/dev/null); do echo "$c"; descendants "$c"; done; }
pid_of_port() { local f=$RUN_DIR/vllm_$1.pid; [ -f "$f" ] && cat "$f"; }
alive() { [ -n "${1:-}" ] && kill -0 "$1" 2>/dev/null; }
port_busy() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
http_code() { curl -s -o /dev/null -m "${3:-4}" -w '%{http_code}' ${2:+-H @"$2"} "$1" 2>/dev/null || true; }

# EngineCore processes still on the GPUs: nvidia-smi process list (if visible in this container) + ps
enginecore_pids() {
  {
    if have nvidia-smi; then
      nvidia-smi 2>/dev/null | grep -E 'VLLM::EngineCore' | grep -oE '[[:space:]][0-9]+[[:space:]]+C[[:space:]]' | awk '{print $1}'
      local p
      for p in $(nvidia-smi --query-compute-apps=pid --format=csv,noheader 2>/dev/null | tr -d ' '); do
        [ -r "/proc/$p/cmdline" ] && tr '\0' ' ' < "/proc/$p/cmdline" | grep -qE 'VLLM::EngineCore|vllm' && echo "$p"
      done
    fi
    pgrep -f 'VLLM::EngineCore' 2>/dev/null
  } | grep -E '^[0-9]+$' | sort -u
}
gpu_mem_used() { nvidia-smi --query-gpu=index,memory.used --format=csv,noheader,nounits 2>/dev/null | tr -d ' '; }
nvsmi_enginecore_lines() { { have nvidia-smi && nvidia-smi 2>/dev/null; } | grep -c 'VLLM::EngineCore'; }

# kill one replica hard: API server, its whole process group and every descendant (EngineCore)
kill_replica() { # port signal
  local port=$1 sig=$2 pid pids
  pid=$(pid_of_port "$port")
  pids=""
  if alive "$pid"; then pids="$pid $(descendants "$pid")"; fi
  pids="$pids $(pgrep -f "vllm serve .*--port $port( |$)" 2>/dev/null | tr '\n' ' ')"
  local p; for p in $(pgrep -f "vllm serve .*--port $port( |$)" 2>/dev/null); do pids="$pids $(descendants "$p")"; done
  [ -n "$pid" ] && kill "-$sig" -- "-$pid" 2>/dev/null
  for p in $pids; do kill "-$sig" "$p" 2>/dev/null; done
  echo "$pids" | wc -w
}

stop_vllm() {
  local port n
  for port in "${PORTS[@]}"; do kill_replica "$port" TERM >/dev/null; done
  for _ in $(seq 1 30); do
    n=0; for port in "${PORTS[@]}"; do alive "$(pid_of_port "$port")" && n=$((n+1)); done
    [ "$n" = 0 ] && [ -z "$(pgrep -f 'vllm serve' 2>/dev/null)" ] && break; sleep 1
  done
  for port in "${PORTS[@]}"; do kill_replica "$port" KILL >/dev/null; rm -f "$RUN_DIR/vllm_$port.pid"; done
  pkill -KILL -f 'vllm serve' 2>/dev/null
}

# Gate before any new layout: no VLLM::EngineCore left and both GPUs (nearly) empty.
wait_gpu_clean() {
  if ! have nvidia-smi; then log "WARN: nvidia-smi not found, GPU check skipped"; return 0; fi
  local t ec mem busy
  for t in $(seq 1 90); do
    ec=$(enginecore_pids | tr '\n' ' ')
    mem=$(gpu_mem_used)
    busy=$(echo "$mem" | awk -F, -v lim="$GPU_IDLE_MIB" '$2>lim{printf "gpu%s=%sMiB ",$1,$2}')
    if [ -z "$ec" ] && [ "$(nvsmi_enginecore_lines)" = 0 ] && [ -z "$busy" ]; then
      log "GPU clean: no VLLM::EngineCore · memory.used $(echo "$mem" | tr '\n' ' ')"; return 0
    fi
    if [ "$t" = 30 ] || [ "$t" = 60 ]; then
      log "still busy after ${t}s (EngineCore pids: ${ec:-none} · ${busy:-mem ok}) -> SIGKILL leftovers"
      for p in $ec; do kill -KILL "$p" 2>/dev/null; done
      pkill -KILL -f 'VLLM::EngineCore|vllm serve' 2>/dev/null
    fi
    sleep 1
  done
  nvidia-smi >&2
  die "GPUs not clean after 90 s (EngineCore: ${ec:-none} · ${busy:-}) — refusing to start the next layout"
}

# ---------------------------------------------------------------- vLLM
lora_rank() {
  local r=${MAX_LORA_RANK:-}
  if [ -z "$r" ]; then
    r=$(python3 -c 'import json,sys; print(int(json.load(open(sys.argv[1])).get("r", 16)))' \
          "$ADAPTER_DIR/adapter_config.json" 2>/dev/null || echo 16)
  fi
  local s; for s in 8 16 32 64 128 256 320 512; do [ "$r" -le "$s" ] && { echo "$s"; return; }; done
  echo "$r"
}

mm_kwargs() {
  if [ -n "${MM_PROCESSOR_KWARGS:-}" ]; then echo "$MM_PROCESSOR_KWARGS"; return; fi
  local parts=()
  [ -n "${MAX_PIXELS:-}" ] && parts+=("\"max_pixels\": $MAX_PIXELS")
  [ -n "${MIN_PIXELS:-}" ] && parts+=("\"min_pixels\": $MIN_PIXELS")
  [ ${#parts[@]} -gt 0 ] && { local IFS=,; echo "{${parts[*]}}"; }
}

start_replica() { # port max_num_seqs use_lora(0|1)
  local port=$1 seqs=$2 lora=$3 gpu; gpu=$(gpu_of "$port")
  local args=(serve "$MODEL" --host 127.0.0.1 --port "$port"
              --max-model-len "$MAX_MODEL_LEN" --max-num-seqs "$seqs"
              --gpu-memory-utilization "$GPU_MEM_UTIL"
              --limit-mm-per-prompt '{"image": 1}'
              --max-logprobs "$MAX_LOGPROBS" --seed "$SEED")
  if [ "$lora" = 1 ]; then
    args+=(--enable-lora --max-loras 1 --max-lora-rank "$(lora_rank)" --lora-modules "$LORA_NAME=$ADAPTER_DIR")
  fi
  local mk; mk=$(mm_kwargs); [ -n "$mk" ] && args+=(--mm-processor-kwargs "$mk")
  if [ -n "${VLLM_EXTRA_ARGS:-}" ]; then local extra; read -r -a extra <<< "$VLLM_EXTRA_ARGS"; args+=("${extra[@]}"); fi
  echo "CUDA_VISIBLE_DEVICES=$gpu $VLLM_BIN ${args[*]}" > "$RUN_DIR/vllm_$port.cmd"
  log "start port=$port gpu=$gpu max-num-seqs=$seqs lora=$lora"
  log "  CUDA_VISIBLE_DEVICES=$gpu $VLLM_BIN ${args[*]}"
  [ "$DRY_RUN" = 1 ] && return 0
  port_busy "$port" && die "port $port already in use by a process this script did not start (see: ss -ltnp | grep $port)"
  date +%s.%N > "$RUN_DIR/vllm_$port.start"
  # key travels in the environment (VLLM_API_KEY), not on the command line
  CUDA_VISIBLE_DEVICES=$gpu VLLM_API_KEY=$(head -n1 "$KEYFILE") \
    setsid nohup "$VLLM_BIN" "${args[@]}" >> "$RUN_DIR/vllm_$port.log" 2>&1 < /dev/null &
  echo $! > "$RUN_DIR/vllm_$port.pid"
}

wait_ready() { # mode ports...
  local mode=$1; shift
  local want=("$MODEL"); [ "$mode" != baseline ] && want+=("$LORA_NAME")
  local t0; t0=$(date +%s)
  while :; do
    local ok=0 port line=""
    for port in "$@"; do
      local pid; pid=$(pid_of_port "$port")
      if ! alive "$pid"; then
        tail -n 30 "$RUN_DIR/vllm_$port.log" >&2; die "vLLM on port $port died during start-up (log: $RUN_DIR/vllm_$port.log)"
      fi
      local h body models_ok=1 m
      h=$(http_code "http://127.0.0.1:$port/health" "" 3)
      if [ "$h" = 200 ]; then
        body=$(curl -s -m 4 -H @"$AUTH_HDR" "http://127.0.0.1:$port/v1/models" 2>/dev/null || true)
        for m in "${want[@]}"; do echo "$body" | grep -qF "\"$m\"" || models_ok=0; done
        if [ "$models_ok" = 1 ]; then
          ok=$((ok+1))
          [ -f "$RUN_DIR/vllm_$port.ready" ] || python3 -c "import time,sys;print(round(time.time()-float(open(sys.argv[1]).read()),1))" \
              "$RUN_DIR/vllm_$port.start" > "$RUN_DIR/vllm_$port.ready" 2>/dev/null
        fi
      fi
      line="$line $port:health=$h"
    done
    local el=$(( $(date +%s) - t0 ))
    log "  t=${el}s ready $ok/$# ($line )"
    [ "$ok" = "$#" ] && return 0
    [ "$el" -gt "$READY_TIMEOUT" ] && die "replicas not ready after ${READY_TIMEOUT}s"
    sleep 5
  done
}

# ---------------------------------------------------------------- NGINX
render_conf() { # src -> stdout (paths follow HW_DIR / RESULTS_DIR / SECRET_DIR)
  sed -e "s#/root/hw/results/serving/#$SERVING_DIR/#g" \
      -e "s#/root/.receiptrush/#$SECRET_DIR/#g" "$1"
}
nginx_master() { [ -s "$NGINX_PID" ] && alive "$(cat "$NGINX_PID")" && cat "$NGINX_PID"; }

nginx_apply() { # conf file name in ai/serve/
  local src=$HERE/$1
  [ -f "$src" ] || die "missing $src"
  mkdir -p "$SERVING_DIR"
  # the committed configs (no key inside) also go to results/serving/
  cp -f "$HERE/nginx.conf" "$HERE/nginx_c1.conf" "$HERE/nginx_c2.conf" "$SERVING_DIR/" 2>/dev/null
  render_conf "$src" > "$NGINX_ACTIVE.new"
  if [ "$DRY_RUN" = 1 ]; then log "would apply NGINX $1 -> $NGINX_ACTIVE"; mv -f "$NGINX_ACTIVE.new" "$NGINX_ACTIVE"; return 0; fi
  have "$NGINX_BIN" || die "nginx not found (apt-get install -y nginx)"
  "$NGINX_BIN" -t -q -c "$NGINX_ACTIVE.new" || die "nginx -t failed for $1"
  mv -f "$NGINX_ACTIVE.new" "$NGINX_ACTIVE"
  local m; m=$(nginx_master)
  if [ -n "$m" ]; then
    kill -HUP "$m"; sleep 2
    log "NGINX reloaded with $1 (master $m · access log continues in $SERVING_DIR/nginx_access.log)"
  else
    port_busy 8080 && die "port 8080 is used by another process (stop the distro nginx: systemctl stop nginx)"
    "$NGINX_BIN" -c "$NGINX_ACTIVE" || die "nginx failed to start"
    sleep 1; log "NGINX started with $1 (master $(nginx_master))"
  fi
  echo "$1" > "$RUN_DIR/nginx_conf_name"
}

nginx_stop() {
  local m; m=$(nginx_master)
  [ -n "$m" ] || return 0
  kill -QUIT "$m" 2>/dev/null
  for _ in $(seq 1 20); do alive "$m" || break; sleep 0.5; done
  alive "$m" && kill -KILL "$m" 2>/dev/null
  rm -f "$RUN_DIR/nginx_conf_name"
  log "NGINX stopped"
}

lbcheck() {
  echo "LB with_key=$(http_code http://127.0.0.1:8080/v1/models "$AUTH_HDR" 5) no_key=$(http_code http://127.0.0.1:8080/v1/models "" 5)"
}

# ---------------------------------------------------------------- commands
cmd_up() {
  have curl || die "curl not found (apt-get install -y curl): readiness checks need it"
  local mode=${1:-}
  local ports=() seqs lora conf
  case "$mode" in
    baseline) ports=(8001 8002); seqs=$MAX_NUM_SEQS; lora=0; conf=nginx.conf ;;
    c1)       ports=(8001);      seqs=1;             lora=1; conf=nginx_c1.conf ;;
    c2)       ports=(8001);      seqs=$MAX_NUM_SEQS; lora=1; conf=nginx_c2.conf ;;
    c3)       ports=(8001 8002); seqs=$MAX_NUM_SEQS; lora=1; conf=nginx.conf ;;
    *) die "usage: serve.sh up <baseline|c1|c2|c3>" ;;
  esac
  [[ "$seqs" =~ ^[1-9][0-9]*$ ]] || die "MAX_NUM_SEQS must be a positive integer"
  [ "$mode" = c2 ] && [ "$seqs" -lt 2 ] && die "c2 needs MAX_NUM_SEQS >= 2 (Continuous Batching)"
  if [ "$lora" = 1 ] && [ ! -f "$ADAPTER_DIR/adapter_config.json" ] && [ "$DRY_RUN" != 1 ]; then
    die "adapter not found: $ADAPTER_DIR/adapter_config.json (set ADAPTER_DIR)"
  fi
  local T0; T0=$(date +%s)
  log "== up $mode : ports ${ports[*]} · max-num-seqs $seqs · lora $lora · $conf"
  ensure_key
  if [ "$DRY_RUN" != 1 ]; then
    have "$VLLM_BIN" || [ -x "$VLLM_BIN" ] || die "vllm not found ($VLLM_BIN)"
    stop_vllm
    wait_gpu_clean                          # no VLLM::EngineCore left before the next layout
    rm -f "$RUN_DIR"/vllm_*.ready "$RUN_DIR"/vllm_*.start "$RUN_DIR"/killed_*.t
  fi
  local p; for p in "${ports[@]}"; do start_replica "$p" "$seqs" "$lora"; done
  echo "$mode" > "$RUN_DIR/mode"
  if [ "$DRY_RUN" = 1 ]; then nginx_apply "$conf"; log "DRY_RUN: nothing started"; return 0; fi
  wait_ready "$mode" "${ports[@]}"
  nginx_apply "$conf"
  local lb; lb=$(lbcheck); log "$lb"
  echo "$lb" | grep -q "with_key=200 no_key=401" || die "NGINX check failed ($lb)"
  {
    echo "$(now_utc) up $mode ports=${ports[*]} max_num_seqs=$seqs gpu_memory_utilization=$GPU_MEM_UTIL" \
         "max_model_len=$MAX_MODEL_LEN lora=$lora max_lora_rank=$([ "$lora" = 1 ] && lora_rank || echo -)" \
         "mm_processor_kwargs=$(mm_kwargs || true) nginx=$conf max_fails=1 fail_timeout=30s" \
         "startup_s=$(for p in "${ports[@]}"; do printf '%s:%s ' "$p" "$(cat "$RUN_DIR/vllm_$p.ready" 2>/dev/null)"; done)total=$(( $(date +%s) - T0 ))"
  } >> "$RUN_DIR/history.log"
  log "== DONE $mode in $(( $(date +%s) - T0 ))s · http://127.0.0.1:8080/v1/chat/completions" \
      "(model $LORA_NAME = trained · $MODEL = Baseline)"
}

cmd_stop() {
  nginx_stop
  stop_vllm
  wait_gpu_clean
  rm -f "$RUN_DIR/mode"
  log "stopped"
}

cmd_status() {
  echo "mode: $(cat "$RUN_DIR/mode" 2>/dev/null || echo '(down)')"
  local port pid st
  for port in "${PORTS[@]}"; do
    pid=$(pid_of_port "$port")
    [ -n "$pid" ] || { echo "replica $port: not started"; continue; }
    alive "$pid" && st="running pid=$pid" || st="DEAD (pid $pid)"
    local models=""
    [ -s "$AUTH_HDR" ] && models=$(curl -s -m 3 -H @"$AUTH_HDR" "http://127.0.0.1:$port/v1/models" 2>/dev/null \
        | python3 -c 'import json,sys; print(",".join(m["id"] for m in json.load(sys.stdin)["data"]))' 2>/dev/null)
    echo "replica $port (GPU $(gpu_of "$port")): $st · /health $(http_code "http://127.0.0.1:$port/health" "" 3)" \
         "· models [${models}] · start-up $(cat "$RUN_DIR/vllm_$port.ready" 2>/dev/null || echo '?')s"
    [ -f "$RUN_DIR/vllm_$port.cmd" ] && echo "    $(cat "$RUN_DIR/vllm_$port.cmd")"
  done
  local m; m=$(nginx_master)
  if [ -n "$m" ]; then
    echo "nginx: running master=$m conf=$(cat "$RUN_DIR/nginx_conf_name" 2>/dev/null) · $( [ -s "$AUTH_HDR" ] && lbcheck)"
  else echo "nginx: not running"; fi
  echo "logs: $SERVING_DIR/nginx_access.log ($( [ -f "$SERVING_DIR/nginx_access.log" ] && wc -l < "$SERVING_DIR/nginx_access.log" || echo 0) lines) · $SERVING_DIR/nginx_error.log"
  if have nvidia-smi; then
    echo "VLLM::EngineCore pids: $(enginecore_pids | tr '\n' ' ')"
    nvidia-smi --query-gpu=index,name,memory.used,memory.total,utilization.gpu --format=csv,noheader | sed 's/^/gpu /'
  else echo "nvidia-smi: not available"; fi
  ls "$RUN_DIR"/killed_*.t >/dev/null 2>&1 && for f in "$RUN_DIR"/killed_*.t; do echo "killed: $(basename "$f" .t) at $(cat "$f")"; done
  return 0
}

cmd_kill_port() {
  local port=${1:-} at=""; shift || true
  while [ $# -gt 0 ]; do case "$1" in --at) at=${2:-}; shift 2;; *) die "unknown option $1";; esac; done
  [ "$port" = 8001 ] || [ "$port" = 8002 ] || die "usage: serve.sh kill-port <8001|8002> [--at EPOCH]"
  if [ -n "$at" ]; then
    [[ "$at" =~ ^[0-9]+(\.[0-9]+)?$ ]] || die "--at must be epoch seconds"
    python3 -c "import time,sys; time.sleep(max(0.0, float(sys.argv[1]) - time.time()))" "$at"
  fi
  local t_a t_b n
  t_a=$(now_utc)
  n=$(kill_replica "$port" KILL)
  t_b=$(now_utc)
  echo "$t_a $t_b" > "$RUN_DIR/killed_$port.t"
  echo "KILLED port=$port gpu=$(gpu_of "$port") processes=$n stop_utc=$t_a done_utc=$t_b (NGINX left running)"
  # GPU memory of that group should drop within seconds (heartbeat check: <= 15 s)
  if have nvidia-smi; then
    local g; g=$(gpu_of "$port")
    for _ in $(seq 1 15); do
      local used; used=$(gpu_mem_used | awk -F, -v g="$g" '$1==g{print $2}')
      [ -n "$used" ] && [ "$used" -le "$GPU_IDLE_MIB" ] && { echo "gpu $g memory released (${used} MiB) at $(now_utc)"; break; }
      sleep 1
    done
  fi
}

case "${1:-}" in
  up)        shift; cmd_up "$@" ;;
  stop)      mkdir -p "$RUN_DIR"; cmd_stop ;;
  status)    mkdir -p "$RUN_DIR"; cmd_status ;;
  kill-port) shift; mkdir -p "$RUN_DIR"; cmd_kill_port "$@" ;;
  key-path)  echo "$KEYFILE" ;;
  *) sed -n '2,16p' "$0"; exit 2 ;;
esac
