"""Fine-tune SmolLM2 for constrained Minecraft motion plans."""
import argparse, hashlib, json, random
from pathlib import Path

ACTIONS = {"walk", "run", "jump", "wave", "idle"}
def load(path):
    rows = [json.loads(x) for x in Path(path).read_text(encoding="utf-8").splitlines() if x.strip()]
    seen = set()
    for row in rows:
        text = row["text"].strip()
        if not text or text in seen: raise ValueError("duplicate or empty prompt: " + text)
        seen.add(text)
        if not isinstance(row["steps"], list) or any(s["action"] not in ACTIONS or s["seconds"] != 2 for s in row["steps"]) or ("reply" in row and (not isinstance(row["reply"], str) or not row["reply"].strip() or len(row["reply"]) > 240)):
            raise ValueError("invalid target: " + text)
    return rows

def split(rows):
    groups = {}
    for r in rows:
        signature = tuple(s["action"] for s in r["steps"])
        groups.setdefault(signature, []).append(r)
    train, valid = [], []
    for group in groups.values():
        group.sort(key=lambda r: hashlib.sha256(r["text"].encode()).hexdigest())
        n = max(1, len(group)//10) if len(group)>1 else 0
        valid.extend(group[:n])
        train.extend(group[n:])
    if not train or not valid: raise ValueError("empty split")
    return train, valid

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--data", default="training/motion_conversation_v2.jsonl")
    p.add_argument("--model", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    p.add_argument("--output", default="training/output/nmai-nano")
    p.add_argument("--epochs", type=int, default=8)
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--check-data", action="store_true")
    args = p.parse_args()
    random.seed(args.seed)
    train, valid = split(load(args.data))
    print(f"train={len(train)} validation={len(valid)}")
    if args.check_data: return
    import torch
    from datasets import Dataset
    from transformers import AutoTokenizer, AutoModelForCausalLM, TrainingArguments, Trainer, DataCollatorForSeq2Seq, set_seed
    set_seed(args.seed)
    tokenizer = AutoTokenizer.from_pretrained(args.model)
    model = AutoModelForCausalLM.from_pretrained(args.model)
    system = 'Return only JSON with steps (actions: walk, run, jump, wave, idle; seconds: 2) and an optional short reply. Preserve action order. Use empty steps for conversation.'
    def encode(row):
        messages = [{"role":"system","content":system},{"role":"user","content":row["text"]}]
        prefix_text = tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
        target_obj = {"steps":row["steps"]}
        if "reply" in row: target_obj["reply"] = row["reply"]
        answer = json.dumps(target_obj, ensure_ascii=False, separators=(",",":"))
        prefix = tokenizer(prefix_text, add_special_tokens=False)["input_ids"]
        target = tokenizer(answer, add_special_tokens=False)["input_ids"] + [tokenizer.eos_token_id]
        if len(prefix)+len(target)>256: raise ValueError("example too long")
        return {"input_ids":prefix+target,"attention_mask":[1]*(len(prefix)+len(target)),"labels":[-100]*len(prefix)+target}
    def dataset(rows):
        return Dataset.from_list([encode(r) for r in rows])
    class Collator(DataCollatorForSeq2Seq):
        def __call__(self, features, return_tensors=None):
            batch = super().__call__(features, return_tensors=return_tensors)
            return batch
    config = TrainingArguments(output_dir=args.output,num_train_epochs=args.epochs,per_device_train_batch_size=2,gradient_accumulation_steps=4,learning_rate=2e-5,weight_decay=0.01,seed=args.seed,report_to="none",save_strategy="epoch",eval_strategy="epoch",remove_unused_columns=False)
    trainer = Trainer(model=model,args=config,train_dataset=dataset(train),eval_dataset=dataset(valid),data_collator=Collator(tokenizer=tokenizer,model=model,padding=True))
    trainer.train()
    trainer.save_model(args.output)
    tokenizer.save_pretrained(args.output)
    trainer.evaluate()

if __name__ == "__main__": main()
