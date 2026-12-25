const { getItem, generateAttributes } = require("./gameData");
const ProfileWrapper = require("./ProfileWrapper");

function objectiveRowNames(objective) {
    const names = [];
    const primary = objective?.ObjectiveStatHandle?.RowName;
    if (typeof primary === "string" && primary && primary.toLowerCase() !== "none") names.push(primary.toLowerCase());
    // TestQuest's Stonewood objective is exported with RowName=None, but its description
    // identifies Location 1 (Stonewood); ObjectiveStatTable defines that event as complete_pve01.
    if ((!primary || primary.toLowerCase() === "none") &&
        /location\\s*1\\s*\\(stonewood\\)/i.test(objective?.Description?.SourceString || ""))
        names.push("complete_pve01");

    for (const alternative of objective?.AlternativeStatHandles || []) {
        const rowName = typeof alternative === "string" ? alternative : alternative?.RowName;
        if (typeof rowName === "string" && rowName && rowName.toLowerCase() !== "none")
            names.push(rowName.toLowerCase());
    }
    return [...new Set(names)];
}

function getQuestData(questId) {
    return getItem(questId);
}

function addQuest(profile, questId, profileChanges = []) {
    const wrapper = new ProfileWrapper(profile);
    const definition = getQuestData(questId);
    if (!definition) {
        console.error(`Quest data ${questId} not found`);
        return null;
    }

    const existing = wrapper.findTemplateId(definition.templateId);
    if (existing) return existing.key;

    const attributes = generateAttributes(definition.templateId);
    // Objective attribute names are always stored in the same canonical form used by the stat table.
    for (const objective of definition.Properties?.Objectives || []) {
        for (const rowName of objectiveRowNames(objective)) {
            const key = `completion_${rowName}`;
            if (!Number.isFinite(Number(attributes[key]))) attributes[key] = 0;
        }
    }

    return wrapper.addItem({
        templateId: definition.templateId,
        attributes,
        quantity: 1
    }, profileChanges);
}

// Completing a quest changes its state only. Rewards are granted by claimQuestRewards,
// so completing and claiming cannot accidentally grant the same reward twice.
function completeQuest(profile, questId, profileChanges = []) {
    const wrapper = new ProfileWrapper(profile);
    const definition = getQuestData(questId);
    if (!definition) return false;

    const found = wrapper.findTemplateId(definition.templateId);
    if (!found) return false;

    const questItem = found.value;
    const currentState = questItem.attributes?.quest_state || questItem.attributes?.state;
    if (currentState === "Completed" || currentState === "Claimed") return false;

    const objectives = definition.Properties?.Objectives || [];
    for (const objective of objectives) {
        const names = objectiveRowNames(objective);
        if (!names.length) continue;
        const target = Math.max(0, Number(objective.Count) || 0);
        const key = `completion_${names[0]}`;
        const current = Math.max(0, Number(questItem.attributes[key]) || 0);
        if (current !== target) {
            wrapper.updateAttribute(found.key, key, target, profileChanges);
        }
    }

    const hasRewards = Array.isArray(definition.Properties?.Rewards) && definition.Properties.Rewards.length > 0;
    const nextState = hasRewards ? "Completed" : "Claimed";
    wrapper.updateAttribute(found.key, "state", nextState, profileChanges);
    wrapper.updateAttribute(found.key, "quest_state", nextState, profileChanges);
    wrapper.updateAttribute(found.key, "last_state_change_time", new Date().toISOString(), profileChanges);
    wrapper.updateAttribute(found.key, "bAllObjectivesComplete", true, profileChanges);
    profile.markModified(`items.${found.key}.attributes`);
    return true;
}

