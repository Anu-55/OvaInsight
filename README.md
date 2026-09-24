# OvaInsight — AI-Powered PCOS Risk Prediction Platform

> A full-stack women's health intelligence platform that uses machine learning to predict PCOS risk, provide explainable AI insights, and deliver personalised health guidance.

**Live Demo:** [ova-insight.vercel.app](https://ova-insight.vercel.app)
**Backend API:** [ovainsight-backend.onrender.com](https://ovainsight-backend.onrender.com)
**API Docs:** [ovainsight-backend.onrender.com/docs](https://ovainsight-backend.onrender.com/docs)

---

## What is OvaInsight?

Polycystic Ovary Syndrome (PCOS) affects approximately 1 in 10 women of reproductive age worldwide, yet remains significantly underdiagnosed due to limited awareness and inaccessible screening tools. OvaInsight addresses this gap by providing an intelligent, accessible, and explainable decision-support system that enables women to assess their PCOS risk using lifestyle and clinical parameters — without requiring a specialist consultation at the initial stage.

---

## Features

| Feature | Description |
|---|---|
| **PCOS Risk Assessment** | XGBoost ML model predicts risk probability from 28 clinical and lifestyle inputs |
| **Explainable AI (SHAP)** | Feature-level contribution analysis showing why the model made its prediction |
| **Personalised Recommendations** | Nutrition, lifestyle, monitoring, and clinical guidance based on risk category |
| **PDF Health Report** | Downloadable report with full risk analysis, recommendations, and scheme information |
| **Period Tracker** | Calendar-based cycle logging, average cycle calculation, next period prediction, and delay alerts |
| **OvaBot Health Assistant** | AI chatbot with voice input and multilingual audio output in 6 Indian languages |
| **Government Health Schemes** | 9 central and state schemes mapped to risk category with official links |
| **Yoga & Exercise Guide** | 6 evidence-based yoga poses with step-by-step instructions and hover animations |
| **Assessment History** | Saved history of all past assessments with downloadable reports |
| **Mobile Responsive** | Fully accessible on mobile devices and installable as a PWA |

---

## Tech Stack

### Machine Learning
- **Algorithm:** XGBoost (Extreme Gradient Boosting)
- **Balancing:** SMOTE (Synthetic Minority Oversampling Technique)
- **Explainability:** SHAP (SHapley Additive exPlanations)
- **Libraries:** Scikit-learn, XGBoost, imbalanced-learn, Pandas, NumPy, Joblib

### Backend
- **Framework:** FastAPI (Python)
- **Server:** Uvicorn
- **Deployment:** Render.com

### Frontend
- **Framework:** React.js
- **Charts:** Recharts
- **Voice:** Web Speech API (SpeechRecognition + SpeechSynthesis)
- **Deployment:** Vercel

---

## Model Performance

| Metric | Score |
|---|---|
| Test Accuracy | **93.58%** |
| ROC-AUC Score | **0.9646** |
| Algorithm | XGBoost + SMOTE |
| Features Used | 28 clinical and lifestyle features |
| Dataset Size | 541 patients |
| Training Samples (after SMOTE) | Balanced 1:1 ratio |

---

## Project Structure

```
OvaInsight/
├── backend/
│   ├── main.py                  ← FastAPI app and CORS config
│   ├── risk_engine.py           ← Prediction pipeline and SHAP integration
│   ├── recommendation_engine.py ← Personalised recommendation logic
│   ├── scheme_engine.py         ← Government scheme mapping
│   ├── schemas.py               ← Pydantic input/output models
│   └── requirements.txt         ← Python dependencies
│
├── frontend/
│   └── src/
│       ├── App.js               ← Main router and state management
│       ├── index.css            ← Global styles (navy/cream/gold theme)
│       ├── components/
│       │   └── Sidebar.jsx      ← Navigation sidebar
│       └── pages/
│           ├── Login.jsx        ← Authentication
│           ├── Dashboard.jsx    ← Home overview
│           ├── Assessment.jsx   ← Risk assessment form
│           ├── Results.jsx      ← Risk results and SHAP visualisation
│           ├── PeriodTracker.jsx← Cycle tracking calendar
│           ├── Chatbot.jsx      ← OvaBot health assistant
│           ├── Schemes.jsx      ← Government health schemes
│           ├── Exercises.jsx    ← Yoga and exercise guide
│           └── History.jsx      ← Assessment history
│
├── models/
│   ├── lifestyle_model.pkl      ← Trained XGBoost model
│   ├── lifestyle_features.pkl   ← Feature list
│   └── imputer.pkl              ← Median imputer for missing values
│
├── data/
│   └── raw/
│       └── PCOS_data_without_infertility.xlsx ← Kaggle PCOS dataset
│
├── notebooks/
│   ├── 01_data_loading_and_understanding.ipynb ← EDA and baseline model
│   └── 02_xgboost_model.ipynb                  ← XGBoost training notebook
│
└── save_model.py                ← Script to save trained models
```

---

## Getting Started

### Prerequisites
- Python 3.9+
- Node.js 16+
- Git

### 1. Clone the repository
```bash
git clone https://github.com/Akankshahegde3/OvaInsight.git
cd OvaInsight
```

### 2. Run the Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
Backend will be available at `http://localhost:8000`
API documentation at `http://localhost:8000/docs`

### 3. Run the Frontend
```bash
cd frontend
npm install
npm start
```
Frontend will open at `http://localhost:3000`

---

## API Reference

### POST `/predict/lifestyle`

Accepts lifestyle and optional clinical inputs, returns PCOS risk prediction.

**Request Body:**
```json
{
  "age": 25,
  "height": 160,
  "weight": 65,
  "cycle_length": 35,
  "weight_gain": 1,
  "hair_growth": 1,
  "hair_loss": 0,
  "pimples": 1,
  "skin_darkening": 1,
  "fast_food": 1,
  "regular_exercise": 0,
  "lh": 8.5,
  "fsh": 4.2,
  "amh": 5.1,
  "fasting_sugar": 95
}
```

**Response:**
```json
{
  "lifestyle_risk_probability": 72.4,
  "clinical_adjustment": 8.2,
  "final_refined_risk_probability": 80.6,
  "final_risk_category": "High",
  "interpretation": "...",
  "personalized_recommendations": { ... },
  "behavioral_metabolic_factors": [ ... ],
  "clinical_sign_indicators": [ ... ],
  "government_schemes": [ ... ]
}
```

---

## Dataset

**Source:** [Kaggle — PCOS Dataset without Infertility](https://www.kaggle.com/datasets/prasoonkottarathil/polycystic-ovary-syndrome-pcos)

- 541 patient records
- 45 features including hormonal levels, anthropometric measurements, lifestyle indicators, and menstrual data
- Binary target variable: PCOS diagnosed (1) or not (0)
- Class distribution: ~364 negative, ~177 positive (balanced using SMOTE before training)

---

## Multilingual Audio Support

OvaBot supports text-to-speech health summaries in the following Indian languages:

| Language | Code |
|---|---|
| English | en-IN |
| Hindi | hi-IN |
| Kannada | kn-IN |
| Telugu | te-IN |
| Malayalam | ml-IN |
| Tamil | ta-IN |

---

## Government Health Schemes Covered

1. Ayushman Bharat PM-JAY
2. Free Diagnostic Services Initiative
3. Pradhan Mantri Matru Vandana Yojana
4. Janani Suraksha Yojana
5. Arogya Karnataka
6. Suraksha Women's Health Clinics
7. Rashtriya Kishor Swasthya Karyakram
8. FOGSI Women's Health Initiative
9. iCall Psychosocial Helpline

---

## Deployment

| Service | Platform | URL |
|---|---|---|
| Frontend | Vercel | ova-insight.vercel.app |
| Backend | Render.com | ovainsight-backend.onrender.com |

> Note: The backend is hosted on Render's free tier and may take 30–50 seconds to wake up on the first request after a period of inactivity.

---

## Author

**Akanksha S Hegde** 
- Final Year B.E. Computer Science
- [GitHub: Akankshahegde3](https://github.com/Akankshahegde3)

---

## Disclaimer

OvaInsight is developed for educational and informational purposes as part of a final year engineering project. It is not a substitute for professional medical advice, diagnosis, or treatment. Users are strongly encouraged to consult a qualified gynaecologist or healthcare provider for personalised medical guidance.

---

## License

This project is submitted as a final year academic project. All rights reserved.
