# AI & Machine Learning Pipeline Setup

CropGuard AI ships with an independent inference interface (`backend/app/ml/inference_service.py`) and a TensorFlow/Keras MobileNetV2 training script (`backend/app/ml/train.py`).

## Current Runtime Modes
1. **Demo / Research Analysis Mode (`demo_mode`)** — Active by default when `CROPGUARD_MODEL_PATH` is unset. Uses deterministic OpenCV HSV chlorophyll/lesion/mildew/blur metrics paired with field conditions and symptoms. Never fakes random predictions and prominently flags reports as Demo Mode.
2. **Trained Deep-Learning Model Mode (`trained_model`)** — Active when TensorFlow is installed and `CROPGUARD_MODEL_PATH` points to a `.keras` or `.h5` classifier trained on PlantVillage or verified Indian crop datasets.

## Training on PlantVillage (or Custom Crop Datasets)
1. Install TensorFlow inside `backend/.venv`:
   ```bash
   pip install "tensorflow>=2.16.0"
   ```
2. Organize dataset folders by class label (e.g., `PlantVillage/Tomato___Early_blight/...`).
3. Run the training pipeline:
   ```bash
   cd backend
   python -m app.ml.train --data-dir ./datasets/PlantVillage --output-dir ./models --epochs 15
   ```
4. Configure `.env`:
   ```env
   CROPGUARD_MODEL_PATH="./models/cropguard_disease_model.keras"
   CROPGUARD_CLASS_MAP_PATH="./models/class_indices.json"
   ```
5. Restart the FastAPI server and verify active status in `/api/v1/diagnosis/model-status` or the Admin Console (`AI Model Telemetry`).
