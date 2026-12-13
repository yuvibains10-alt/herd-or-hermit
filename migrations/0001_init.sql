-- Live answer counts per day and prompt. Only today's plays are counted.
CREATE TABLE counts (
  day INTEGER NOT NULL,
  slot INTEGER NOT NULL,
  answer_id TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, slot, answer_id)
);

-- How many players picked Crowd or Niche on prompt 5, for the brave-pick bonus.
CREATE TABLE choices (
  day INTEGER NOT NULL,
  choice TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, choice)
);

-- One row per device per prompt: the wager (locked before the question is shown) and the answer.
CREATE TABLE plays (
  day INTEGER NOT NULL,
  device TEXT NOT NULL,
  slot INTEGER NOT NULL,
  choice TEXT,
  wager INTEGER NOT NULL,
  answer_id TEXT,
  counted INTEGER NOT NULL,
  started_at INTEGER NOT NULL,
  answered_at INTEGER,
  PRIMARY KEY (day, device, slot)
);
CREATE INDEX plays_day ON plays (day, counted);
