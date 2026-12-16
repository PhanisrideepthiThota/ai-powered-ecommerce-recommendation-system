import os
import pandas as pd

def preprocess():
    project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    events_path = os.path.join(project_root, "data", "raw", "events.csv")
    output_path = os.path.join(project_root, "data", "processed", "cleaned_data.csv")

    events = pd.read_csv(
        events_path,
        usecols=["user_id", "item_id", "event_type"],
        dtype={
            "user_id": "int32",
            "item_id": "int32",
            "event_type": "category"
        },
        low_memory=False
    )

    # Drop invalid rows
    events.dropna(subset=["user_id", "item_id"], inplace=True)

    # Keep only relevant events
    events = events[events["event_type"].isin(["view", "addtocart", "purchase"])]

    # Remove duplicates
    events.drop_duplicates(inplace=True)

    events.to_csv(output_path, index=False)

    print("✅ Preprocessing complete")
    print("Rows:", len(events))
    print("Columns:", events.columns.tolist())
    print("Saved to:", output_path)

if __name__ == "__main__":
    preprocess()
