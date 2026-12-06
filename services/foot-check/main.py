import base64
from io import BytesIO
from contextlib import asynccontextmanager

import torch
from fastapi import FastAPI, HTTPException
from PIL import Image
from pydantic import BaseModel
from transformers import CLIPModel, CLIPProcessor

MODEL_ID = "openai/clip-vit-base-patch32"

CLASSES = {
    "barefoot": [
        "a close up photo of a bare human foot with naked toes",
        "bare human feet without socks or shoes",
        "naked foot and toes on the floor",
    ],
    "foot_covered": [
        "a human foot wearing a sock",
        "a human foot wearing a shoe or sneaker",
        "feet in socks, slippers, or footwear",
    ],
    "something_else": [
        "a photo that does not contain any human feet",
        "a selfie, human face, pet, food, or random indoor object",
        "a blank wall, ceiling, floor, or meme without feet",
    ],
}

state = {}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    state["processor"] = CLIPProcessor.from_pretrained(MODEL_ID)
    state["model"] = CLIPModel.from_pretrained(MODEL_ID)
    state["model"].eval()
    yield
    state.clear()


app = FastAPI(lifespan=lifespan)


class ClassifyRequest(BaseModel):
    image: str


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/classify")
def classify(req: ClassifyRequest):
    try:
        raw_b64 = req.image.split(",", 1)[-1]
        img = Image.open(BytesIO(base64.b64decode(raw_b64))).convert("RGB")
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid base64 image")

    labels = list(CLASSES.keys())
    prompts = [p for label in labels for p in CLASSES[label]]

    inputs = state["processor"](
        text=prompts, images=img, return_tensors="pt", padding=True
    )
    with torch.no_grad():
        logits = state["model"](**inputs).logits_per_image[0]

    class_logits = []
    idx = 0
    for label in labels:
        n = len(CLASSES[label])
        class_logits.append(logits[idx : idx + n].mean())
        idx += n

    probs = torch.softmax(torch.stack(class_logits), dim=0)
    scores = {label: round(float(probs[i]), 4) for i, label in enumerate(labels)}
    best = max(scores, key=scores.get)

    return {
        "label": best,
        "confidence": scores[best],
        "is_barefoot": best == "barefoot" and scores["barefoot"] >= 0.55,
        "scores": scores,
    }
