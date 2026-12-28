#!/usr/bin/env python3
"""Builds content/packs/pack_06_u31_u36.json (Units 31-36, HSK 3) and updates content/manifest.json.

Fetches authentic stroke medians from hanzi-writer-data (Make Me a Hanzi)
and transforms them into Hanzi Studio's 0..1000 top-down SVG coordinate space.
"""
from __future__ import annotations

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
        "id": 31,
        "title": "Unit 31 · Nature & Environment",
        "subtitle": "Describe trees, rivers, mountains, and outdoor landscapes",
        "level": "HSK 3",
        "est_minutes": 18,
        "objectives": [
            "Name common natural features such as trees, flowers, grass, rivers, and mountains",
            "Use measure words 棵 (trees), 朵 (flowers), and 条 (rivers)",
            "Describe scenery and outdoor environments with clear adjective clauses",
        ],
        "outcome": "Describe parks, hiking trails, and natural landscapes in everyday Mandarin.",
        "grammar": [
            {
                "id": "u31_g1",
                "title": "Nature measure words: 棵, 朵, 条, and 座",
                "pattern": "Number + 棵 (tree) / 朵 (flower) / 条 (river) / 座 (mountain) + Noun",
                "explanation": "Chinese pairs natural objects with shape-based measure words: 棵 (kē) for rooted plants/trees, 朵 (duǒ) for flowers and clouds, 条 (tiáo) for winding rivers, and 座 (zuò) for large mountains.",
                "examples": [
                    {"zh": "房子旁边有一棵大树。", "py": "Fángzi pángbiān yǒu yì kē dà shù.", "en": "There is a big tree next to the house."},
                    {"zh": "这条河的水很干净。", "py": "Zhè tiáo hé de shuǐ hěn gānjìng.", "en": "The water in this river is very clean."},
                ],
                "common_mistake": "Using 个 for trees, rivers, and mountains instead of their natural measure words.",
            },
            {
                "id": "u31_g2",
                "title": "Existential scenery with 地方 + 有 / 很多",
                "pattern": "Location + 有 + Quantity + Object",
                "explanation": "To paint a scene in Mandarin, start with the place (山上, 河边, 森林里), followed by 有 and what exists there.",
                "examples": [
                    {"zh": "春天山上开了很多花。", "py": "Chūntiān shān shang kāi le hěn duō huā.", "en": "Many flowers bloom on the mountain in spring."},
                    {"zh": "森林里有很多很高的树。", "py": "Sēnlín lǐ yǒu hěn duō hěn gāo de shù.", "en": "There are many tall trees in the forest."},
                ],
                "common_mistake": "Putting the location at the end of the sentence like English ('There are trees in the forest').",
            },
        ],
        "dialogue": {
            "title": "Hiking in the Hills",
            "context": "Lin and Wei stop beside a river during a weekend hike outside the city.",
            "lines": [
                {"speaker": "Lin", "zh": "你看，这座山上的森林真美！", "py": "Nǐ kàn, zhè zuò shān shang de sēnlín zhēn měi!", "en": "Look, the forest on this mountain is really beautiful!"},
                {"speaker": "Wei", "zh": "是啊，河边的草和花也很新鲜。", "py": "Shì a, hébiān de cǎo hé huā yě hěn xīnxiān.", "en": "Yes, the grass and flowers by the river are so fresh too."},
                {"speaker": "Lin", "zh": "我们在这棵大树下面休息一会儿吧。", "py": "Wǒmen zài zhè kē dà shù xiàmiàn xiūxi yíhuìr ba.", "en": "Let's rest for a bit under this big tree."},
                {"speaker": "Wei", "zh": "好啊，这里又安静又凉快。", "py": "Hǎo a, zhèlǐ yòu ānjìng yòu liángkuai.", "en": "Sounds good, it's both quiet and cool here."},
            ],
            "question": "Where do Lin and Wei decide to rest?",
            "choices": ["Under a big tree", "Inside a cafe", "By the parking lot", "On top of the mountain"],
            "answer_idx": 0,
        },
        "lesson_plan": [
            {"id": "u31-vocab", "kind": "vocab", "title": "Nature & Landscape Vocab", "subtitle": "6 new HSK 3 nature words", "est_minutes": 4},
            {"id": "u31-grammar", "kind": "grammar", "title": "Nature Measure Words", "subtitle": "棵, 朵, 条, and scene order", "est_minutes": 5},
            {"id": "u31-dialogue", "kind": "dialogue", "title": "Hiking in the Hills", "subtitle": "4-line conversation & comprehension", "est_minutes": 4},
            {"id": "u31-quiz", "kind": "quiz", "title": "Unit Mastery Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 5},
        ],
    },
    {
        "id": 32,
        "title": "Unit 32 · Technology & Digital Life",
        "subtitle": "Talk about apps, networks, passwords, emails, and photos",
        "level": "HSK 3",
        "est_minutes": 18,
        "objectives": [
            "Discuss everyday software, Wi-Fi/networks, passwords, and email",
            "Use 把 to handle digital actions like sending emails or changing passwords",
            "Express capability and glitches clearly when troubleshooting devices",
        ],
        "outcome": "Handle common digital tasks like sharing photos, logging in, and sending emails in Chinese.",
        "grammar": [
            {
                "id": "u32_g1",
                "title": "Handling digital actions with 把",
                "pattern": "Subject + 把 + Object + Verb + Result",
                "explanation": "Use 把 (bǎ) when you act directly on a specific digital item — such as sending a photo, saving a file, or changing a password — and want to highlight the resulting state.",
                "examples": [
                    {"zh": "请把照片发给我。", "py": "Qǐng bǎ zhàopiàn fā gěi wǒ.", "en": "Please send the photo to me."},
                    {"zh": "他把密码忘了。", "py": "Tā bǎ mìmǎ wàng le.", "en": "He forgot the password."},
                ],
                "common_mistake": "Leaving the verb bare after 把 without a result or recipient (avoid 把照片发).",
            },
            {
                "id": "u32_g2",
                "title": "Describing results with Verb + 不了 / 得上",
                "pattern": "Verb + 得/不 + Result (连不上, 打不开)",
                "explanation": "Potential complements tell whether a tech action can succeed right now: 打不开 (can't open), 连不上 (can't connect).",
                "examples": [
                    {"zh": "这个网页我打不开。", "py": "Zhè ge wǎngyè wǒ dǎ bu kāi.", "en": "I can't open this webpage."},
                    {"zh": "网络好像有点慢。", "py": "Wǎngluò hǎoxiàng yǒudiǎn màn.", "en": "The internet seems a bit slow."},
                ],
                "common_mistake": "Saying 不能打开 when describing a sudden inability — 打不开 sounds much more natural.",
            },
        ],
        "dialogue": {
            "title": "Logging into the App",
            "context": "Mei helps her brother send an email after installing a new app.",
            "lines": [
                {"speaker": "Brother", "zh": "这个新软件怎么打不开？", "py": "Zhè ge xīn ruǎnjiàn zěnme dǎ bu kāi?", "en": "Why won't this new software open?"},
                {"speaker": "Mei", "zh": "可能网络有问题，你输入密码了吗？", "py": "Kěnéng wǎngluò yǒu wèntí, nǐ shūrù mìmǎ le ma?", "en": "Maybe there's a network issue; did you enter the password?"},
                {"speaker": "Brother", "zh": "输了！对了，我刚才给你发了邮件。", "py": "Shū le! Duìle, wǒ gāngcái gěi nǐ fā le yóujiàn.", "en": "I did! By the way, I just sent you an email."},
                {"speaker": "Mei", "zh": "收到了，照片拍得真清楚！", "py": "Shōudào le, zhàopiàn pāi de zhēn qīngchu!", "en": "Got it, the photo came out super clear!"},
            ],
            "question": "What did Mei's brother just send her?",
            "choices": ["An email with a photo", "A new password", "A webpage link", "A voice note"],
            "answer_idx": 0,
        },
        "lesson_plan": [
            {"id": "u32-vocab", "kind": "vocab", "title": "Digital Life Vocab", "subtitle": "6 new HSK 3 tech words", "est_minutes": 4},
            {"id": "u32-grammar", "kind": "grammar", "title": "把 & Potential Complements", "subtitle": "Sending, saving & troubleshooting", "est_minutes": 5},
            {"id": "u32-dialogue", "kind": "dialogue", "title": "Logging into the App", "subtitle": "4-line conversation & comprehension", "est_minutes": 4},
            {"id": "u32-quiz", "kind": "quiz", "title": "Unit Mastery Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 5},
        ],
    },
    {
        "id": 33,
        "title": "Unit 33 · Education & Exams",
        "subtitle": "Talk about homework, exams, grades, university, and improvement",
        "level": "HSK 3",
        "est_minutes": 18,
        "objectives": [
            "Discuss tests, grades, homework, graduation, and university life",
            "Use 越来越 + adjective to describe gradual improvement",
            "Describe completed academic milestones with 以后 and 了",
        ],
        "outcome": "Talk confidently about your studies, exam preparation, and progress over time.",
        "grammar": [
            {
                "id": "u33_g1",
                "title": "Gradual change with 越来越 + Adjective",
                "pattern": "Subject + 越来越 + Adjective / Mental Verb",
                "explanation": "越来越 (yuè lái yuè) means 'more and more' or 'increasingly'. Do not add 很 before the adjective after 越来越.",
                "examples": [
                    {"zh": "她的中文水平越来越高。", "py": "Tā de Zhōngwén shuǐpíng yuè lái yuè gāo.", "en": "Her Chinese level is getting higher and higher."},
                    {"zh": "考试越来越近了。", "py": "Kǎoshì yuè lái yuè jìn le.", "en": "The exam is getting closer and closer."},
                ],
                "common_mistake": "Saying 越来越很高 — omit 很 after 越来越.",
            },
            {
                "id": "u33_g2",
                "title": "Separable verb 毕业 (bìyè)",
                "pattern": "从 + School + 毕业",
                "explanation": "毕业 (to graduate) cannot take a direct school object after it. Use 从 (from) before the school name instead.",
                "examples": [
                    {"zh": "我明年从大学毕业。", "py": "Wǒ míngnián cóng dàxué bìyè.", "en": "I graduate from university next year."},
                    {"zh": "他已经毕业两年了。", "py": "Tā yǐjīng bìyè liǎng nián le.", "en": "He has already graduated for two years."},
                ],
                "common_mistake": "Saying 毕业大学 instead of 从大学毕业.",
            },
        ],
        "dialogue": {
            "title": "After the Exam",
            "context": "Two classmates talk about their test results and homework.",
            "lines": [
                {"speaker": "Tao", "zh": "这次考试你觉得难不难？", "py": "Zhè cì kǎoshì nǐ juéde nán bu nán?", "en": "Did you think this exam was hard?"},
                {"speaker": "An", "zh": "有点难，不过我的成绩比上次提高了。", "py": "Yǒudiǎn nán, búguò wǒ de chéngjì bǐ shàng cì tígāo le.", "en": "A bit hard, though my grade improved compared to last time."},
                {"speaker": "Tao", "zh": "太好了！今天还有很多作业吗？", "py": "Tài hǎo le! Jīntiān hái yǒu hěn duō zuòyè ma?", "en": "Awesome! Is there still a lot of homework today?"},
                {"speaker": "An", "zh": "不多，做完作业我们就准备毕业的事吧。", "py": "Bù duō, zuò wán zuòyè wǒmen jiù zhǔnbèi bìyè de shì ba.", "en": "Not much; after finishing homework let's prepare for graduation."},
            ],
            "question": "How did An's exam grade compare to last time?",
            "choices": ["It improved", "It stayed the same", "It dropped slightly", "She hasn't received it"],
            "answer_idx": 0,
        },
        "lesson_plan": [
            {"id": "u33-vocab", "kind": "vocab", "title": "Study & Exam Vocab", "subtitle": "6 new HSK 3 education words", "est_minutes": 4},
            {"id": "u33-grammar", "kind": "grammar", "title": "越来越 & 从…毕业", "subtitle": "Tracking progress and milestones", "est_minutes": 5},
            {"id": "u33-dialogue", "kind": "dialogue", "title": "After the Exam", "subtitle": "4-line conversation & comprehension", "est_minutes": 4},
            {"id": "u33-quiz", "kind": "quiz", "title": "Unit Mastery Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 5},
        ],
    },
    {
        "id": 34,
        "title": "Unit 34 · Housing & Neighborhood",
        "subtitle": "Describe apartments, neighbors, noise levels, elevators, and moving",
        "level": "HSK 3",
        "est_minutes": 18,
        "objectives": [
            "Talk about moving house, neighbors, kitchens, and elevators",
            "Contrast quiet and lively places using 又…又… and 一边…一边…",
            "Give simple impressions about where you live",
        ],
        "outcome": "Describe your home, building amenities, and neighborhood atmosphere naturally.",
        "grammar": [
            {
                "id": "u34_g1",
                "title": "Combining two qualities with 又…又…",
                "pattern": "Subject + 又 + Adj 1 + 又 + Adj 2",
                "explanation": "Use 又…又… (yòu… yòu…) to link two adjectives describing the same subject at the same time — usually both positive or both negative.",
                "examples": [
                    {"zh": "我的新家又安静又干净。", "py": "Wǒ de xīn jiā yòu ānjìng yòu gānjìng.", "en": "My new home is both quiet and clean."},
                    {"zh": "这个厨房又大又亮。", "py": "Zhè ge chúfáng yòu dà yòu liàng.", "en": "This kitchen is both big and bright."},
                ],
                "common_mistake": "Mixing opposite tones like 又安静又热闹 — use 但是 instead for contrast.",
            },
            {
                "id": "u34_g2",
                "title": "Describing building features with 没有 / 有 + Noun",
                "pattern": "Place + 有/没有 + Facility (电梯, 厨房)",
                "explanation": "When touring an apartment, pair the floor/building directly with 有 or 没有 to describe what facilities it includes.",
                "examples": [
                    {"zh": "这栋楼没有电梯。", "py": "Zhè dòng lóu méiyǒu diàntī.", "en": "This building doesn't have an elevator."},
                    {"zh": "周末这条街很热闹。", "py": "Zhōumò zhè tiáo jiē hěn rènào.", "en": "This street is very lively on weekends."},
                ],
                "common_mistake": "Using 不有 instead of 没有 when negating existence.",
            },
        ],
        "dialogue": {
            "title": "Moving into a New Apartment",
            "context": "Lin welcomes her friend Sara after moving to a new neighborhood.",
            "lines": [
                {"speaker": "Sara", "zh": "你搬家以后住得习惯吗？", "py": "Nǐ bānjiā yǐhòu zhù de xíguàn ma?", "en": "Are you used to living here after moving?"},
                {"speaker": "Lin", "zh": "很习惯！邻居很热情，楼里也有电梯。", "py": "Hěn xíguàn! Línjū hěn rèqíng, lóu lǐ yě yǒu diàntī.", "en": "Very much! The neighbors are friendly, and the building has an elevator too."},
                {"speaker": "Sara", "zh": "晚上吵不吵？", "py": "Wǎnshang chǎo bu chǎo?", "en": "Is it noisy at night?"},
                {"speaker": "Lin", "zh": "一点儿也不吵，比以前安静多了。", "py": "Yìdiǎnr yě bù chǎo, bǐ yǐqián ānjìng duō le.", "en": "Not noisy at all — much quieter than before."},
            ],
            "question": "What does Lin say about her new apartment at night?",
            "choices": ["It's not noisy at all", "The elevator is loud", "It's too far from the kitchen", "The street is crowded"],
            "answer_idx": 0,
        },
        "lesson_plan": [
            {"id": "u34-vocab", "kind": "vocab", "title": "Home & Neighborhood Vocab", "subtitle": "6 new HSK 3 housing words", "est_minutes": 4},
            {"id": "u34-grammar", "kind": "grammar", "title": "又…又… & Existence", "subtitle": "Describing apartments & facilities", "est_minutes": 5},
            {"id": "u34-dialogue", "kind": "dialogue", "title": "Moving In", "subtitle": "4-line conversation & comprehension", "est_minutes": 4},
            {"id": "u34-quiz", "kind": "quiz", "title": "Unit Mastery Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 5},
        ],
    },
    {
        "id": 35,
        "title": "Unit 35 · Travel & History",
        "subtitle": "Prepare passports, luggage, guided sights, and local history",
        "level": "HSK 3",
        "est_minutes": 18,
        "objectives": [
            "Talk about passports, luggage, scenic spots, tour guides, and history",
            "Use 先…然后… to sequence travel steps clearly",
            "Express personal habits and cultural observations with 习惯",
        ],
        "outcome": "Plan an international trip and discuss famous places, history, and local customs.",
        "grammar": [
            {
                "id": "u35_g1",
                "title": "Sequencing steps with 先…然后…",
                "pattern": "先 + Action 1，然后 + Action 2",
                "explanation": "Use 先 (xiān, first) and 然后 (ránhòu, then) to organize itineraries, check-in steps, or sightseeing plans cleanly.",
                "examples": [
                    {"zh": "我们先去酒店放行李，然后去看景点。", "py": "Wǒmen xiān qù jiǔdiàn fàng xíngli, ránhòu qù kàn jǐngdiǎn.", "en": "We'll first drop off luggage at the hotel, then go see the sights."},
                    {"zh": "出门前先检查护照。", "py": "Chūmén qián xiān jiǎnchá hùzhào.", "en": "Check your passport first before leaving."},
                ],
                "common_mistake": "Putting 先 before the subject when the subject changes — keep 先 right before the verb inside each clause.",
            },
            {
                "id": "u35_g2",
                "title": "Using 习惯 as both noun and verb",
                "pattern": "习惯 + Noun/Verb (get used to) / 好习惯 (good habit)",
                "explanation": "习惯 (xíguàn) works as a verb meaning 'to be used to' and as a noun meaning 'a habit'.",
                "examples": [
                    {"zh": "你习惯这里的天气了吗？", "py": "Nǐ xíguàn zhèlǐ de tiānqì le ma?", "en": "Are you used to the weather here yet?"},
                    {"zh": "早睡早起是一个好习惯。", "py": "Zǎo shuì zǎo qǐ shì yí ge hǎo xíguàn.", "en": "Sleeping and waking early is a good habit."},
                ],
                "common_mistake": "Adding 的 unnecessarily after 习惯 when using it as a verb.",
            },
        ],
        "dialogue": {
            "title": "Before the Tour",
            "context": "A guide briefs travelers before visiting a historic site.",
            "lines": [
                {"speaker": "Guide", "zh": "大家好，请先拿好自己的护照和行李。", "py": "Dàjiā hǎo, qǐng xiān ná hǎo zìjǐ de hùzhào hé xíngli.", "en": "Hello everyone, please keep your passport and luggage ready first."},
                {"speaker": "Guest", "zh": "导游，我们今天去几个景点？", "py": "Dǎoyóu, wǒmen jīntiān qù jǐ ge jǐngdiǎn?", "en": "Guide, how many scenic spots are we visiting today?"},
                {"speaker": "Guide", "zh": "两个，上午去的地方有很多有意思的历史故事。", "py": "Liǎng ge, shàngwǔ qù de dìfang yǒu hěn duō yǒuyìsi de lìshǐ gùshi.", "en": "Two; the morning stop has many interesting historical stories."},
                {"speaker": "Guest", "zh": "太棒了，我一直很想了解中国历史！", "py": "Tài bàng le, wǒ yìzhí hěn xiǎng liǎojiě Zhōngguó lìshǐ!", "en": "Wonderful, I've always wanted to learn about Chinese history!"},
            ],
            "question": "How many scenic spots will the group visit today?",
            "choices": ["Two", "Three", "Four", "One"],
            "answer_idx": 0,
        },
        "lesson_plan": [
            {"id": "u35-vocab", "kind": "vocab", "title": "Travel & History Vocab", "subtitle": "6 new HSK 3 travel words", "est_minutes": 4},
            {"id": "u35-grammar", "kind": "grammar", "title": "先…然后… & 习惯", "subtitle": "Itineraries & cultural habits", "est_minutes": 5},
            {"id": "u35-dialogue", "kind": "dialogue", "title": "Before the Tour", "subtitle": "4-line conversation & comprehension", "est_minutes": 4},
            {"id": "u35-quiz", "kind": "quiz", "title": "Unit Mastery Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 5},
        ],
    },
    {
        "id": 36,
        "title": "Unit 36 · Opinions, Plans & Reasoning",
        "subtitle": "State viewpoints, make decisions, solve problems, and use 虽然…但是…",
        "level": "HSK 3",
        "est_minutes": 18,
        "objectives": [
            "Share opinions using 认为 and express firm choices with 决定",
            "Connect contrasting ideas naturally with 虽然…但是…",
            "Talk about solving problems and why effort matters",
        ],
        "outcome": "Articulate thoughtful opinions, explain trade-offs, and state plans clearly in Mandarin.",
        "grammar": [
            {
                "id": "u36_g1",
                "title": "Balancing contrast with 虽然…但是…",
                "pattern": "虽然 + Clause A，但是 / 不过 + Clause B",
                "explanation": "Unlike English (where you use 'although' OR 'but', never both), Chinese naturally pairs 虽然 (although) in the first clause with 但是/不过 (but) in the second.",
                "examples": [
                    {"zh": "虽然很难，但是我决定继续努力。", "py": "Suīrán hěn nán, dànshì wǒ juédìng jìxù nǔlì.", "en": "Although it's hard, I've decided to keep working hard."},
                    {"zh": "问题虽然多，但是都能解决。", "py": "Wèntí suīrán duō, dànshì dōu néng jiějué.", "en": "Although there are many problems, all can be solved."},
                ],
                "common_mistake": "Dropping 但是 out of English habit — keeping both makes the sentence feel balanced and natural.",
            },
            {
                "id": "u36_g2",
                "title": "Giving structured opinions with 认为",
                "pattern": "Subject + 认为 + Opinion Clause",
                "explanation": "认为 (rènwéi) is slightly more thoughtful and firm than 觉得 (feel/think), making it great for discussing plans, priorities, and reasons.",
                "examples": [
                    {"zh": "我认为每天练习很重要。", "py": "Wǒ rènwéi měitiān liànxí hěn zhòngyào.", "en": "I think practicing every day is very important."},
                    {"zh": "他认为我们应该先解决这个问题。", "py": "Tā rènwéi wǒmen yīnggāi xiān jiějué zhè ge wèntí.", "en": "He thinks we should solve this problem first."},
                ],
                "common_mistake": "Using 认为 for sensory feelings (like 'I feel cold') — use 觉得 for feelings.",
            },
        ],
        "dialogue": {
            "title": "Choosing Next Steps",
            "context": "Two teammates discuss how to solve a tough project challenge.",
            "lines": [
                {"speaker": "Ke", "zh": "虽然时间有点紧，但是我觉得我们能完成。", "py": "Suīrán shíjiān yǒudiǎn jǐn, dànshì wǒ juéde wǒmen néng wánchéng.", "en": "Although time is tight, I think we can finish."},
                {"speaker": "Yu", "zh": "我也这样认为，最重要的事是先解决这个问题。", "py": "Wǒ yě zhèyàng rènwéi, zuì zhòngyào de shì shì xiān jiějué zhè ge wèntí.", "en": "I think so too; the most important thing is solving this problem first."},
                {"speaker": "Ke", "zh": "那我们决定明天早上九点开始吧。", "py": "Nà wǒmen juédìng míngtiān zǎoshang jiǔ diǎn kāishǐ ba.", "en": "Then let's decide to start at nine tomorrow morning."},
                {"speaker": "Yu", "zh": "好，只要努力，一定没问题！", "py": "Hǎo, zhǐyào nǔlì, yídìng méi wèntí!", "en": "Sure, as long as we put in the effort, there'll be no problem!"},
            ],
            "question": "What do Ke and Yu agree is the most important first step?",
            "choices": ["Solving the main problem first", "Waiting until next week", "Canceling the project", "Hiring a tour guide"],
            "answer_idx": 0,
        },
        "lesson_plan": [
            {"id": "u36-vocab", "kind": "vocab", "title": "Opinions & Plans Vocab", "subtitle": "6 new HSK 3 reasoning words", "est_minutes": 4},
            {"id": "u36-grammar", "kind": "grammar", "title": "虽然…但是… & 认为", "subtitle": "Balanced arguments & decisions", "est_minutes": 5},
            {"id": "u36-dialogue", "kind": "dialogue", "title": "Choosing Next Steps", "subtitle": "4-line conversation & comprehension", "est_minutes": 4},
            {"id": "u36-quiz", "kind": "quiz", "title": "Unit Mastery Quiz", "subtitle": "Mixed review & strokes", "est_minutes": 5},
        ],
    },
]

ITEMS = [
    # Unit 31 · Nature & Environment
    ("u31_shu", 31, "树", "shù", [4], "tree", "路边种了很多绿色的树。", "Lùbiān zhòng le hěn duō lǜsè de shù.", "Many green trees are planted along the road.", "noun", "Measure word: 棵 (kē), e.g., 一棵大树 (a big tree)."),
    ("u31_hua", 31, "花", "huā", [1], "flower", "妈妈买了几朵漂亮的花。", "Māma mǎi le jǐ duǒ piàoliang de huā.", "Mom bought a few pretty flowers.", "noun", "Measure word: 朵 (duǒ). Also means 'to spend' as a verb."),
    ("u31_cao", 31, "草", "cǎo", [3], "grass", "雨后小草变得更绿了。", "Yǔ hòu xiǎo cǎo biàn de gèng lǜ le.", "After the rain, the grass turned even greener.", "noun", "Often seen in 草地 (lawn/grassland)."),
    ("u31_he", 31, "河", "hé", [2], "river", "这条河从城市中间流过。", "Zhè tiáo hé cóng chéngshì zhōngjiān liú guò.", "This river flows through the middle of the city.", "noun", "Measure word: 条 (tiáo) for long winding rivers."),
    ("u31_shan", 31, "山", "shān", [1], "mountain; hill", "周末我们去爬那座山。", "Zhōumò wǒmen qù pá nà zuò shān.", "We're going to climb that mountain this weekend.", "noun", "Measure word: 座 (zuò). Pictograph of three peaks."),
    ("u31_senlin", 31, "森林", "sēn lín", [1, 2], "forest", "森林里的空气非常新鲜。", "Sēnlín lǐ de kōngqì fēicháng xīnxiān.", "The air in the forest is very fresh.", "noun", "Notice the wood radical: 3 trees = 森, 2 trees = 林."),
    # Unit 32 · Technology & Digital Life
    ("u32_ruanjian", 32, "软件", "ruǎn jiàn", [3, 4], "software; app", "这个学习软件非常好用。", "Zhè ge xuéxí ruǎnjiàn fēicháng hǎoyòng.", "This learning app is very easy to use.", "noun", "Literally 'soft component', paired with 硬件 (hardware)."),
    ("u32_mima", 32, "密码", "mì mǎ", [4, 3], "password; PIN", "请不要把密码告诉别人。", "Qǐng búyào bǎ mìmǎ gàosu biérén.", "Please don't tell your password to others.", "noun", "Combines 密 (secret) + 码 (code)."),
    ("u32_wangye", 32, "网页", "wǎng yè", [3, 4], "webpage", "这个网页打不开了。", "Zhè ge wǎngyè dǎ bu kāi le.", "This webpage won't open.", "noun", "Combines 网 (web/net) + 页 (page)."),
    ("u32_wangluo", 32, "网络", "wǎng luò", [3, 4], "network; internet", "酒店的网络速度很快。", "Jiǔdiàn de wǎngluò sùdù hěn kuài.", "The hotel's internet speed is very fast.", "noun", "Used for both Wi-Fi and the wider internet."),
    ("u32_youjian", 32, "邮件", "yóu jiàn", [2, 4], "email; mail", "请查收我刚发的邮件。", "Qǐng cháshōu wǒ gāng fā de yóujiàn.", "Please check the email I just sent.", "noun", "Full term for email: 电子邮件 (diànzǐ yóujiàn)."),
    ("u32_zhaopian", 32, "照片", "zhào piàn", [4, 4], "photo; photograph", "这张旅行照片真好看。", "Zhè zhāng lǚxíng zhàopiàn zhēn hǎokàn.", "This travel photo looks really nice.", "noun", "Measure word: 张 (zhāng) for flat objects like photos."),
    # Unit 33 · Education & Exams
    ("u33_kaoshi", 33, "考试", "kǎo shì", [3, 4], "exam; test", "下周我们有一场中文考试。", "Xià zhōu wǒmen yǒu yì chǎng Zhōngwén kǎoshì.", "We have a Chinese exam next week.", "noun / verb", "Measure word: 场 (chǎng) or 次 (cì)."),
    ("u33_chengji", 33, "成绩", "chéng jì", [2, 4], "grade; score; result", "他这次数学成绩很不错。", "Tā zhè cì shùxué chéngjì hěn búcuò.", "His math score this time is quite good.", "noun", "Used for school grades and performance results."),
    ("u33_zuoye", 33, "作业", "zuò yè", [4, 4], "homework; assignment", "孩子每天晚上写作业。", "Háizi měitiān wǎnshang xiě zuòyè.", "The child does homework every evening.", "noun", "Common verbs: 做作业 / 写作业 (do homework)."),
    ("u33_biye", 33, "毕业", "bì yè", [4, 4], "to graduate", "她去年从北京的大学毕业。", "Tā qùnián cóng Běijīng de dàxué bìyè.", "She graduated from a university in Beijing last year.", "verb", "Always use 从 + school + 毕业."),
    ("u33_daxue", 33, "大学", "dà xué", [4, 2], "university; college", "我哥哥正在读大学。", "Wǒ gēge zhèngzài dú dàxué.", "My older brother is studying at university.", "noun", "Literally 'great learning'. Pair with 上大学 / 读大学."),
    ("u33_tigao", 33, "提高", "tí gāo", [2, 1], "to improve; raise", "多听多说能提高口语。", "Duō tīng duō shuō néng tígāo kǒuyǔ.", "Listening and speaking more can improve spoken Chinese.", "verb", "Works transitively (提高水平) and intransitively (成绩提高了)."),
    # Unit 34 · Housing & Neighborhood
    ("u34_linju", 34, "邻居", "lín jū", [2, 1], "neighbor", "我们的邻居很喜欢养花。", "Wǒmen de línjū hěn xǐhuan yǎng huā.", "Our neighbor really likes growing flowers.", "noun", "Refers to people living next door or in the same building."),
    ("u34_anjing", 34, "安静", "ān jìng", [1, 4], "quiet; peaceful", "图书馆里非常安静。", "Túshūguǎn lǐ fēicháng ānjìng.", "It is very quiet inside the library.", "adjective", "Opposite of 吵 (noisy) or 热闹 (lively/bustling)."),
    ("u34_renao", 34, "热闹", "rè nao", [4, 5], "lively; bustling", "过年的时候街上真热闹。", "Guònián de shíhou jiē shang zhēn rènào.", "The streets are so lively during New Year.", "adjective", "Positive energy — fun, bustling atmosphere."),
    ("u34_dianti", 34, "电梯", "diàn tī", [4, 1], "elevator; lift", "请坐电梯到五楼。", "Qǐng zuò diàntī dào wǔ lóu.", "Please take the elevator to the fifth floor.", "noun", "Literally 'electric ladder'. Verb: 坐电梯."),
    ("u34_banjia", 34, "搬家", "bān jiā", [1, 1], "to move house", "他们下个月打算搬家。", "Tāmen xià ge yuè dǎsuàn bānjiā.", "They plan to move house next month.", "verb", "Separable verb: 搬了一次家 (moved once)."),
    ("u34_chufang", 34, "厨房", "chú fáng", [2, 2], "kitchen", "爸爸正在厨房做晚饭。", "Bàba zhèngzài chúfáng zuò wǎnfàn.", "Dad is cooking dinner in the kitchen right now.", "noun", "Combines 厨 (cook) + 房 (room)."),
    # Unit 35 · Travel & History
    ("u35_huzhao", 35, "护照", "hù zhào", [4, 4], "passport", "出国旅行一定要带护照。", "Chūguó lǚxíng yídìng yào dài hùzhào.", "You must bring your passport when traveling abroad.", "noun", "Measure word: 本 (běn) for booklets."),
    ("u35_xingli", 35, "行李", "xíng li", [2, 5], "luggage; baggage", "这个行李箱有点重。", "Zhè ge xínglixiāng yǒudiǎn zhòng.", "This suitcase is a bit heavy.", "noun", "行李箱 means suitcase; 行李 covers luggage generally."),
    ("u35_jingdian", 35, "景点", "jǐng diǎn", [3, 3], "scenic spot; attraction", "这里有很多有名的景点。", "Zhèlǐ yǒu hěn duō yǒumíng de jǐngdiǎn.", "There are many famous attractions here.", "noun", "Short for 风景点 (scenic point)."),
    ("u35_daoyou", 35, "导游", "dǎo yóu", [3, 2], "tour guide", "导游给我们介绍了历史。", "Dǎoyóu gěi wǒmen jièshào le lìshǐ.", "The tour guide introduced the history to us.", "noun", "Combines 导 (lead/guide) + 游 (travel)."),
    ("u35_lishi", 35, "历史", "lì shǐ", [4, 3], "history", "我对中国历史很感兴趣。", "Wǒ duì Zhōngguó lìshǐ hěn gǎn xìngqù.", "I am very interested in Chinese history.", "noun", "Common pattern: 对…感兴趣 (interested in…)."),
    ("u35_xiguan", 35, "习惯", "xí guàn", [2, 4], "habit; to be used to", "我已经习惯用筷子了。", "Wǒ yǐjīng xíguàn yòng kuàizi le.", "I am already used to using chopsticks.", "noun / verb", "Dual use: 好习惯 (noun) and 习惯这里 (verb)."),
    # Unit 36 · Opinions, Plans & Reasoning
    ("u36_renwei", 36, "认为", "rèn wéi", [4, 2], "to think; to consider", "我认为这个办法很好。", "Wǒ rènwéi zhè ge bànfǎ hěn hǎo.", "I think this method is very good.", "verb", "Stronger, more reasoned opinion than 觉得."),
    ("u36_jueding", 36, "决定", "jué dìng", [2, 4], "to decide; decision", "我决定明年去上海学习。", "Wǒ juédìng míngnián qù Shànghǎi xuéxí.", "I decided to go study in Shanghai next year.", "verb / noun", "Also a noun: 做一个决定 (make a decision)."),
    ("u36_jiejue", 36, "解决", "jiě jué", [3, 2], "to solve; resolve", "我们一起解决这个问题吧。", "Wǒmen yìqǐ jiějué zhè ge wèntí ba.", "Let's solve this problem together.", "verb", "Most common collocation: 解决问题 (solve a problem)."),
    ("u36_nuli", 36, "努力", "nǔ lì", [3, 4], "hardworking; to strive", "他学习中文非常努力。", "Tā xuéxí Zhōngwén fēicháng nǔlì.", "He studies Chinese very hard.", "adj / verb", "Works before verbs (努力学习) or as predicate (很努力)."),
    ("u36_zhongyao", 36, "重要", "zhòng yào", [4, 4], "important", "每天复习单词很重要。", "Měitiān fùxí dāncí hěn zhòngyào.", "Reviewing vocabulary every day is very important.", "adjective", "Often used with 最: 最重要的 (the most important)."),
    ("u36_suiran", 36, "虽然", "suī rán", [1, 2], "although; though", "虽然下雨了，但是我们还是去了。", "Suīrán xiàyǔ le, dànshì wǒmen háishì qù le.", "Although it rained, we still went.", "conjunction", "Typically paired with 但是 or 不过 in the second clause."),
]

STROKE_SPECS = [
    ("树", "shù", "tree", "木", "wood", "Left 木, slim middle 又, finish right 寸 cleanly."),
    ("花", "huā", "flower", "艹", "grass", "Top grass radical 艹 first, then 化 (亻 + 匕) underneath."),
    ("网", "wǎng", "net / web", "冂", "border", "Outer frame first, then draw the two crossed strokes inside."),
    ("件", "jiàn", "item / piece", "亻", "person", "Left 亻 standing tall, then 牛 with final vertical down."),
    ("考", "kǎo", "exam / test", "耂", "old", "Top 耂 with long diagonal sweep, finish bottom curl."),
    ("试", "shì", "try / test", "讠", "speech", "Slim 讠 on left, then 式 keeping the diagonal spear taut."),
    ("安", "ān", "peace / safe", "宀", "roof", "Roof 宀 first, then 女 balanced directly beneath it."),
    ("静", "jìng", "quiet / calm", "青", "green/blue", "Left 青 stacked tight, right 争 with straight vertical hook."),
    ("文", "wén", "text / culture", "文", "script", "Centered top dot, wide horizontal, crossing balanced diagonals."),
    ("化", "huà", "change / -ize", "匕", "spoon", "Standing person 亻 on left, then 匕 sweeping smoothly right."),
    ("努", "nǔ", "strive / effort", "力", "power", "Top 奴 (女+又), then strong 力 centered below."),
    ("力", "lì", "power / strength", "力", "power", "Hooked angled stroke first, then crisp downward diagonal."),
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
    existing_files = [ROOT / "src-tauri" / "content" / "hsk1.json"] + sorted(
        p for p in PACK_DIR.glob("*.json") if p.name != "pack_06_u31_u36.json"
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
    out_path = PACK_DIR / "pack_06_u31_u36.json"
    raw_bytes = (json.dumps(pack, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    out_path.write_bytes(raw_bytes)
    sha256 = hashlib.sha256(raw_bytes).hexdigest()

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    manifest["updated_at"] = "2026-12-28"
    packs = [p for p in manifest.get("packs", []) if p["id"] != "hsk3_pack6"]
    packs.append({
        "id": "hsk3_pack6",
        "title": "HSK 3 Pack 6 · Units 31–36",
        "version": "1.0.0",
        "file": "pack_06_u31_u36.json",
        "url": f"{RAW_BASE}/pack_06_u31_u36.json",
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
