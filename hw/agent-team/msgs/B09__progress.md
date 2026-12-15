# B09 progress
- 13:4x อ่าน spec/DESIGN/ref เสร็จ · เริ่มเขียน ai/train/rr_common.py · prepare_data.py · train_lora.py · eval_val.py
- 13:35 เขียน rr_common.py · prepare_data.py · train_lora.py · eval_val.py เสร็จ · dry-run CPU ผ่าน (1 rank และ torchrun 2 rank gloo) · ทดสอบหยุดตาม time budget ผ่าน · prepare_data ทดสอบกับ CORD validation จริงผ่าน
- กำลังทดสอบ train_lora กับ Qwen3-VL-2B จริงบน CPU (1 step) เพื่อตรวจ chat template / LoRA targets
- 13:41 เสร็จ: ทดสอบกับ Qwen3-VL-2B จริงบน CPU 1 step ผ่าน (template/LoRA 17.4M/generate+logprobs) · torchrun 2 rank dry-run ผ่าน
