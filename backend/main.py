from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from typing import Optional
from functools import lru_cache
from time import perf_counter
from io import BytesIO

import joblib
import numpy as np
import pandas as pd
import os
import re

from dotenv import load_dotenv
from google import genai
from gtts import gTTS

load_dotenv()

app = FastAPI(
    title="OvaInsight API",
    version="2.0"
)

# --------------------------------------------------
# CORS Configuration - UPDATED FOR VERCEL
# --------------------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://ova-insight.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --------------------------------------------------
# Load prediction models
# --------------------------------------------------

try:
    lifestyle_model = joblib.load("../models/lifestyle_model.pkl")
    lifestyle_features = joblib.load("../models/lifestyle_features.pkl")
    clinical_model = joblib.load("../models/clinical_model.pkl")
    clinical_features = joblib.load("../models/clinical_features.pkl")
    imputer = joblib.load("../models/imputer.pkl")

    print("All models loaded")
    print("Lifestyle features:", lifestyle_features)

except Exception as e:
    print(f"Model load warning: {e}")

    lifestyle_model = None
    lifestyle_features = None
    clinical_model = None
    clinical_features = None
    imputer = None


# --------------------------------------------------
# Request schemas
# --------------------------------------------------

class LifestyleInput(BaseModel):
    age: int = Field(..., ge=10, le=60)
    height: float = Field(..., gt=50, le=250)
    weight: float = Field(..., gt=20, le=200)
    cycle_length: int = Field(..., ge=15, le=90)

    weight_gain: int = Field(..., ge=0, le=1)
    hair_growth: int = Field(..., ge=0, le=1)
    hair_loss: int = Field(..., ge=0, le=1)
    pimples: int = Field(..., ge=0, le=1)
    skin_darkening: int = Field(..., ge=0, le=1)
    fast_food: int = Field(..., ge=0, le=1)
    regular_exercise: int = Field(..., ge=0, le=1)

    lh: Optional[float] = Field(None, ge=0, le=50)
    fsh: Optional[float] = Field(None, ge=0, le=50)
    amh: Optional[float] = Field(None, ge=0, le=20)
    fasting_sugar: Optional[float] = Field(None, ge=50, le=400)


class ChatRequest(BaseModel):
    question: str
    language: str = "English"


# --------------------------------------------------
# Helper functions
# --------------------------------------------------

def get_risk_category(prob: float) -> str:
    if prob < 0.33:
        return "Low"

    if prob < 0.66:
        return "Moderate"

    return "High"


def get_interpretation(cat):
    return {
        "Low": (
            "The assessment suggests a low probability of PCOS. "
            "No strong predictive indicators identified. Maintaining "
            "healthy lifestyle practices remains important."
        ),
        "Moderate": (
            "Your assessment indicates a moderate probability of PCOS "
            "based on lifestyle patterns and symptom indicators. "
            "Consult a healthcare provider if symptoms persist."
        ),
        "High": (
            "The assessment indicates a high probability of PCOS "
            "based on the available indicators. A comprehensive "
            "clinical evaluation is recommended."
        ),
    }[cat]


def get_category_recommendation(cat):
    return {
        "Low": (
            "Continue balanced nutrition, regular exercise, and routine "
            "health checkups. Seek medical advice if new symptoms arise."
        ),
        "Moderate": (
            "Focus on balanced nutrition, physical activity, and "
            "monitoring menstrual cycles. Consult a healthcare provider "
            "if symptoms persist."
        ),
        "High": (
            "Consult a gynaecologist or endocrinologist for appropriate "
            "clinical evaluation and testing."
        ),
    }[cat]


# --------------------------------------------------
# Government schemes
# --------------------------------------------------

