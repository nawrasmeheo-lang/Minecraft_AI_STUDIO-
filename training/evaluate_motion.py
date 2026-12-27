"""Measure held-out NMAI output validity and action ordering."""
import argparse, json
from train_motion import load, split, ACTIONS

SYSTEM = 'Return only JSON with steps (actions: walk, run, jump, wave, idle; seconds: 2) and an optional short reply. Preserve action order. Use empty steps for conversation.'
def main():
    p=argparse.ArgumentParser()
    p.add_argument("--model",default="training/output/nmai-nano")
    p.add_argument("--data",default="training/motion_conversation_v2.jsonl")
    args=p.parse_args()
    from transformers import AutoTokenizer, AutoModelForCausalLM
    tok=AutoTokenizer.from_pretrained(args.model)
    model=AutoModelForCausalLM.from_pretrained(args.model)
    model.eval()
    _,valid=split(load(args.data))
    total=len(valid); parsed=exact=reply_ok=0
    for row in valid:
        prompt=tok.apply_chat_template([{"role":"system","content":SYSTEM},{"role":"user","content":row["text"]}],tokenize=False,add_generation_prompt=True)
        inputs=tok(prompt,return_tensors="pt")
        out=model.generate(**inputs,max_new_tokens=128,do_sample=False,pad_token_id=tok.eos_token_id)
        text=tok.decode(out[0][inputs["input_ids"].shape[1]:],skip_special_tokens=True)
        try:
            obj=json.loads(text)
            steps=obj["steps"]
            if not isinstance(steps,list) or any(s.get("action") not in ACTIONS or s.get("seconds")!=2 for s in steps): continue
            parsed+=1
            exact+=steps==row["steps"]
            reply_ok+=isinstance(obj.get("reply"),str) and bool(obj["reply"].strip())
        except (ValueError,KeyError,TypeError,AttributeError): pass
    print(json.dumps({"samples":total,"valid_json":parsed/total,"exact_steps":exact/total,"nonempty_reply":reply_ok/total},indent=2))
if __name__=="__main__": main()
