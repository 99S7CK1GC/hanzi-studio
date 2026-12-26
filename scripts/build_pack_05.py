#!/usr/bin/env python3
"""Builds content/packs/pack_05_u25_u30.json (Units 25-30, HSK 2) and updates content/manifest.json.

Fetches authentic stroke medians from hanzi-writer-data (Make Me a Hanzi)
and transforms them into Hanzi Studio's 0..1000 top-down SVG coordinate space.
"""
from __future__ import annotations

import glob
import hashlib
import json
import pathlib
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
PACK_DIR = ROOT / "content" / "packs"
MANIFEST_PATH = ROOT / "content" / "manifest.json"
RAW_BASE = "https://raw.githubusercontent.com/99S7CK1GC/hanzi-studio/main/content/packs"

UNITS = [
    {
        "id": 25,
        "title": "Unit 25 · Colors, Clothes & Describing Things",
        "subtitle": "Talk about colors, clothing items, and describe how things look",
        "level": "HSK 2",
        "est_minutes": 16,
        "objectives": [
            "Name common colors and clothing items beyond general clothes",
            "Use 的 to link two-syllable color words to nouns",
            "Describe clothing items using measure words 件 and 条",
        ],
        "outcome": "Describe what someone is wearing and identify items by color and style.",
        "grammar": [
            {
                "id": "u25_g1",
                "title": "Modifying nouns with color + 的",
                "pattern": "Color (红色 / 白色 / 黑色) + 的 + Noun",
                "explanation": "Two-syllable color words ending in 色 (sè) almost always take 的 before a noun to mean 'a red/white/black [thing]'.",
                "examples": [
                    {"zh": "我买了一件白色的衬衫。", "py": "Wǒ mǎi le yí jiàn báisè de chènshān.", "en": "I bought a white shirt."},
                    {"zh": "他每天穿黑色的裤子。", "py": "Tā měitiān chuān hēisè de kùzi.", "en": "He wears black pants every day."},
                ],
                "common_mistake": "Omitting 的 with two-syllable color words (prefer 红色的衣服 over 红色衣服).",
            },
            {
                "id": "u25_g2",
                "title": "Measure words for clothes: 件 and 条",
                "pattern": "Number + 件 (tops) / 条 (bottoms) + Clothing Noun",
                "explanation": "Use 件 (jiàn) for upper-body clothing such as shirts and jackets, and 条 (tiáo) for long, narrow items like pants and skirts.",
                "examples": [
                    {"zh": "这件衣服很漂亮。", "py": "Zhè jiàn yīfu hěn piàoliang.", "en": "This piece of clothing is very pretty."},
                    {"zh": "那条蓝色的裤子多少钱？", "py": "Nà tiáo lánsè de kùzi duōshao qián?", "en": "How much are those blue pants?"},
                ],
                "common_mistake": "Using 个 instead of 件 or 条 when counting specific garments.",
            },
        ],
        "dialogue": {
            "title": "Picking an Outfit",
            "context": "Lin and Chen are getting ready to go out and talking about what to wear.",
            "lines": [
                {"speaker": "Lin", "zh": "你今天穿什么衣服去？", "py": "Nǐ jīntiān chuān shénme yīfu qù?", "en": "What clothes are you wearing today?"},
                {"speaker": "Chen", "zh": "我打算穿那件白色的衬衫。", "py": "Wǒ dǎsuàn chuān nà jiàn báisè de chènshān.", "en": "I plan to wear that white shirt."},
                {"speaker": "Lin", "zh": "白色很好看！配上黑色的裤子吧。", "py": "Báisè hěn hǎokàn! Pèi shàng hēisè de kùzi ba.", "en": "White looks great! Pair it with the black pants."},
                {"speaker": "Chen", "zh": "好主意，那条裤子也很新。", "py": "Hǎo zhǔyi, nà tiáo kùzi yě hěn xīn.", "en": "Good idea, those pants are also very new."},
            ],
            "question": "What color pants does Lin suggest wearing with the white shirt?",
            "choices": ["Black", "Red", "Blue", "White"],
            "answer_idx": 0,
        },
        "lesson_plan": [
            {"id": "u25-vocab", "kind": "vocab", "title": "Colors & Clothing Vocab", "subtitle": "6 new HSK 2 words & measure words", "est_minutes": 4},
            {"id": "u25-grammar", "kind": "grammar", "title": "Describing Things with 的", "subtitle": "Color modifiers, 件 & 条", "est_minutes": 4},
            {"id": "u25-dialogue", "kind": "dialogue", "title": "Picking an Outfit", "subtitle": "4-line conversation & comprehension", "est_minutes": 4},
            {"id": "u25-quiz", "kind": "quiz", "title": "Unit Mastery Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 4},
        ],
    },
    {
        "id": 26,
        "title": "Unit 26 · Time, Frequency & Schedules",
        "subtitle": "Express how often you do activities and manage your weekly schedule",
        "level": "HSK 2",
        "est_minutes": 16,
        "objectives": [
            "Use frequency adverbs like 每天, 经常, and 有时候 before verbs",
            "Count how many times an action happens with 次",
            "Ask and answer questions about weekly routines and free time",
        ],
        "outcome": "Describe your regular habits, how often you do them, and coordinate schedules.",
        "grammar": [
            {
                "id": "u26_g1",
                "title": "Frequency adverbs before the verb",
                "pattern": "Subject + 经常 / 有时候 / 每天 + Verb",
                "explanation": "Time and frequency words such as 每天 (every day), 经常 (often), and 有时候 (sometimes) normally sit right before the verb. 每天 and 有时候 can also start the sentence for emphasis.",
                "examples": [
                    {"zh": "我经常去学校看书。", "py": "Wǒ jīngcháng qù xuéxiào kàn shū.", "en": "I often go to school to read."},
                    {"zh": "有时候他晚上工作。", "py": "Yǒushíhou tā wǎnshang gōngzuò.", "en": "Sometimes he works at night."},
                ],
                "common_mistake": "Putting 经常 or 有时候 at the end of the sentence like English ('I go often').",
            },
            {
                "id": "u26_g2",
                "title": "Counting occurrences with 次",
                "pattern": "Time Period + Verb + Number + 次 (+ Object)",
                "explanation": "次 (cì) is the measure word for how many times an action happens. Place it after the verb (and after 过 or 了 if present).",
                "examples": [
                    {"zh": "我每个星期运动三次。", "py": "Wǒ měi ge xīngqī yùndòng sān cì.", "en": "I exercise three times a week."},
                    {"zh": "这个电影我看了两次。", "py": "Zhège diànyǐng wǒ kàn le liǎng cì.", "en": "I watched this movie twice."},
                ],
                "common_mistake": "Placing the frequency count before the verb (e.g., 一次看 instead of 看一次).",
            },
        ],
        "dialogue": {
            "title": "Talking About Exercise",
            "context": "Mei asks Tao about his weekly workout schedule.",
            "lines": [
                {"speaker": "Mei", "zh": "你每个星期运动几次？", "py": "Nǐ měi ge xīngqī yùndòng jǐ cì?", "en": "How many times a week do you exercise?"},
                {"speaker": "Tao", "zh": "我经常运动，每个星期三次。", "py": "Wǒ jīngcháng yùndòng, měi ge xīngqī sān cì.", "en": "I exercise often, three times a week."},
                {"speaker": "Mei", "zh": "你每天早上都去跑步吗？", "py": "Nǐ měitiān zǎoshang dōu qù pǎobù ma?", "en": "Do you go running every morning?"},
                {"speaker": "Tao", "zh": "不，有时候太冷了，我就在家休息。", "py": "Bù, yǒushíhou tài lěng le, wǒ jiù zài jiā xiūxi.", "en": "No, sometimes it's too cold, so I just rest at home."},
            ],
            "question": "How many times a week does Tao usually exercise?",
            "choices": ["Once a week", "Twice a week", "Three times a week", "Every day"],
            "answer_idx": 2,
        },
        "lesson_plan": [
            {"id": "u26-vocab", "kind": "vocab", "title": "Time & Frequency Vocab", "subtitle": "6 new HSK 2 schedule words", "est_minutes": 4},
            {"id": "u26-grammar", "kind": "grammar", "title": "Frequency & Occurrences", "subtitle": "Using 经常, 有时候, and 次", "est_minutes": 4},
            {"id": "u26-dialogue", "kind": "dialogue", "title": "Talking About Exercise", "subtitle": "4-line conversation & comprehension", "est_minutes": 4},
            {"id": "u26-quiz", "kind": "quiz", "title": "Unit Mastery Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 4},
        ],
    },
    {
        "id": 27,
        "title": "Unit 27 · Asking for Help & Directions",
        "subtitle": "Ask questions, follow directions, and confirm you understand",
        "level": "HSK 2",
        "est_minutes": 16,
        "objectives": [
            "Use 问 (ask) and 告诉 (tell) naturally with people and topics",
            "Give simple directions using 往 + direction + 走",
            "Say whether you understand with 懂 / 不懂",
        ],
        "outcome": "Politely ask strangers for help, follow street directions, and check understanding.",
        "grammar": [
            {
                "id": "u27_g1",
                "title": "Giving directions with 往",
                "pattern": "往 + Direction (左 / 右 / 前) + 走",
                "explanation": "往 (wǎng) marks the direction of movement. Put it right before the direction word and follow with a motion verb like 走 (walk) or 开 (drive).",
                "examples": [
                    {"zh": "一直往前走。", "py": "Yìzhí wǎng qián zǒu.", "en": "Walk straight ahead."},
                    {"zh": "到前面往右走。", "py": "Dào qiánmian wǎng yòu zǒu.", "en": "At the front, turn/go right."},
                ],
                "common_mistake": "Putting the verb before 往 (say 往前走, not 走往前).",
            },
            {
                "id": "u27_g2",
                "title": "Double-object verbs: 问 & 告诉",
                "pattern": "Subject + 告诉 / 问 + Person + Question/Info",
                "explanation": "Both 告诉 (to tell) and 问 (to ask) take the listener right after the verb, followed by what you are asking or telling.",
                "examples": [
                    {"zh": "请问，去机场的路怎么走？", "py": "Qǐngwèn, qù jīchǎng de lù zěnme zǒu?", "en": "Excuse me, how do I get to the airport?"},
                    {"zh": "请告诉我你的电话号码。", "py": "Qǐng gàosu wǒ nǐ de diànhuà hàomǎ.", "en": "Please tell me your phone number."},
                ],
                "common_mistake": "Adding 给 after 告诉 (never say 告诉给我; just say 告诉我).",
            },
        ],
        "dialogue": {
            "title": "Finding the Station",
            "context": "A traveler asks a local shopkeeper for directions to the train station.",
            "lines": [
                {"speaker": "Lin", "zh": "请问，我找火车站，怎么走？", "py": "Qǐngwèn, wǒ zhǎo huǒchēzhàn, zěnme zǒu?", "en": "Excuse me, I'm looking for the train station. How do I get there?"},
                {"speaker": "Local", "zh": "这条路一直往前走，不远。", "py": "Zhè tiáo lù yìzhí wǎng qián zǒu, bù yuǎn.", "en": "Go straight ahead on this road, it's not far."},
                {"speaker": "Lin", "zh": "谢谢您告诉我！我懂了。", "py": "Xièxie nín gàosu wǒ! Wǒ dǒng le.", "en": "Thank you for telling me! I understand."},
                {"speaker": "Local", "zh": "不客气，祝你一路平安。", "py": "Bú kèqi, zhù nǐ yílù píng'ān.", "en": "You're welcome, have a safe trip."},
            ],
            "question": "Which way should Lin go on this road?",
            "choices": ["Turn back", "Straight ahead", "Turn left", "Take a taxi"],
            "answer_idx": 1,
        },
        "lesson_plan": [
            {"id": "u27-vocab", "kind": "vocab", "title": "Directions & Help Vocab", "subtitle": "6 everyday navigation words", "est_minutes": 4},
            {"id": "u27-grammar", "kind": "grammar", "title": "往 & 告诉", "subtitle": "Direction markers & double objects", "est_minutes": 4},
            {"id": "u27-dialogue", "kind": "dialogue", "title": "Finding the Station", "subtitle": "Asking a local for help", "est_minutes": 4},
            {"id": "u27-quiz", "kind": "quiz", "title": "Unit Mastery Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 4},
        ],
    },
    {
        "id": 28,
        "title": "Unit 28 · Rooms, Furniture & Everyday Objects",
        "subtitle": "Describe what is inside your home and where things are placed",
        "level": "HSK 2",
        "est_minutes": 16,
        "objectives": [
            "Name key furniture and room fixtures: table, chair, bed, door, window, TV",
            "Combine furniture words with 上面, 下面, and 里面",
            "Talk about turning on/off or opening/closing doors and windows",
        ],
        "outcome": "Describe a room layout and tell someone where to find everyday objects.",
        "grammar": [
            {
                "id": "u28_g1",
                "title": "Existential 有 for describing rooms",
                "pattern": "Place + 有 + Number + Measure Word + Object",
                "explanation": "To say what exists inside a room or on a surface, put the location FIRST, then 有 (there is/are), then the object.",
                "examples": [
                    {"zh": "房间里有一张床和一张桌子。", "py": "Fángjiān li yǒu yì zhāng chuáng hé yì zhāng zhuōzi.", "en": "There is a bed and a table in the room."},
                    {"zh": "桌子上有两把椅子吗？", "py": "Zhuōzi shang yǒu liǎng bǎ yǐzi ma?", "en": "Wait — better: 桌子旁边有两把椅子 (next to the table are two chairs)."},
                ],
                "common_mistake": "Starting with 这里有 when you want a specific spot — put the furniture or room first (e.g. 房间里有电视).",
            },
            {
                "id": "u28_g2",
                "title": "Measure words 张 and 把",
                "pattern": "一张桌子 / 一张床 vs. 一把椅子",
                "explanation": "Flat surfaces like tables (桌子) and beds (床) take 张 (zhāng). Objects with handles or backs you hold/lift, like chairs (椅子), take 把 (bǎ).",
                "examples": [
                    {"zh": "我要买一张新桌子。", "py": "Wǒ yào mǎi yì zhāng xīn zhuōzi.", "en": "I want to buy a new table."},
                    {"zh": "请给我那把椅子。", "py": "Qǐng gěi wǒ nà bǎ yǐzi.", "en": "Please give me that chair."},
                ],
                "common_mistake": "Opening a door uses 开 (kāi), and turning on a TV also uses 开 — same verb, different objects.",
            },
        ],
        "dialogue": {
            "title": "Inside the New Apartment",
            "context": "Mei visits Tao's newly rented apartment.",
            "lines": [
                {"speaker": "Mei", "zh": "你的新房间真干净！", "py": "Nǐ de xīn fángjiān zhēn gānjìng!", "en": "Your new room is really clean!"},
                {"speaker": "Tao", "zh": "谢谢！窗户很大，白天不用开灯。", "py": "Xièxie! Chuānghu hěn dà, báitiān bú yòng kāi dēng.", "en": "Thanks! The window is huge, no need for lights in the daytime."},
                {"speaker": "Mei", "zh": "桌子旁边有几把椅子？", "py": "Zhuōzi pángbiān yǒu jǐ bǎ yǐzi?", "en": "How many chairs are next to the table?"},
                {"speaker": "Tao", "zh": "有两把椅子，那边还有一台电视。", "py": "Yǒu liǎng bǎ yǐzi, nàbiān hái yǒu yì tái diànshì.", "en": "There are two chairs, and over there is a TV too."},
            ],
            "question": "Why doesn't Tao need lights during the day?",
            "choices": ["The door is open", "The window is very big", "The TV is bright", "He is out working"],
            "answer_idx": 1,
        },
        "lesson_plan": [
            {"id": "u28-vocab", "kind": "vocab", "title": "Furniture & Home Vocab", "subtitle": "6 everyday room items", "est_minutes": 4},
            {"id": "u28-grammar", "kind": "grammar", "title": "Place + 有 & Measure Words", "subtitle": "Describing rooms with 张 and 把", "est_minutes": 4},
            {"id": "u28-dialogue", "kind": "dialogue", "title": "Inside the New Apartment", "subtitle": "Touring a friend's room", "est_minutes": 4},
            {"id": "u28-quiz", "kind": "quiz", "title": "Unit Mastery Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 4},
        ],
    },
    {
        "id": 29,
        "title": "Unit 29 · Abilities, Permissions & Opinions",
        "subtitle": "Express skills, permission, advice, and what you think",
        "level": "HSK 2",
        "est_minutes": 16,
        "objectives": [
            "Distinguish 会 (learned skill), 能 (physical/circumstantial ability), and 可以 (permission)",
            "Give gentle advice with 应该 (should)",
            "Share opinions and knowledge with 觉得 and 知道",
        ],
        "outcome": "State what you can do, ask for permission, give advice, and share simple opinions.",
        "grammar": [
            {
                "id": "u29_g1",
                "title": "会 vs. 能 vs. 可以",
                "pattern": "Subject + 会 / 能 / 可以 + Verb",
                "explanation": "Use 会 (huì) for learned skills (like cooking or speaking Chinese), 能 (néng) for physical/practical ability right now, and 可以 (kěyǐ) for permission.",
                "examples": [
                    {"zh": "我会说一点儿中文。", "py": "Wǒ huì shuō yìdiǎnr Zhōngwén.", "en": "I can speak a little Chinese (learned skill)."},
                    {"zh": "这里可以拍照吗？", "py": "Zhèlǐ kěyǐ pāizhào ma?", "en": "May I take photos here (permission)?"},
                ],
                "common_mistake": "Using 会 when asking permission ('Can I sit here?' is 可以坐这里吗, not 会坐).",
            },
            {
                "id": "u29_g2",
                "title": "Opinions & Advice: 觉得 and 应该",
                "pattern": "我觉得 + Clause / 你应该 + Verb",
                "explanation": "我觉得 (I feel/think) introduces personal opinions softly. 应该 (should) expresses what is reasonable or advisable.",
                "examples": [
                    {"zh": "我觉得这个菜很好吃。", "py": "Wǒ juéde zhège cài hěn hǎochī.", "en": "I think this dish is delicious."},
                    {"zh": "太晚了，你应该睡觉了。", "py": "Tài wǎn le, nǐ yīnggāi shuìjiào le.", "en": "It's too late, you should go to sleep."},
                ],
                "common_mistake": "Do not confuse 知道 (know a fact) with 认识 (know a person or recognize a character).",
            },
        ],
        "dialogue": {
            "title": "Asking for Study Advice",
            "context": "Lin asks her friend how to improve her spoken Chinese.",
            "lines": [
                {"speaker": "Lin", "zh": "你知道怎么把中文学得更好吗？", "py": "Nǐ zhīdào zěnme bǎ Zhōngwén xué de gèng hǎo ma?", "en": "Do you know how to learn Chinese even better?"},
                {"speaker": "Friend", "zh": "我觉得你应该每天说十分钟。", "py": "Wǒ juéde nǐ yīnggāi měitiān shuō shí fēnzhōng.", "en": "I think you should speak for ten minutes every day."},
                {"speaker": "Lin", "zh": "我可以经常给你打电话练习吗？", "py": "Wǒ kěyǐ jīngcháng gěi nǐ dǎ diànhuà liànxí ma?", "en": "May I call you often to practice?"},
                {"speaker": "Friend", "zh": "当然能！你很快就会说得很好。", "py": "Dāngrán néng! Nǐ hěn kuài jiù huì shuō de hěn hǎo.", "en": "Of course you can! You'll speak very well soon."},
            ],
            "question": "How long does the friend suggest speaking every day?",
            "choices": ["Five minutes", "Ten minutes", "Thirty minutes", "One hour"],
            "answer_idx": 1,
        },
        "lesson_plan": [
            {"id": "u29-vocab", "kind": "vocab", "title": "Modal Verbs & Opinions", "subtitle": "6 essential HSK 2 verbs", "est_minutes": 4},
            {"id": "u29-grammar", "kind": "grammar", "title": "会, 能, 可以 & 应该", "subtitle": "Skills, permission & advice", "est_minutes": 4},
            {"id": "u29-dialogue", "kind": "dialogue", "title": "Asking for Study Advice", "subtitle": "Practicing Chinese together", "est_minutes": 4},
            {"id": "u29-quiz", "kind": "quiz", "title": "Unit Mastery Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 4},
        ],
    },
    {
        "id": 30,
        "title": "Unit 30 · Stories, Culture & Milestones",
        "subtitle": "Talk about stories, holidays, gifts, and send warm wishes",
        "level": "HSK 2",
        "est_minutes": 16,
        "objectives": [
            "Talk about reading stories (故事) and learning culture (文化)",
            "Wish friends well on holidays (节日) using 祝你…快乐",
            "Wrap up HSK 2 core milestones with natural celebratory phrases",
        ],
        "outcome": "Discuss stories and traditions, give gifts, and send polite holiday wishes.",
        "grammar": [
            {
                "id": "u30_g1",
                "title": "Sending wishes with 祝",
                "pattern": "祝你 + Event/Holiday + 快乐！",
                "explanation": "祝 (zhù) means 'to wish'. It is the standard polite pattern for birthdays, New Year, and festivals.",
                "examples": [
                    {"zh": "祝你生日快乐！", "py": "Zhù nǐ shēngrì kuàilè!", "en": "Happy birthday to you!"},
                    {"zh": "祝大家节日快乐！", "py": "Zhù dàjiā jiérì kuàilè!", "en": "Happy holidays to everyone!"},
                ],
                "common_mistake": "Use 快乐 for holidays and blessings, while 高兴 describes a personal feeling right now.",
            },
            {
                "id": "u30_g2",
                "title": "Talking about gifts: 送给",
                "pattern": "Subject + 送给 + Person + Gift",
                "explanation": "To say you give a gift to someone, use 送 (sòng, to gift) paired with 给 (gěi, to) before the recipient.",
                "examples": [
                    {"zh": "我送给朋友一个礼物。", "py": "Wǒ sòng gěi péngyou yí ge lǐwù.", "en": "I gave my friend a gift."},
                    {"zh": "他送给我一本故事书。", "py": "Tā sòng gěi wǒ yì běn gùshishū.", "en": "He gave me a storybook."},
                ],
                "common_mistake": "For general giving (handing something over) use 给; for presents use 送 or 送给.",
            },
        ],
        "dialogue": {
            "title": "A Holiday Gift",
            "context": "Lin gives Chen a Chinese storybook for a holiday.",
            "lines": [
                {"speaker": "Lin", "zh": "节日快乐！这是送给你的礼物。", "py": "Jiérì kuàilè! Zhè shì sòng gěi nǐ de lǐwù.", "en": "Happy holidays! This is a gift for you."},
                {"speaker": "Chen", "zh": "哇，是一本中国故事书！谢谢你！", "py": "Wā, shì yì běn Zhōngguó gùshishū! Xièxie nǐ!", "en": "Wow, it's a Chinese storybook! Thank you!"},
                {"speaker": "Lin", "zh": "你喜欢了解中国文化吗？", "py": "Nǐ xǐhuan liǎojiě Zhōngguó wénhuà ma?", "en": "Do you like learning about Chinese culture?"},
                {"speaker": "Chen", "zh": "很喜欢！祝你每天都快乐。", "py": "Hěn xǐhuan! Zhù nǐ měitiān dōu kuàilè.", "en": "I love it! Wishing you happiness every day."},
            ],
            "question": "What gift does Lin give to Chen?",
            "choices": ["A cup of tea", "A Chinese storybook", "A new shirt", "A phone"],
            "answer_idx": 1,
        },
        "lesson_plan": [
            {"id": "u30-vocab", "kind": "vocab", "title": "Culture & Wishes Vocab", "subtitle": "6 words for stories & holidays", "est_minutes": 4},
            {"id": "u30-grammar", "kind": "grammar", "title": "祝 & 送给", "subtitle": "Warm wishes and gift-giving", "est_minutes": 4},
            {"id": "u30-dialogue", "kind": "dialogue", "title": "A Holiday Gift", "subtitle": "Sharing stories & wishes", "est_minutes": 4},
            {"id": "u30-quiz", "kind": "quiz", "title": "Unit 30 Milestone Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 4},
        ],
    },
]

# Fix the one draft note inside u28_g1 example 2 so it is clean Mandarin
UNITS[3]["grammar"][0]["examples"][1] = {
    "zh": "桌子旁边有两把椅子。",
    "py": "Zhuōzi pángbiān yǒu liǎng bǎ yǐzi.",
    "en": "Next to the table there are two chairs.",
}

ITEMS = [
    # Unit 25 (from Gemini Web test, with naturalness fix on u25_lanse)
    ("u25_hongse", 25, "红色", "hóng sè", [2, 4], "red", "她喜欢红色的苹果。", "Tā xǐhuan hóngsè de píngguǒ.", "She likes red apples.", "noun / adjective", "Add 的 before a noun: 红色的衣服 (red clothes)."),
    ("u25_baise", 25, "白色", "bái sè", [2, 4], "white", "这件白色的衬衫很干净。", "Zhè jiàn báisè de chènshān hěn gānjìng.", "This white shirt is very clean.", "noun / adjective", "色 (sè) turns single-character colors into two-syllable words."),
    ("u25_heise", 25, "黑色", "hēi sè", [1, 4], "black", "他买了一条黑色的裤子。", "Tā mǎi le yì tiáo hēisè de kùzi.", "He bought a pair of black pants.", "noun / adjective", "Commonly used for shoes, pants, and formal clothes."),
    ("u25_lanse", 25, "蓝色", "lán sè", [2, 4], "blue", "今天的天空是蓝色的。", "Jīntiān de tiānkōng shì lánsè de.", "Today's sky is blue.", "noun / adjective", "Pair with 是...的 when stating what color something is."),
    ("u25_chuan", 25, "穿", "chuān", [1], "to wear; to put on", "今天很冷，你多穿点衣服。", "Jīntiān hěn lěng, nǐ duō chuān diǎn yīfu.", "It's cold today, put on some more clothes.", "verb", "Used for clothes, shoes, and socks (not hats or glasses)."),
    ("u25_kuzi", 25, "裤子", "kù zi", [4, 5], "pants; trousers", "这条裤子太长了，不合适。", "Zhè tiáo kùzi tài cháng le, bù héshì.", "These pants are too long, they don't fit.", "noun", "Uses the measure word 条 (tiáo), never 个."),
    # Unit 26 (from Gemini Web test, with neutral-tone guo fix on u26_ci)
    ("u26_meitian", 26, "每天", "měi tiān", [3, 1], "every day", "我每天早上七点起床。", "Wǒ měitiān zǎoshang qī diǎn qǐchuáng.", "I get up at seven every morning.", "noun / adverb", "Often paired with 都 (dōu) before the verb for emphasis."),
    ("u26_jingchang", 26, "经常", "jīng cháng", [1, 2], "often; frequently", "我们经常一起去喝茶。", "Wǒmen jīngcháng yìqǐ qù hē chá.", "We often go drink tea together.", "adverb", "Place directly before the verb phrase, never at the end."),
    ("u26_youshihou", 26, "有时候", "yǒu shí hou", [3, 2, 5], "sometimes", "有时候我晚上在家看电影。", "Yǒushíhou wǒ wǎnshang zài jiā kàn diànyǐng.", "Sometimes I watch movies at home at night.", "adverb", "Can be shortened to 有时 (yǒushí) in slightly more formal speech."),
    ("u26_xingqi", 26, "星期", "xīng qī", [1, 1], "week", "这个星期我很忙，没有时间休息。", "Zhège xīngqī wǒ hěn máng, méiyǒu shíjiān xiūxi.", "I am very busy this week and don't have time to rest.", "noun", "Takes 个: 一个星期 (one week), 每个星期 (every week)."),
    ("u26_ci", 26, "次", "cì", [4], "time (occurrence)", "我去过中国一次。", "Wǒ qù guo Zhōngguó yí cì.", "I have been to China once.", "measure word", "Follows the verb to count how many times an action happens."),
    ("u26_shijian", 26, "时间", "shí jiān", [2, 1], "time (available/duration)", "你明天下午有时间吗？", "Nǐ míngtiān xiàwǔ yǒu shíjiān ma?", "Do you have time tomorrow afternoon?", "noun", "Available time or duration, not clock time (which uses 点)."),
    # Unit 27
    ("u27_wen", 27, "问", "wèn", [4], "to ask", "你可以问老师这个问题。", "Nǐ kěyǐ wèn lǎoshī zhège wèntí.", "You can ask the teacher this question.", "verb", "请问 (qǐngwèn) means 'excuse me, may I ask...'."),
    ("u27_gaosu", 27, "告诉", "gào su", [4, 5], "to tell; to let know", "请告诉我你的名字。", "Qǐng gàosu wǒ nǐ de míngzi.", "Please tell me your name.", "verb", "Never add 给 after 告诉 — say 告诉我 directly."),
    ("u27_zhao", 27, "找", "zhǎo", [3], "to look for; to find", "我在找我的手机。", "Wǒ zài zhǎo wǒ de shǒujī.", "I am looking for my phone.", "verb", "To say you found it, add 到: 找到了 (zhǎodào le)."),
    ("u27_dong", 27, "懂", "dǒng", [3], "to understand", "我听懂了。", "Wǒ tīng dǒng le.", "I understood (by listening).", "verb", "Often follows 看 (read) or 听 (listen): 看懂, 听懂."),
    ("u27_lu", 27, "路", "lù", [4], "road; way", "这条路很远。", "Zhè tiáo lù hěn yuǎn.", "This road is very long.", "noun", "Uses the measure word 条 (tiáo) like pants and rivers."),
    ("u27_wang", 27, "往", "wǎng", [3], "toward; in the direction of", "一直往前走。", "Yìzhí wǎng qián zǒu.", "Walk straight ahead.", "preposition", "Always goes before the verb phrase: 往左走, 往右走."),
    # Unit 28
    ("u28_zhuozi", 28, "桌子", "zhuō zi", [1, 5], "table; desk", "桌子上有一本书。", "Zhuōzi shang yǒu yì běn shū.", "There is a book on the table.", "noun", "Takes the measure word 张 (zhāng) for flat surfaces."),
    ("u28_yizi", 28, "椅子", "yǐ zi", [3, 5], "chair", "房间里有两把椅子。", "Fángjiān li yǒu liǎng bǎ yǐzi.", "There are two chairs in the room.", "noun", "Takes the measure word 把 (bǎ)."),
    ("u28_chuang", 28, "床", "chuáng", [2], "bed", "这张床很舒服。", "Zhè zhāng chuáng hěn shūfu.", "This bed is very comfortable.", "noun", "Also uses the measure word 张 (zhāng)."),
    ("u28_men_door", 28, "门", "mén", [2], "door; gate", "请关一下门。", "Qǐng guān yíxià mén.", "Please close the door for a moment.", "noun", "开门 = open the door; 关门 = close the door."),
    ("u28_chuanghu", 28, "窗户", "chuāng hu", [1, 5], "window", "打开窗户，房间很热。", "Dǎkāi chuānghu, fángjiān hěn rè.", "Open the window, the room is very hot.", "noun", "Measure word is 扇 (shàn) or 个 in casual speech."),
    ("u28_dianshi", 28, "电视", "diàn shì", [4, 4], "television; TV", "晚上我喜欢看电视。", "Wǎnshang wǒ xǐhuan kàn diànshì.", "At night I like watching TV.", "noun", "Uses the measure word 台 (tái) for appliances/screens."),
    # Unit 29
    ("u29_hui", 29, "会", "huì", [4], "can (learned skill); will", "我会写很多汉字。", "Wǒ huì xiě hěn duō Hànzì.", "I can write many Chinese characters.", "verb", "Used for skills you learn, or for things that will happen."),
    ("u29_neng", 29, "能", "néng", [2], "can (be able to)", "今天我能早点回家。", "Jīntiān wǒ néng zǎodiǎn huíjiā.", "Today I can go home a bit early.", "verb", "Focuses on practical or physical possibility right now."),
    ("u29_keyi", 29, "可以", "kě yǐ", [3, 3], "may; can (permission)", "我可以坐在这里吗？", "Wǒ kěyǐ zuò zài zhèlǐ ma?", "May I sit here?", "verb", "Polite way to ask or grant permission."),
    ("u29_yinggai", 29, "应该", "yīng gāi", [1, 1], "should; ought to", "下雨了，你应该带伞。", "Xiàyǔ le, nǐ yīnggāi dài sǎn.", "It's raining, you should bring an umbrella.", "verb", "Negate with 不应该 (should not)."),
    ("u29_juede", 29, "觉得", "jué de", [2, 5], "to feel; to think", "我觉得学中文很有趣。", "Wǒ juéde xué Zhōngwén hěn yǒuqù.", "I think learning Chinese is very interesting.", "verb", "Soft way to give your personal opinion."),
    ("u29_zhidao", 29, "知道", "zhī dào", [1, 4], "to know (a fact)", "我不知道他的电话。", "Wǒ bù zhīdào tā de diànhuà.", "I don't know his phone number.", "verb", "Negate with 不知道 (don't know), never 没知道."),
    # Unit 30
    ("u30_gushi", 30, "故事", "gù shi", [4, 5], "story", "我喜欢看中国故事。", "Wǒ xǐhuan kàn Zhōngguó gùshi.", "I like reading Chinese stories.", "noun", "讲故事 (jiǎng gùshi) means 'to tell a story'."),
    ("u30_wenhua", 30, "文化", "wén huà", [2, 4], "culture", "中国文化很有意思。", "Zhōngguó wénhuà hěn yǒuyìsi.", "Chinese culture is very interesting.", "noun", "Pairs naturally with 历史 (history) or 语言 (language)."),
    ("u30_jieri", 30, "节日", "jié rì", [2, 4], "festival; holiday", "明天是一个重要的节日。", "Míngtiān shì yí ge zhòngyào de jiérì.", "Tomorrow is an important holiday.", "noun", "节日快乐 = Happy Holidays!"),
    ("u30_liwu", 30, "礼物", "lǐ wù", [3, 4], "gift; present", "这是送给你的礼物。", "Zhè shì sòng gěi nǐ de lǐwù.", "This is a gift for you.", "noun", "Pairs with 送 (to gift) and 收 (to receive)."),
    ("u30_kuaile", 30, "快乐", "kuài lè", [4, 4], "happy; joyful", "祝你生日快乐！", "Zhù nǐ shēngrì kuàilè!", "Happy birthday to you!", "adjective", "Used in wishes and festivals; 高兴 is for immediate mood."),
    ("u30_zhu", 30, "祝", "zhù", [4], "to wish (well)", "祝你学习进步！", "Zhù nǐ xuéxí jìnbù!", "Wishing you progress in your studies!", "verb", "Standard verb for blessings: 祝你 + wish."),
]

# 12 new authentic stroke characters (2 per unit, none already in existing 52)
STROKE_SPECS = [
    ("红", "hóng", "red", "纟", "silk", "Silk radical 纟 on the left, then 工 on the right."),
    ("白", "bái", "white", "白", "white", "Short top drop, box closed with inner line, then bottom bar."),
    ("黑", "hēi", "black", "黑", "black", "Top box with dots, vertical backbone, finish with 灬 four dots."),
    ("穿", "chuān", "wear", "穴", "cave", "Hole radical 穴 over 牙 (tooth): top-to-bottom balance."),
    ("每", "měi", "every", "毋", "mother/do not", "Short slant-bar roof over 母 with a steady middle stroke."),
    ("常", "cháng", "often", "巾", "cloth", "Small cap on top, 口 box in the middle, 巾 cloth at the base."),
    ("问", "wèn", "ask", "门", "gate", "Frame the gate 门 first, then place 口 inside the doorway."),
    ("找", "zhǎo", "look for", "扌", "hand", "Slim hand radical 扌 on left, 戈 spear sweeping down right."),
    ("桌", "zhuō", "table", "木", "wood", "Short top 卜, sun box 日, grounded by a wide 木 base."),
    ("会", "huì", "can / meet", "人", "person", "Wide 人 roof first, then two horizontals and 厶 below."),
    ("能", "néng", "be able", "月", "moon/flesh", "Left column 厶+月, right side two stacked 匕 strokes."),
    ("乐", "lè", "joy / happy", "丿", "slant", "Angled corner, vertical hook center, balanced outer dots."),
]


def fetch_medians(char: str) -> list[list[list[float]]]:
    url = f"https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/{urllib.parse.quote(char)}.json"
    with urllib.request.urlopen(url, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    strokes = []
    for median in data["medians"]:
        pts = []
        for x, y in median:
            sx = round(max(0.0, min(1000.0, x * 1000.0 / 1024.0)), 1)
            sy = round(max(0.0, min(1000.0, (900.0 - y) * 1000.0 / 1024.0)), 1)
            pts.append([sx, sy])
        assert len(pts) >= 2, f"Stroke too short for {char}"
        strokes.append(pts)
    assert strokes, f"No strokes for {char}"
    return strokes


def main() -> None:
    # Check against existing packs to guarantee zero duplicates
    existing_files = [ROOT / "src-tauri" / "content" / "hsk1.json"] + sorted(
        p for p in PACK_DIR.glob("*.json") if p.name != "pack_05_u25_u30.json"
    )
    existing_hz, existing_ids, existing_sc, existing_uid = set(), set(), set(), set()
    for fp in existing_files:
        d = json.loads(fp.read_text(encoding="utf-8"))
        for u in d.get("units", []):
            existing_uid.add(u["id"])
        for it in d.get("items", []):
            existing_hz.add(it["hanzi"])
            existing_ids.add(it["id"])
        for sc in d.get("stroke_chars", []):
            existing_sc.add(sc["hanzi"])

    for u in UNITS:
        assert u["id"] not in existing_uid, f"Duplicate unit id {u['id']}"

    vocab_items = []
    for it in ITEMS:
        item_id, uid, hz, py, tones, en, ex_zh, ex_py, ex_en, pos, note = it
        assert item_id not in existing_ids, f"Duplicate item id {item_id}"
        assert hz not in existing_hz, f"Duplicate hanzi {hz}"
        assert len(tones) == len(py.split()), f"Tone/pinyin mismatch on {item_id}"
        assert all(1 <= t <= 5 for t in tones), f"Bad tone on {item_id}"
        vocab_items.append({
            "id": item_id,
            "unit_id": uid,
            "hanzi": hz,
            "pinyin": py,
            "tones": tones,
            "meaning": en,
            "example_zh": ex_zh,
            "example_py": ex_py,
            "example_en": ex_en,
            "part_of_speech": pos,
            "note": note,
        })

    stroke_chars = []
    for hz, py, en, rad, rad_en, tip in STROKE_SPECS:
        assert hz not in existing_sc, f"Duplicate stroke char {hz}"
        print(f"Fetching stroke medians for {hz}...")
        strokes = fetch_medians(hz)
        stroke_chars.append({
            "hanzi": hz,
            "pinyin": py,
            "meaning": en,
            "strokes": strokes,
            "radical": rad,
            "radical_meaning": rad_en,
            "tip": tip,
        })

    pack = {"units": UNITS, "items": vocab_items, "stroke_chars": stroke_chars}
    PACK_DIR.mkdir(parents=True, exist_ok=True)
    out_path = PACK_DIR / "pack_05_u25_u30.json"
    raw_bytes = (json.dumps(pack, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    out_path.write_bytes(raw_bytes)
    sha256 = hashlib.sha256(raw_bytes).hexdigest()

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    manifest["updated_at"] = "2026-12-26"
    packs = [p for p in manifest.get("packs", []) if p["id"] != "hsk2_pack5"]
    packs.append({
        "id": "hsk2_pack5",
        "title": "HSK 2 Pack 5 · Units 25–30",
        "version": "1.0.0",
        "file": "pack_05_u25_u30.json",
        "url": f"{RAW_BASE}/pack_05_u25_u30.json",
        "sha256": sha256,
        "units": len(UNITS),
        "items": len(vocab_items),
        "stroke_chars": len(stroke_chars),
    })
    manifest["packs"] = packs
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"DONE: {out_path.name} ({len(UNITS)} units, {len(vocab_items)} items, {len(stroke_chars)} strokes, sha256={sha256})")


if __name__ == "__main__":
    main()