def get_government_schemes(age: int, category: str):
    schemes = []

    if category in ("Moderate", "High"):
        schemes.append({
            "scheme_name": "Ayushman Bharat (PM-JAY)",
            "category": "Insurance",
            "benefit": (
                "Eligible beneficiaries may receive health coverage "
                "under applicable scheme rules."
            ),
        })

    if category == "High":
        schemes.append({
            "scheme_name": "State Government Health Insurance Scheme",
            "category": "Insurance",
            "benefit": (
                "Check your state scheme for eligibility and benefits."
            ),
        })

    if 18 <= age <= 40:
        schemes.append({
            "scheme_name": "Janani Suraksha Yojana (JSY)",
            "category": "Maternal Health",
            "benefit": (
                "Maternal healthcare support for eligible beneficiaries."
            ),
        })

        schemes.append({
            "scheme_name": "Pradhan Mantri Matru Vandana Yojana (PMMVY)",
            "category": "Maternal Health",
            "benefit": (
                "Maternity benefit support subject to scheme eligibility."
            ),
        })

    if 10 <= age <= 19:
        schemes.append({
            "scheme_name": "Rashtriya Kishor Swasthya Karyakram (RKSK)",
            "category": "Adolescent Health",
            "benefit": (
                "Adolescent health information and support services."
            ),
        })

    if category in ("Moderate", "High"):
        schemes.append({
            "scheme_name": "Free Diagnostic Services Initiative",
            "category": "Diagnostic Support",
            "benefit": (
                "Check local government facilities for available "
                "free diagnostic services."
            ),
        })

    return schemes


# --------------------------------------------------
# Personalized recommendations
# --------------------------------------------------

def generate_recommendations(
    category,
    contributors,
    data: LifestyleInput,
    bmi
):
    dominant = {c["feature"] for c in contributors}

    lifestyle = []
    monitoring = []
    clinical = []

    if "Fast Food" in dominant or bmi >= 25:
        lifestyle += [
            "Focus on nutrient-dense whole foods.",
            "Include a variety of fruits and vegetables.",
            "Choose whole grains, lentils, eggs, tofu, or other suitable proteins.",
            "Include nuts and seeds as part of a balanced diet.",
            "Limit highly processed foods and sugary drinks.",
        ]

        monitoring.append(
            "Monitor weight and waist circumference periodically."
        )

    if "Regular Exercise" in dominant or data.regular_exercise == 0:
        lifestyle += [
            "Aim for regular physical activity suited to your ability.",
            "Consider strength training and brisk walking if appropriate.",
        ]

    if "Cycle Length" in dominant or data.cycle_length > 35:
        monitoring.append(
            "Track menstrual cycles and discuss persistent irregularity "
            "with a healthcare professional."
        )

        clinical.append(
            "Consult a gynaecologist if irregular cycles persist."
        )

    if data.hair_growth or data.hair_loss or data.pimples:
        clinical.append(
            "Discuss acne, excess hair growth, or hair thinning "
            "with a healthcare provider."
        )

    if data.skin_darkening or (
        data.fasting_sugar is not None and data.fasting_sugar > 100
    ):
        clinical.append(
            "Ask a healthcare professional whether metabolic screening "
            "is appropriate."
        )

    if category == "High":
        clinical.append(
            "A comprehensive clinical evaluation is recommended."
        )

    if not monitoring:
        monitoring.append(
            "Monitor symptoms and menstrual cycles periodically."
        )

    if not clinical:
        clinical.append(
            "Seek professional advice if new or persistent symptoms develop."
        )

    return {
        "lifestyle_optimization": lifestyle,
        "monitoring_tracking": monitoring,
        "clinical_considerations": clinical,
    }


# --------------------------------------------------
# Existing API routes
# --------------------------------------------------

@app.get("/")
def root():
    return {
        "message": "OvaInsight Backend Running",
        "version": "2.0",
    }


@app.get("/health")
def health():
    return {
        "status": "ok",
        "lifestyle_model": lifestyle_model is not None,
        "clinical_model": clinical_model is not None,
    }


# --------------------------------------------------
# Lifestyle prediction
# --------------------------------------------------

