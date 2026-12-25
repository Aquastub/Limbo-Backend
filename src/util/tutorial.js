// Limbo: the tutorial is each player's choice. The Onboarding quests are the homebase's (name the home
// base, build the hero building, recruit a hero), the first outpost's storm shield defense and the one after it.
const ProfileModel = require("../model/profile");
const ProfileWrapper = require("./ProfileWrapper");
const quests = require("./quests");
const { generateAttributes } = require("./gameData");

const kOnboarding = ["Quest.homebaseonboarding", "Quest.outpostquest_t1_l1", "Quest.homebaseonboardingafteroutpost"];

const kHeroes = [
    { templateId: "Hero.class_commando", name: "Sam \"Ace\" Torres", gender: 1 },
    { templateId: "Hero.class_constructor", name: "Maya \"Rivet\" Brooks", gender: 2 },
    { templateId: "Hero.class_ninja", name: "Ken \"Shade\" Ito", gender: 1 },
    { templateId: "Hero.class_outlander", name: "Rae \"Scout\" Lin", gender: 2 },
];

const g_skip = new Map();

function clientIp(req) {
    return (req.socket.remoteAddress || "").replace(/^::ffff:/, "");
}

function setChoice(req, skip) {
    g_skip.set(clientIp(req), skip);
}

function inTutorial(profile) {
    return Object.values(profile.items).some((item) =>
        kOnboarding.includes(String(item.templateId).toLowerCase().replace(/^quest\./, "Quest.")) &&
        item.attributes.quest_state !== "Claimed");
}

function claimTutorialQuest(profile, templateId) {
    const wrapper = new ProfileWrapper(profile);
    const found = wrapper.findTemplateId(templateId);
    if (!found || found.value.attributes.quest_state === "Claimed") return;

    if (found.value.attributes.quest_state !== "Completed")
        quests.completeQuest(profile, templateId);
    quests.claimQuestRewards(profile, found.key);
}

function skip(profile, username) {
    const wrapper = new ProfileWrapper(profile);
    for (const templateId of kOnboarding) claimTutorialQuest(profile, templateId);

    const stats = profile.stats.attributes;
    if (!stats.homebase || !stats.homebase.townName)
        wrapper.updateStat("homebase", { townName: `${username}'s Base`, flagPattern: 0, flagColor: 0 });

    let commando = null;
    for (const hero of kHeroes) {
        const have = wrapper.findTemplateId(hero.templateId);
        if (have) {
            if (hero.templateId === "Hero.class_commando") commando = have.key;
            continue;
        }
        const attributes = generateAttributes(hero.templateId);
        Object.assign(attributes, { hero_name: hero.name, gender: hero.gender, mode_loadouts: [] });
        const key = wrapper.addItem({ templateId: hero.templateId, attributes, quantity: 1 });
        if (hero.templateId === "Hero.class_commando") commando = key;
    }
    if (!profile.items[stats.defaultHeroId] && commando) wrapper.updateStat("defaultHeroId", commando);

    const gameplay = Array.isArray(stats.gameplay_stats) ? stats.gameplay_stats.slice() : [];
    for (const [statName, statValue] of [["homebase_personalized", 1], ["homebase_builtbuilding", 1], ["homebase_recruitedhero", kHeroes.length]])
        if (!gameplay.some((s) => s.statName === statName)) gameplay.push({ statName, statValue });
    wrapper.updateStat("gameplay_stats", gameplay);
}

async function applyChoice(req, user) {
    if (g_skip.get(clientIp(req)) !== true) return;
    const profile = await ProfileModel.findOne({ accountId: user.accountId, profileId: "profile0" });
    if (!profile || !inTutorial(profile)) return;
    skip(profile, user.username);
    profile.rvn += 1;
    await profile.save();
    console.log(`[Limbo] ${user.username} skipped the tutorial (the homebase and the first outpost)`);
}

module.exports = { setChoice, applyChoice, skip };
