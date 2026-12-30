"""
CropGuard AI Model Training Pipeline
Trains a MobileNetV2 transfer-learning classifier on PlantVillage or custom agricultural datasets.

Usage:
    python -m app.ml.train --data-dir ./datasets/PlantVillage --output-dir ./models --epochs 15
"""

import argparse
import json
from pathlib import Path

from app.ml.model_architecture import build_cropguard_cnn


def train_model(data_dir: str, output_dir: str, epochs: int = 15, batch_size: int = 32) -> None:
    import tensorflow as tf

    data_path = Path(data_dir)
    out_path = Path(output_dir)
    out_path.mkdir(parents=True, exist_ok=True)

    train_ds = tf.keras.utils.image_dataset_from_directory(
        data_path,
        validation_split=0.2,
        subset="training",
        seed=42,
        image_size=(224, 224),
        batch_size=batch_size,
        label_mode="categorical",
    )
    val_ds = tf.keras.utils.image_dataset_from_directory(
        data_path,
        validation_split=0.2,
        subset="validation",
        seed=42,
        image_size=(224, 224),
        batch_size=batch_size,
        label_mode="categorical",
    )

    class_names = train_ds.class_names
    normalization = tf.keras.layers.Rescaling(1.0 / 127.5, offset=-1.0)
    augmentation = tf.keras.Sequential([
        tf.keras.layers.RandomFlip("horizontal_and_vertical"),
        tf.keras.layers.RandomRotation(0.2),
        tf.keras.layers.RandomZoom(0.15),
        tf.keras.layers.RandomContrast(0.15),
    ])

    train_ds = train_ds.map(lambda x, y: (normalization(augmentation(x, training=True)), y)).prefetch(tf.data.AUTOTUNE)
    val_ds = val_ds.map(lambda x, y: (normalization(x), y)).prefetch(tf.data.AUTOTUNE)

    model = build_cropguard_cnn(num_classes=len(class_names))
    callbacks = [
        tf.keras.callbacks.EarlyStopping(monitor="val_accuracy", patience=4, restore_best_weights=True),
        tf.keras.callbacks.ModelCheckpoint(str(out_path / "cropguard_disease_model.keras"), save_best_only=True),
    ]

    history = model.fit(train_ds, validation_data=val_ds, epochs=epochs, callbacks=callbacks)
    val_loss, val_acc = model.evaluate(val_ds)

    class_map = {str(idx): name for idx, name in enumerate(class_names)}
    (out_path / "class_indices.json").write_text(json.dumps(class_map, indent=2), encoding="utf-8")

    model_card = {
        "architecture": "MobileNetV2 Transfer Learning",
        "num_classes": len(class_names),
        "classes": class_names,
        "epochs_completed": len(history.history.get("accuracy", [])),
        "validation_accuracy": round(float(val_acc), 4),
        "validation_loss": round(float(val_loss), 4),
    }
    (out_path / "model_card.json").write_text(json.dumps(model_card, indent=2), encoding="utf-8")
    print(f"Saved trained model & metadata to {out_path} (val_accuracy={val_acc:.4f})")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Train CropGuard AI PlantVillage Classifier")
    parser.add_argument("--data-dir", required=True, help="Directory with class subfolders")
    parser.add_argument("--output-dir", default="./models", help="Output directory for .keras model and class map")
    parser.add_argument("--epochs", type=int, default=15)
    parser.add_argument("--batch-size", type=int, default=32)
    args = parser.parse_args()
    train_model(args.data_dir, args.output_dir, args.epochs, args.batch_size)