@app.post("/predict/lifestyle")
def predict_lifestyle(data: LifestyleInput):

    if lifestyle_model is None or lifestyle_features is None:
        raise HTTPException(
            status_code=503,
            detail="Lifestyle prediction model is unavailable.",
        )

    try:
        bmi = data.weight / ((data.height / 100) ** 2)

        values = [
            data.age,
            data.weight,
            data.height,
            round(bmi, 2),
            data.weight_gain,
            data.hair_growth,
            data.hair_loss,
            data.pimples,
            data.skin_darkening,
            data.fast_food,
            data.regular_exercise,
            data.cycle_length,
        ]

        input_df = pd.DataFrame(
            [values],
            columns=lifestyle_features,
        )

        lifestyle_prob = float(
            lifestyle_model.predict_proba(input_df)[0][1]
        )

        feature_display = [
            "Age",
            "Weight",
            "Height",
            "BMI",
            "Weight Gain",
            "Hair Growth",
            "Hair Loss",
            "Pimples",
            "Skin Darkening",
            "Fast Food",
            "Regular Exercise",
            "Cycle Length",
        ]

        importances = lifestyle_model.feature_importances_
        total = importances.sum() or 1

        contributors_raw = [
            {
                "feature": feat,
                "percentage": round(float(imp / total * 100), 2),
                "direction": "increase" if imp > 0 else "decrease",
            }
            for feat, imp in zip(feature_display, importances)
        ]

        contributors = sorted(
            contributors_raw,
            key=lambda x: x["percentage"],
            reverse=True
        )[:5]

        behavioral_features = {
            "Weight",
            "BMI",
            "Weight Gain",
            "Fast Food",
            "Regular Exercise",
        }

        clinical_features_set = {
            "Skin Darkening",
            "Hair Growth",
            "Hair Loss",
            "Pimples",
            "Cycle Length",
        }

        behavioral = [
            c for c in contributors
            if c["feature"] in behavioral_features
        ]

        clinical_s = [
            c for c in contributors
            if c["feature"] in clinical_features_set
        ]

        clinical_adjustment = 0.0

        if (
            data.lh is not None
            and data.fsh is not None
            and data.fsh != 0
        ):
            if data.lh / data.fsh > 2:
                clinical_adjustment += 0.07

        if data.amh is not None and data.amh > 4:
            clinical_adjustment += 0.07

        if data.fasting_sugar is not None and data.fasting_sugar > 100:
            clinical_adjustment += 0.05

        refined_prob = min(
            lifestyle_prob + clinical_adjustment,
            1.0
        )

        category = get_risk_category(refined_prob)

        recommendations = generate_recommendations(
            category,
            contributors,
            data,
            bmi
        )

        return {
            "lifestyle_risk_probability": round(lifestyle_prob * 100, 2),
            "clinical_adjustment": round(clinical_adjustment * 100, 2),
            "final_refined_risk_probability": round(refined_prob * 100, 2),
            "final_risk_category": category,
            "bmi": round(bmi, 2),
            "interpretation": get_interpretation(category),
            "category_recommendation": get_category_recommendation(category),
            "personalized_recommendations": recommendations,
            "behavioral_metabolic_factors": behavioral,
            "clinical_sign_indicators": clinical_s,
            "government_schemes": get_government_schemes(
                data.age,
                category
            ),
        }

    except HTTPException:
        raise

    except Exception as e:
        print("Prediction error:", str(e))

        raise HTTPException(
            status_code=500,
            detail=str(e)
        )


# --------------------------------------------------
# Multilingual OvaBot chatbot
# --------------------------------------------------

LANGUAGE_NAMES = {
    "English": "English",
    "हिंदी": "Hindi",
    "ಕನ್ನಡ": "Kannada",
    "తెలుగు": "Telugu",
    "മലയാളം": "Malayalam",
    "தமிழ்": "Tamil",
}

LANGUAGE_INSTRUCTIONS = {
    "English": "Use natural English.",
    "Hindi": "Use Hindi written in Devanagari script.",
    "Kannada": "Use Kannada written in Kannada script.",
    "Telugu": "Use Telugu written in Telugu script.",
    "Malayalam": "Use Malayalam written in Malayalam script.",
    "Tamil": "Use Tamil written in Tamil script.",
}


