import os
import json
import random
import tensorflow as tf
from tensorflow.keras import layers, models
from tensorflow.keras.applications import MobileNetV2

DATASET_DIR = r"D:\DATA\archive\fish4knowedge"
MODELS_DIR = os.path.join(os.getcwd(), "models")


def build_innovative_cnn(input_shape=(224, 224, 3), num_classes=23):
    """
    Builds a fast transfer learning model using MobileNetV2.
    Optimized for speed and accuracy.
    """
    base_model = MobileNetV2(
        input_shape=input_shape,
        include_top=False,
        weights="imagenet",
    )
    base_model.trainable = False

    inputs = layers.Input(shape=input_shape)
    x = tf.keras.applications.mobilenet_v2.preprocess_input(inputs)
    x = base_model(x, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.2)(x)
    outputs = layers.Dense(num_classes, activation="softmax")(x)

    return models.Model(inputs, outputs)


def load_stratified_splits(dataset_path, max_per_class=200, seed=42):
    """Collects image paths per class and splits 70% train / 15% val / 15% test."""
    rng = random.Random(seed)
    classes = sorted(
        d for d in os.listdir(dataset_path)
        if os.path.isdir(os.path.join(dataset_path, d))
    )
    class_indices = {cls_name: idx for idx, cls_name in enumerate(classes)}

    train_items, val_items, test_items = [], [], []
    for cls_name in classes:
        cls_dir = os.path.join(dataset_path, cls_name)
        files = sorted(
            os.path.join(cls_dir, f)
            for f in os.listdir(cls_dir)
            if f.lower().endswith((".png", ".jpg", ".jpeg"))
        )
        rng.shuffle(files)
        files = files[:max_per_class]

        n = len(files)
        n_test = max(1, int(round(0.15 * n)))
        n_val = max(1, int(round(0.15 * n)))
        n_train = max(1, n - n_val - n_test)

        label = class_indices[cls_name]
        train_items.extend((p, label) for p in files[:n_train])
        val_items.extend((p, label) for p in files[n_train:n_train + n_val])
        test_items.extend((p, label) for p in files[n_train + n_val:])

    rng.shuffle(train_items)
    return class_indices, train_items, val_items, test_items


def make_dataset(items, batch_size=32, training=False):
    """Creates a tf.data.Dataset from (filepath, label) pairs."""
    paths = [p for p, _ in items]
    labels = [y for _, y in items]
    ds = tf.data.Dataset.from_tensor_slices((paths, labels))

    def _load(path, label):
        raw = tf.io.read_file(path)
        img = tf.image.decode_image(raw, channels=3, expand_animations=False)
        img = tf.image.resize(img, [224, 224])
        if training:
            img = tf.image.random_flip_left_right(img)
        return img, label

    if training:
        ds = ds.shuffle(min(len(items), 2048), seed=42)
    ds = ds.map(_load, num_parallel_calls=tf.data.AUTOTUNE)
    ds = ds.batch(batch_size).prefetch(tf.data.AUTOTUNE)
    return ds


def train_model(dataset_path=DATASET_DIR, epochs=5, max_per_class=200):
    """Trains MobileNetV2 on train/val/test splits and logs all 4 metrics."""
    if not os.path.exists(dataset_path):
        print(f"[ERROR] Dataset directory not found at: {dataset_path}")
        return

    os.makedirs(MODELS_DIR, exist_ok=True)
    class_indices, train_items, val_items, test_items = load_stratified_splits(
        dataset_path, max_per_class=max_per_class
    )
    num_classes = len(class_indices)

    indices_path = os.path.join(MODELS_DIR, "class_indices.json")
    with open(indices_path, "w", encoding="utf-8") as f:
        json.dump(class_indices, f, indent=2)

    train_ds = make_dataset(train_items, training=True)
    val_ds = make_dataset(val_items, training=False)
    test_ds = make_dataset(test_items, training=False)

    print(
        f"[FAST TRAINING START] {num_classes} classes | "
        f"Train: {len(train_items)} | Val: {len(val_items)} | Test: {len(test_items)}"
    )

    model = build_innovative_cnn(num_classes=num_classes)
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=0.001),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )

    model_path = os.path.join(MODELS_DIR, "fish_id_model_v1.keras")
    callbacks = [
        tf.keras.callbacks.EarlyStopping(
            monitor="val_accuracy", patience=3, restore_best_weights=True
        ),
        tf.keras.callbacks.ReduceLROnPlateau(
            monitor="val_loss", factor=0.5, patience=2
        ),
        tf.keras.callbacks.ModelCheckpoint(
            model_path, save_best_only=True, monitor="val_accuracy"
        ),
    ]

    history = model.fit(
        train_ds,
        epochs=epochs,
        validation_data=val_ds,
        callbacks=callbacks,
    )

    hist = history.history
    train_acc = [float(v) for v in hist.get("accuracy", [])]
    val_acc = [float(v) for v in hist.get("val_accuracy", [])]
    train_loss = [float(v) for v in hist.get("loss", [])]
    val_loss = [float(v) for v in hist.get("val_loss", [])]

    test_loss, test_acc = model.evaluate(test_ds, verbose=0)
    test_loss, test_acc = float(test_loss), float(test_acc)

    print("\n=== FINAL METRICS ===")
    print(f"Training Accuracy (final epoch):   {train_acc[-1] * 100:.2f}%")
    print(f"Validation Accuracy (best/final):  {max(val_acc) * 100:.2f}% / {val_acc[-1] * 100:.2f}%")
    print(f"Testing Accuracy (held-out 15%):   {test_acc * 100:.2f}%")
    print(f"Training Loss (final epoch):       {train_loss[-1]:.4f}")
    print(f"Validation Loss (best/final):      {min(val_loss):.4f} / {val_loss[-1]:.4f}")
    print(f"Testing Loss (held-out 15%):       {test_loss:.4f}")

    metrics_path = os.path.join(MODELS_DIR, "training_metrics.json")
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(
            {
                "dataset": dataset_path,
                "num_classes": num_classes,
                "splits": {
                    "train": len(train_items),
                    "validation": len(val_items),
                    "test": len(test_items),
                },
                "training_accuracy": train_acc,
                "validation_accuracy": val_acc,
                "training_loss": train_loss,
                "validation_loss": val_loss,
                "testing_accuracy": test_acc,
                "testing_loss": test_loss,
            },
            f,
            indent=2,
        )
    print(f"[INFO] Metrics saved to {metrics_path}")
    print(f"[INFO] Model saved to {model_path}")


if __name__ == "__main__":
    train_model()
