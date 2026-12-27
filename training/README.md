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

## Expanded experiment
The v2 corpus contains 1,514 unique synthetic prompts, including three-action sequences and short Arabic/English replies. It is still template-generated and is not a general conversation dataset.
The default is now 8 epochs; this is an experimental setting, not a recommendation to increase epochs indefinitely.
Run:

```sh
python training/train_motion.py --check-data
python training/train_motion.py --epochs 8
python training/evaluate_motion.py --model training/output/nmai-nano
```

Desktop release gate: run training and held-out evaluation, test the packaged app with the trained weights actually integrated, then build and verify the Windows installer. Training output alone is not included in the existing app. Do not publish a release claiming local trained AI until inference and model assets are connected.
