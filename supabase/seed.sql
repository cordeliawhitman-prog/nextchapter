-- NextChapter quiz questions (Phase 2 seed)
-- Safe to re-run: existing questions are updated in place.
--
-- options[].tags hold Open Library subject names (genres/topics) or mood
-- keywords that the recommendation engine uses in Phase 5.
-- show_if: { "question": <id>, "in": [values] } shows a question only when an
-- earlier answer matches. Changing that earlier answer hides it again.

insert into public.questions
  (id, screen, sort_order, prompt, helper_text, type, options, max_choices, is_required, show_if)
values
(
  'format', 'format', 10,
  'First things first: what are you in the mood for?',
  null,
  'single',
  '[
    {"value": "fiction",    "label": "A story",        "description": "Novels and made-up worlds"},
    {"value": "nonfiction", "label": "Something true", "description": "Real people, events and ideas"},
    {"value": "both",       "label": "Surprise me",    "description": "I''m open to either"}
  ]'::jsonb,
  null, true, null
),
(
  'fiction_genres', 'genres', 20,
  'Which shelves would you browse first?',
  'Pick up to three.',
  'multi',
  '[
    {"value": "fantasy",         "label": "Fantasy",              "tags": ["fantasy"]},
    {"value": "science_fiction", "label": "Science fiction",      "tags": ["science fiction"]},
    {"value": "mystery",         "label": "Mystery and crime",    "tags": ["mystery", "detective and mystery stories"]},
    {"value": "thriller",        "label": "Thrillers",            "tags": ["thrillers", "suspense"]},
    {"value": "romance",         "label": "Romance",              "tags": ["romance", "love stories"]},
    {"value": "literary",        "label": "Literary fiction",     "tags": ["literary fiction"]},
    {"value": "historical",      "label": "Historical fiction",   "tags": ["historical fiction"]},
    {"value": "horror",          "label": "Horror",               "tags": ["horror"]},
    {"value": "contemporary",    "label": "Everyday life",        "tags": ["domestic fiction", "friendship"]},
    {"value": "humor",           "label": "Something funny",      "tags": ["humorous fiction", "humor"]}
  ]'::jsonb,
  3, true,
  '{"question": "format", "in": ["fiction"]}'::jsonb
),
(
  'nonfiction_topics', 'genres', 21,
  'What would you like to learn about?',
  'Pick up to three.',
  'multi',
  '[
    {"value": "history",     "label": "History",               "tags": ["history"]},
    {"value": "science",     "label": "Science and nature",    "tags": ["science", "natural history"]},
    {"value": "memoir",      "label": "Memoir and biography",  "tags": ["biography", "autobiography"]},
    {"value": "true_crime",  "label": "True crime",            "tags": ["true crime"]},
    {"value": "self_growth", "label": "Self-improvement",      "tags": ["self-help", "psychology"]},
    {"value": "business",    "label": "Business and money",    "tags": ["business", "economics"]},
    {"value": "society",     "label": "Society and culture",   "tags": ["social life and customs", "sociology"]},
    {"value": "travel",      "label": "Travel and adventure",  "tags": ["travel", "adventure and adventurers"]}
  ]'::jsonb,
  3, true,
  '{"question": "format", "in": ["nonfiction"]}'::jsonb
),
(
  'mixed_interests', 'genres', 22,
  'Fair enough. What catches your eye?',
  'Pick up to three, from stories or true books.',
  'multi',
  '[
    {"value": "fantasy",         "label": "Fantasy",              "tags": ["fantasy"]},
    {"value": "science_fiction", "label": "Science fiction",      "tags": ["science fiction"]},
    {"value": "mystery",         "label": "Mystery and crime",    "tags": ["mystery", "detective and mystery stories"]},
    {"value": "romance",         "label": "Romance",              "tags": ["romance", "love stories"]},
    {"value": "literary",        "label": "Literary fiction",     "tags": ["literary fiction"]},
    {"value": "historical",      "label": "Historical fiction",   "tags": ["historical fiction"]},
    {"value": "history",         "label": "History",              "tags": ["history"]},
    {"value": "science",         "label": "Science and nature",   "tags": ["science", "natural history"]},
    {"value": "memoir",          "label": "Memoir and biography", "tags": ["biography", "autobiography"]},
    {"value": "true_crime",      "label": "True crime",           "tags": ["true crime"]}
  ]'::jsonb,
  3, true,
  '{"question": "format", "in": ["both"]}'::jsonb
),
(
  'mood', 'mood', 30,
  'When you close the book, how do you want to feel?',
  'Pick up to two.',
  'multi',
  '[
    {"value": "cozy",       "label": "Cozy and comforted",          "tags": ["cozy", "heartwarming", "friendship"]},
    {"value": "gripped",    "label": "On the edge of my seat",      "tags": ["suspense", "thrillers", "adventure"]},
    {"value": "thoughtful", "label": "Thoughtful, a little changed", "tags": ["philosophy", "psychological fiction"]},
    {"value": "swept_away", "label": "Swept away somewhere new",    "tags": ["fantasy", "adventure", "imaginary places"]},
    {"value": "laughing",   "label": "Laughing",                    "tags": ["humor", "humorous fiction"]},
    {"value": "inspired",   "label": "Inspired to do something",    "tags": ["inspirational", "self-help", "biography"]},
    {"value": "moved",      "label": "Moved, even if I cry",        "tags": ["family", "grief", "love"]}
  ]'::jsonb,
  2, true, null
),
(
  'pace', 'pace', 40,
  'What pace suits you right now?',
  null,
  'single',
  '[
    {"value": "slow",   "label": "A slow burn",       "description": "Something to sink into"},
    {"value": "steady", "label": "Steady",            "description": "A comfortable rhythm"},
    {"value": "fast",   "label": "A page-turner",     "description": "I don''t want to put it down"}
  ]'::jsonb,
  null, true, null
),
(
  'reading_time', 'time_length', 50,
  'How much reading time do you have these days?',
  null,
  'single',
  '[
    {"value": "little", "label": "A few minutes here and there"},
    {"value": "some",   "label": "An hour or two a week"},
    {"value": "lots",   "label": "Plenty. I read most days"}
  ]'::jsonb,
  null, true, null
),
(
  'length', 'time_length', 51,
  'And how long a book sounds good?',
  null,
  'single',
  '[
    {"value": "short",  "label": "Short",                "description": "Under 250 pages"},
    {"value": "medium", "label": "Medium",               "description": "250 to 400 pages"},
    {"value": "long",   "label": "Long",                 "description": "Over 400 pages"},
    {"value": "any",    "label": "Length doesn''t matter"}
  ]'::jsonb,
  null, true, null
),
(
  'audience', 'audience', 60,
  'Who''s the book for?',
  null,
  'single',
  '[
    {"value": "adult",  "label": "Adult books"},
    {"value": "ya",     "label": "Young adult"},
    {"value": "either", "label": "Either is great"}
  ]'::jsonb,
  null, true, null
),
(
  'avoid', 'avoid', 70,
  'Anything you''d rather skip?',
  'We''ll steer clear using Open Library''s subject tags. Catalog tags are incomplete, so we can''t guarantee every book is free of these.',
  'multi',
  '[
    {"value": "graphic_violence", "label": "Graphic violence",        "tags": ["violence"]},
    {"value": "sexual_content",   "label": "Explicit sexual content", "tags": ["erotica", "erotic fiction"]},
    {"value": "war",              "label": "War",                     "tags": ["war", "world war, 1939-1945", "world war, 1914-1918"]},
    {"value": "abuse",            "label": "Abuse or trauma",         "tags": ["abuse", "child abuse", "sexual abuse"]},
    {"value": "death_grief",      "label": "Death and grief",         "tags": ["death", "grief"]},
    {"value": "animal_harm",      "label": "Harm to animals",         "tags": ["animal welfare", "cruelty to animals"]},
    {"value": "religion",         "label": "Religious themes",        "tags": ["religion", "christian fiction"]},
    {"value": "none",             "label": "Nothing in particular",   "exclusive": true}
  ]'::jsonb,
  null, true, null
),
(
  'favorites', 'favorites', 80,
  'Any books you''ve loved lately?',
  'Optional. Add up to three and we''ll look for similar ones, and leave these out of your picks.',
  'books',
  '[]'::jsonb,
  3, false, null
)
on conflict (id) do update set
  screen      = excluded.screen,
  sort_order  = excluded.sort_order,
  prompt      = excluded.prompt,
  helper_text = excluded.helper_text,
  type        = excluded.type,
  options     = excluded.options,
  max_choices = excluded.max_choices,
  is_required = excluded.is_required,
  show_if     = excluded.show_if,
  is_active   = true;
