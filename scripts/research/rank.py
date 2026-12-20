"""Rank public opportunity text by meaning. No student input or model-generated facts."""
import hashlib
import json
from pathlib import Path
import sys
from urllib.request import urlopen

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

BASE = "https://huggingface.co/Xenova/all-MiniLM-L6-v2/resolve/751bff37182d3f1213fa05d7196b954e230abad9/"
CACHE = Path("node_modules/.cache/minilm")
QUERIES = [
    "A girl in Nepal looking for free coding classes, mentors or a science competition.",
    "Scholarships and funded exchanges for Nepali students to study abroad.",
    "International women in STEM at university seeking scholarships or research placements.",
    "Beginner friendly online hackathon for high school girls and college students.",
]


def asset(name, remote, digest):
    path = CACHE / name
    if not path.exists():
        CACHE.mkdir(exist_ok=True, parents=True)
        with urlopen(BASE + remote, timeout=60) as response:
            path.write_bytes(response.read())
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"Unexpected model file: {name}")
    return str(path)


def scores(texts):
    tokenizer = Tokenizer.from_file(asset(
        "tokenizer.json", "tokenizer.json",
        "da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0"))
    model = ort.InferenceSession(asset(
        "model.onnx", "onnx/model_quantized.onnx",
        "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1"),
        providers=["CPUExecutionProvider"])
    tokenizer.enable_truncation(max_length=128)
    tokenizer.enable_padding()
    batch = tokenizer.encode_batch(QUERIES + texts)
    ids = np.array([item.ids for item in batch], dtype=np.int64)
    mask = np.array([item.attention_mask for item in batch], dtype=np.int64)
    tokens = model.run(None, {"input_ids": ids, "attention_mask": mask,
                              "token_type_ids": np.zeros_like(ids)})[0]
    # Mean pooling, excluding padding. Normalize before cosine comparison.
    embeddings = (tokens * mask[..., None]).sum(axis=1) / mask.sum(axis=1, keepdims=True)
    embeddings /= np.linalg.norm(embeddings, axis=1, keepdims=True).clip(min=1e-9)
    queries, results = np.split(embeddings, [len(QUERIES)])
    return np.einsum("ij,kj->ik", results, queries).max(axis=1).tolist()


if __name__ == "__main__":
    json.dump(scores(json.load(sys.stdin)), sys.stdout, allow_nan=False)