// Grants rewards only for a completed quest. All reward definitions are resolved before
// changing the profile, preventing a partially claimed quest if game data is incomplete.
function claimQuestRewards(profile, questId, profileChanges = []) {
    const wrapper = new ProfileWrapper(profile);
    const questItem = profile.items[questId] || wrapper.findTemplateId(questId)?.value;
    const questGuid = profile.items[questId] ? questId : wrapper.findTemplateId(questId)?.key;
    if (!questItem || !questGuid || !String(questItem.templateId).startsWith("Quest."))
        return { ok: false, error: "invalid_quest_id" };
    if (questItem.attributes?.quest_state !== "Completed")
        return { ok: false, error: questItem.attributes?.quest_state === "Claimed" ? "quest_already_claimed" : "quest_not_completed" };

    const definition = getQuestData(questItem.templateId);
    if (!definition) return { ok: false, error: "invalid_quest_template" };

    const rewards = definition.Properties?.Rewards || [];
    const resolved = [];
    for (const reward of rewards) {
        const itemDefinition = reward?.ItemDefinition;
        const quantity = Number(reward?.Quantity);
        const item = getItem(itemDefinition);
        if (!item || !Number.isFinite(quantity) || quantity <= 0)
            return { ok: false, error: "invalid_quest_reward_definition" };
        resolved.push({ item, quantity });
    }

    wrapper.updateAttribute(questGuid, "quest_state", "Claimed", profileChanges);
    wrapper.updateAttribute(questGuid, "state", "Claimed", profileChanges);
    wrapper.updateAttribute(questGuid, "last_state_change_time", new Date().toISOString(), profileChanges);

    const loot = [];
    for (const { item, quantity } of resolved) {
        if (item.prefix === "Quest") {
            addQuest(profile, item.templateId, profileChanges);
            continue;
        }

        const attributes = generateAttributes(item.templateId);
        wrapper.addQuantity(item.templateId, quantity, profileChanges, attributes);
        const entries = wrapper.findTemplateIds(item.templateId) || [];
        const lastEntry = entries.length ? entries[entries.length - 1] : null;
        loot.push({
            itemGuid: lastEntry?.[0] || "",
            itemType: item.templateId,
            quantity,
            attributes
        });
    }

    profile.markModified(`items.${questGuid}.attributes`);
    return { ok: true, questId: questItem.templateId, loot };
}

function advanceObjectives(profile, advance, isClient = false, profileChanges = []) {
    if (!Array.isArray(advance) || !advance.length) return false;

    let changed = false;
    for (const event of advance) {
        if (!event || typeof event.statName !== "string") continue;
        const statName = event.statName.toLowerCase().replace(/^completion_/, "");
        const amount = Number(event.count);
        if (!/^[a-z0-9_]+$/.test(statName) || !Number.isSafeInteger(amount) || amount <= 0) continue;

        for (const [guid, item] of Object.entries(profile.items || {})) {
            if (!String(item.templateId).startsWith("Quest.") || item.attributes?.quest_state !== "Active") continue;
            const definition = getQuestData(item.templateId);
            const objectives = definition?.Properties?.Objectives;
            if (!Array.isArray(objectives)) continue;

            for (const objective of objectives) {
                const names = objectiveRowNames(objective);
                if (!names.includes(statName)) continue;
                const canonicalName = names[0];
                const attributeName = `completion_${canonicalName}`;
                const target = Math.max(0, Number(objective.Count) || 0);
                const current = Math.max(0, Number(item.attributes?.[attributeName]) || 0);
                const next = Math.min(target, current + amount);
                if (next === current) continue;

                item.attributes[attributeName] = next;
                profile.markModified(`items.${guid}.attributes.${attributeName}`);
                profileChanges.push({
                    changeType: "itemAttrChanged",
                    itemId: guid,
                    attributeName,
                    attributeValue: next
                });
                changed = true;
            }
        }
    }

    if (changed) checkForCompleteQuests(profile, profileChanges);
    return changed;
}

function checkForCompleteQuests(profile, profileChanges = []) {
    let changed = false;
    for (const [guid, item] of Object.entries(profile.items || {})) {
        if (!String(item.templateId).startsWith("Quest.") || item.attributes?.quest_state !== "Active") continue;
        const definition = getQuestData(item.templateId);
        const objectives = definition?.Properties?.Objectives;
        if (!Array.isArray(objectives) || objectives.length === 0) continue;

        const allComplete = objectives.every((objective) => {
            const names = objectiveRowNames(objective);
            if (!names.length) return true;
            const target = Math.max(0, Number(objective.Count) || 0);
            return names.some((name) => (Number(item.attributes?.[`completion_${name}`]) || 0) >= target);
        });
        if (allComplete) changed = completeQuest(profile, guid, profileChanges) || changed;
    }
    return changed;
}

module.exports = {
    addQuest,
    completeQuest,
    claimQuestRewards,
    advanceObjectives,
    checkForCompleteQuests
};
