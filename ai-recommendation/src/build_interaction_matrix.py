# build_interaction_matrix.py
# ----------------------------------------
# PURPOSE:
# Convert sampled interaction data into a
# sparse user–item interaction matrix.
#
# This matrix is the core input for
# collaborative filtering models.
# ----------------------------------------

import pandas as pd
import os
from scipy.sparse import csr_matrix, save_npz

# Resolve project root
project_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Input: sampled data
input_path = os.path.join(
    project_root, "data", "processed", "sampled_data.csv"
)

# Output: sparse interaction matrix
output_path = os.path.join(
    project_root, "data", "processed", "interaction_matrix.npz"
)

# Load sampled data
df = pd.read_csv(input_path)

# ----------------------------------------
# STEP 1: Assign interaction strengths
# ----------------------------------------
# Implicit feedback:
# view < add-to-cart < purchase
event_strength = {
    "view": 1,
    "addtocart": 2,
    "purchase": 3
}

df["strength"] = df["event_type"].map(event_strength)

# ----------------------------------------
# STEP 2: Encode users and items
# ----------------------------------------
# Convert original IDs into continuous indices
# required for matrix construction
user_codes = df["user_id"].astype("category").cat.codes
item_codes = df["item_id"].astype("category").cat.codes

# ----------------------------------------
# STEP 3: Build sparse matrix
# ----------------------------------------
# Rows = users
# Columns = items
# Values = interaction strength
interaction_matrix = csr_matrix(
    (df["strength"], (user_codes, item_codes))
)

# Save sparse matrix to disk
save_npz(output_path, interaction_matrix)

print("Sparse interaction matrix created")
print("Matrix shape:", interaction_matrix.shape)
