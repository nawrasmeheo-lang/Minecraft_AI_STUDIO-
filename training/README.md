# NMAI Nano training

Experimental supervised fine-tuning of SmolLM2-135M-Instruct for five motion actions.
The seed corpus is synthetic, not captured motion. Validation holds out exact prompts, not unseen action compositions.
No quality or Arabic generalization claim follows from training loss.

```sh
python -m pip install -r training/requirements.txt
python training/train_motion.py --check-data
python training/train_motion.py --epochs 3
```

Run from repository root. The first training run downloads the base model and tokenizer. Output is ignored by version control. Do not use real API keys or upload private data.
Evaluate exact JSON validity and held-out action order before integrating weights into the studio.