@app.post("/chat")
def chat_with_ovabot(data: ChatRequest):

    question = data.question.strip()

    if not question:
        raise HTTPException(
            status_code=400,
            detail="Please enter a question."
        )

    language_name = LANGUAGE_NAMES.get(data.language)

    if not language_name:
        raise HTTPException(
            status_code=400,
            detail="Unsupported language."
        )

    api_key = os.getenv("GEMINI_API_KEY")

    if not api_key:
        raise HTTPException(
            status_code=500,
            detail="Gemini API key is missing from backend environment."
        )

    prompt = f"""
You are OvaBot, a helpful PCOS health education assistant.

MANDATORY RESPONSE LANGUAGE:
The selected language is {language_name}.
{LANGUAGE_INSTRUCTIONS[language_name]}

Write the entire answer in {language_name}.
Do not answer in English when another language is selected.
Do not translate the question into English and then answer in English.
Use simple, clear language that is easy to understand.
Keep common medical abbreviations such as PCOS, AMH, LH and FSH
when useful, and explain them in the selected language.
Do not claim that a screening result confirms PCOS.

MEDICAL SAFETY:
Do not diagnose the user or promise a cure.
Do not invent medical facts.
Recommend a qualified healthcare professional for personal medical advice.
Be supportive, respectful, and concise.

User's question:
{question}

Answer only in {language_name}.
"""

    try:
        client = genai.Client(api_key=api_key)

        response = client.models.generate_content(
            model="gemini-2.5-flash",
            contents=prompt
        )

        answer = (response.text or "").strip()

        if not answer:
            raise HTTPException(
                status_code=502,
                detail="The AI returned an empty answer."
            )

        return {
            "answer": answer,
            "language": data.language,
        }

    except HTTPException:
        raise

    except Exception as e:
        print("Gemini chatbot error:", str(e))

        raise HTTPException(
            status_code=502,
            detail=(
                "Unable to generate an answer. "
                "Check the Gemini API key, quota, and backend logs."
            )
        )


# --------------------------------------------------
# Multilingual Audio API
# --------------------------------------------------

class AudioRequest(BaseModel):
    text: str
    language: str = "English"


AUDIO_LANGUAGES = {
    "English": "en",
    "हिंदी": "hi",
    "ಕನ್ನಡ": "kn",
    "తెలుగు": "te",
    "മലയാളം": "ml",
    "தமிழ்": "ta",
}


# --------------------------------------------------
# Audio generation with caching
# --------------------------------------------------

@lru_cache(maxsize=100)
def create_audio(text: str, lang: str):

    start = perf_counter()

    tts = gTTS(
        text=text,
        lang=lang,
        slow=False,
        timeout=15
    )

    audio_buffer = BytesIO()

    tts.write_to_fp(audio_buffer)

    audio_data = audio_buffer.getvalue()

    print(
        f"Audio generated in "
        f"{perf_counter() - start:.2f} seconds"
    )

    return audio_data


# --------------------------------------------------
# Audio endpoint
# --------------------------------------------------

@app.post("/audio")
def generate_audio(data: AudioRequest):

    text = data.text.strip()

    lang = AUDIO_LANGUAGES.get(data.language)

    if not text:
        raise HTTPException(
            status_code=400,
            detail="No answer available."
        )

    if not lang:
        raise HTTPException(
            status_code=400,
            detail="Unsupported language."
        )

    try:
        clean_text = re.sub(
            r"[*#_`]",
            "",
            text
        ).strip()

        if not clean_text:
            raise HTTPException(
                status_code=400,
                detail="No readable text available."
            )

        start = perf_counter()

        audio_data = create_audio(
            clean_text,
            lang
        )

        print(
            f"Audio request completed in "
            f"{perf_counter() - start:.2f} seconds"
        )

        print("Audio cache:", create_audio.cache_info())

        return StreamingResponse(
            BytesIO(audio_data),
            media_type="audio/mpeg"
        )

    except HTTPException:
        raise

    except Exception as e:
        print("Audio error:", str(e))

        raise HTTPException(
            status_code=502,
            detail="Unable to generate audio."
        )