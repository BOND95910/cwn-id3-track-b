# B11 progress (loadgen.py)
- 2026-12-15 ~13:30 UTC+7: ai/loadgen/loadgen.py written and tested against mock-ai x2 + nginx:1.27 (Docker): N=1..512, ORDER[(u+j)%L], request_id in nginx log, summary == independent recompute, stream_broken / timeout / ct<2 / 401 paths, run numbering. Test scratch removed.
