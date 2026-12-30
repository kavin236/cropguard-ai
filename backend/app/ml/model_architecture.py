"""TensorFlow / Keras CNN architecture for PlantVillage & Indian Crop Disease / Pest classification."""

from typing import Optional

PLANTVILLAGE_CORE_CLASSES = [
    "Apple___Apple_scab",
    "Apple___Black_rot",
    "Apple___Cedar_apple_rust",
    "Apple___healthy",
    "Corn_(maize)___Cercospora_leaf_spot",
    "Corn_(maize)___Common_rust",
    "Corn_(maize)___Northern_Leaf_Blight",
    "Corn_(maize)___healthy",
    "Grape___Black_rot",
    "Grape___Esca_(Black_Measles)",
    "Grape___Leaf_blight",
    "Grape___healthy",
    "Potato___Early_blight",
    "Potato___Late_blight",
    "Potato___healthy",
    "Tomato___Bacterial_spot",
    "Tomato___Early_blight",
    "Tomato___Late_blight",
    "Tomato___Leaf_Mold",
    "Tomato___Septoria_leaf_spot",
    "Tomato___Spider_mites",
    "Tomato___Target_Spot",
    "Tomato___Tomato_Yellow_Leaf_Curl_Virus",
    "Tomato___Tomato_mosaic_virus",
    "Tomato___healthy",
    "Rice___Leaf_Blast",
    "Rice___Bacterial_Leaf_Blight",
    "Rice___Brown_Spot",
    "Rice___healthy",
    "Chili___Powdery_Mildew",
    "Chili___Leaf_Curl",
    "Chili___healthy",
]

PEST_CORE_CLASSES = [
    "aphids",
    "fall_armyworm",
    "whitefly",
    "rice_stem_borer",
]


def is_tensorflow_available() -> bool:
    try:
        import tensorflow  # noqa: F401
        return True
    except ImportError:
        return False


def build_cropguard_cnn(num_classes: int = len(PLANTVILLAGE_CORE_CLASSES), input_shape=(224, 224, 3)):
    """Build a MobileNetV2 transfer-learning classifier ready for PlantVillage / Indian crop weights."""
    import tensorflow as tf
    from tensorflow.keras import layers, models

    base_model = tf.keras.applications.MobileNetV2(
        input_shape=input_shape,
        include_top=False,
        weights="imagenet",
    )
    base_model.trainable = False

    inputs = tf.keras.Input(shape=input_shape)
    x = base_model(inputs, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.3)(x)
    x = layers.Dense(256, activation="relu")(x)
    x = layers.Dropout(0.25)(x)
    outputs = layers.Dense(num_classes, activation="softmax")(x)

    model = models.Model(inputs, outputs, name="cropguard_mobilenetv2")
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-4),
        loss="categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model


def load_trained_keras_model(model_path: str) -> Optional[object]:
    """Load saved .keras or .h5 model safely when configured."""
    if not model_path or not is_tensorflow_available():
        return None
    import tensorflow as tf
    return tf.keras.models.load_model(model_path)
