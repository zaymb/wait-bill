# data/

Nothing in this folder is committed.

The competition's starter data goes here once the Kaggle account has joined the
hackathon and accepted its rules:

    data/petfinder-adoption-prediction/train/train.csv   (14,993 labelled profiles)
    data/petfinder-pawpularity-score/train.csv           (9,912 photo records)

Rules B.4 forbid passing this data to anyone who has not accepted the rules, so it
stays out of git and out of the deployed site. Only the trained model (tree
structure and lookup tables, no rows) is shipped.

Until the real files are here, `model/synth.py` writes stand-in rows with the same
columns so the pipeline can be exercised. Numbers from stand-in rows mean nothing.
